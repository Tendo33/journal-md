/**
 * @jest-environment node
 */
import { createBlobDownloader, downloadViaApi, OFFSCREEN_PATH } from '@/utils/blob-download';
import { downloadMarkdown, downloadZip } from '@/background/download';
import { saveDeliverable } from '@pdf-core/output/save.js';

function createChannelBus() {
  const peers = new Set();
  return class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.onmessage = null;
      this.closed = false;
      peers.add(this);
    }
    postMessage(data) {
      if (this.closed) return;
      for (const peer of [...peers]) {
        if (peer !== this && !peer.closed && peer.name === this.name && typeof peer.onmessage === 'function') {
          queueMicrotask(() => peer.onmessage({ data }));
        }
      }
    }
    close() {
      this.closed = true;
      peers.delete(this);
    }
  };
}

function createFakeChrome({ hasExisting = false, createError = null } = {}) {
  const listeners = { onCreated: [], onChanged: [] };
  let docOpen = hasExisting;
  let createCalls = 0;
  let closeCalls = 0;

  return {
    get createCalls() { return createCalls; },
    get closeCalls() { return closeCalls; },
    emitCreated(item) { listeners.onCreated.forEach((fn) => fn(item)); },
    emitChanged(delta) { listeners.onChanged.forEach((fn) => fn(delta)); },
    chrome: {
      runtime: {
        id: 'jmd123',
        getURL: (p) => `chrome-extension://jmd123/${p}`,
        getContexts: async ({ documentUrls }) => (
          docOpen && documentUrls.includes(`chrome-extension://jmd123/${OFFSCREEN_PATH}`)
            ? [{ contextType: 'OFFSCREEN_DOCUMENT' }]
            : []
        ),
      },
      offscreen: {
        createDocument: async () => {
          createCalls += 1;
          if (createError) throw createError;
          docOpen = true;
        },
        closeDocument: async () => {
          closeCalls += 1;
          docOpen = false;
        },
      },
      downloads: {
        onCreated: { addListener: (fn) => listeners.onCreated.push(fn) },
        onChanged: { addListener: (fn) => listeners.onChanged.push(fn) },
      },
    },
  };
}

describe('offscreen blob downloader', () => {
  test('downloads via offscreen, tracks downloadId, revokes on complete, and closes idle doc', async () => {
    const Bus = createChannelBus();
    const env = createFakeChrome();
    const revoked = [];
    let offPeer = null;

    const origCreate = env.chrome.offscreen.createDocument;
    env.chrome.offscreen.createDocument = async (...args) => {
      await origCreate(...args);
      offPeer = new Bus('journal-md-download');
      offPeer.onmessage = ({ data }) => {
        if (data.type === 'download') {
          const blobUrl = 'blob:chrome-extension://jmd123/u-1';
          offPeer.postMessage({ type: 'blobUrl', id: data.id, blobUrl });
          setTimeout(() => env.emitCreated({ id: 42, url: blobUrl }), 5);
        } else if (data.type === 'revoke') {
          revoked.push(data.blobUrl);
        }
      };
      offPeer.postMessage({ type: 'ready' });
    };

    const dl = createBlobDownloader({ chrome: env.chrome, BroadcastChannel: Bus, idleCloseMs: 20 });
    const res = await downloadMarkdown(
      { markdown: '# Paper', filename: 'Nature Paper (2025).md' },
      { downloadBlob: (blob, filename, fb) => dl.downloadBlob(blob, filename, fb) }
    );
    expect(res).toEqual({ ok: true, id: 42 });
    expect(env.createCalls).toBe(1);

    env.emitChanged({ id: 42, state: { current: 'complete' } });
    await new Promise((r) => setTimeout(r, 50));
    expect(revoked).toEqual(['blob:chrome-extension://jmd123/u-1']);
    expect(env.closeCalls).toBe(1);
    dl.dispose();
    offPeer?.close();
  });

  test('matches downloadId even when onCreated arrives before blobUrl', async () => {
    const Bus = createChannelBus();
    const env = createFakeChrome();
    let offPeer = null;

    const origCreate = env.chrome.offscreen.createDocument;
    env.chrome.offscreen.createDocument = async (...args) => {
      await origCreate(...args);
      offPeer = new Bus('journal-md-download');
      offPeer.onmessage = ({ data }) => {
        if (data.type === 'download') {
          const blobUrl = 'blob:chrome-extension://jmd123/early';
          env.emitCreated({ id: 77, url: blobUrl });
          setTimeout(() => offPeer.postMessage({ type: 'blobUrl', id: data.id, blobUrl }), 10);
        }
      };
      offPeer.postMessage({ type: 'ready' });
    };

    const dl = createBlobDownloader({ chrome: env.chrome, BroadcastChannel: Bus, idleCloseMs: -1 });
    const res = await downloadZip(
      { base64: 'UEsFBg==', filename: 'Paper (2025).zip' },
      { downloadBlob: (blob, filename, fb) => dl.downloadBlob(blob, filename, fb) }
    );
    expect(res).toEqual({ ok: true, id: 77 });
    dl.dispose();
    offPeer?.close();
  });

  test('reuses existing offscreen doc after SW restart via ping/ready', async () => {
    const Bus = createChannelBus();
    const env = createFakeChrome({ hasExisting: true });
    const offPeer = new Bus('journal-md-download');
    let pinged = false;
    offPeer.onmessage = ({ data }) => {
      if (data.type === 'ping') {
        pinged = true;
        offPeer.postMessage({ type: 'ready' });
      } else if (data.type === 'download') {
        const blobUrl = 'blob:chrome-extension://jmd123/reuse';
        offPeer.postMessage({ type: 'blobUrl', id: data.id, blobUrl });
        setTimeout(() => env.emitCreated({ id: 88, url: blobUrl }), 5);
      }
    };

    const dl = createBlobDownloader({ chrome: env.chrome, BroadcastChannel: Bus, idleCloseMs: -1 });
    const saved = await saveDeliverable(
      { markdown: '# PDF', images: [] },
      'Paper (PDF)',
      { downloadBlob: (blob, filename, fb) => dl.downloadBlob(blob, filename, fb) }
    );
    expect(pinged).toBe(true);
    expect(env.createCalls).toBe(0);
    expect(saved).toEqual({ id: 88, filename: 'Paper (PDF).md', kind: 'offscreen' });
    dl.dispose();
    offPeer.close();
  });

  test('falls back to chrome.downloads.download when offscreen fails', async () => {
    const Bus = createChannelBus();
    const env = createFakeChrome({ createError: new Error('blocked') });
    const dl = createBlobDownloader({ chrome: env.chrome, BroadcastChannel: Bus, readyTimeoutMs: 25 });
    const downloads = { download: jest.fn((opts, cb) => cb(99)) };

    const res = await downloadMarkdown(
      { markdown: '# Fallback', filename: 'Fallback (2025).md' },
      { downloads, env: { Blob }, runtime: {}, downloadBlob: (blob, filename, fb) => dl.downloadBlob(blob, filename, fb) }
    );
    expect(res).toEqual({ ok: true, id: 99 });
    expect(downloads.download).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 40));
    dl.dispose();
  });
});

describe('Firefox 会拒绝带 U+200C/U+200D 的下载文件名', () => {
  const name = '\u{1F468}\u200d\u{1F4BB} می\u200cروم.md';
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setUa = (userAgent) => Object.defineProperty(globalThis, 'navigator', { value: { userAgent }, configurable: true });
  afterEach(() => { if (original) Object.defineProperty(globalThis, 'navigator', original); else delete globalThis.navigator; });

  test.each([
    ['Firefox', 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0', '\u{1F468}\u{1F4BB} میروم.md'],
    ['Chrome', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', name],
  ])('%s', async (_browser, ua, expected) => {
    setUa(ua);
    const names = [];
    const downloads = { download: (opts, cb) => { names.push(opts.filename); cb(1); } };
    const url = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
    await downloadViaApi(new Blob(['x']), name, { downloads, URL: url });
    await downloadZip({ base64: 'AAAA', filename: name.replace('.md', '.zip') }, { downloads, runtime: {}, setTimeoutFn: () => {} });
    names[1] = names[1].replace('.zip', '.md');
    expect(names).toEqual([expected, expected]);
  });
});
