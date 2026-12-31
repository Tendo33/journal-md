/** 保存去处：带图下载打成 ZIP、写不进文件夹时不改成下载、只有摘要的信息完整带回 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const mockFolder = { state: 'none', name: '' };
const mockSave = jest.fn(async (notes) => {
  if (mockFolder.state !== 'ready') throw Object.assign(new Error('locked'), { code: 'folder_locked', details: { folder: mockFolder.name } });
  return { folder: mockFolder.name, paths: notes.map((n) => n.filename) };
});
jest.mock('@utils/folder-store', () => ({
  __esModule: true, ...jest.requireActual('@utils/folder-store'), folderStatus: async () => mockFolder, saveToFolder: (...a) => mockSave(...a),
}));
import { createExporter } from '@/background/exporter';
import { createJobRunner, JOBS_KEY } from '@/utils/export-jobs';
import { MSG } from '@/utils/messages';

const URL_ = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1/';
const page = { ok: true, filename: 'Risk... (2024).md', markdown: '# T\n\n![F](images/01-a.jpg)', route: 'jats-europepmc', notices: [], meta: { title: 'Risk', pmcid: 'PMC1' }, images: [{ filename: '01-a.jpg', base64: 'AQID' }], failedImages: 1 };
let stored;
let settings;
let deps;
const make = () => createExporter({ jobs: createJobRunner({ area: { get: async () => stored, set: async (v) => { stored = structuredClone(v); } } }), loadSettings: async () => settings, ...deps });

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.structuredClone ||= (v) => JSON.parse(JSON.stringify(v));
  Object.assign(mockFolder, { state: 'none', name: '' });
  stored = {};
  settings = { saveImages: null };
  deps = {
    sendToTab: jest.fn(async () => page),
    saveToVault: jest.fn(async () => ({ vaultDirName: 'Vault', relativePath: 'Risk.md' })),
    downloadMarkdown: jest.fn(async () => ({ ok: true, id: 5 })),
    downloadZip: jest.fn(async () => ({ ok: true, id: 6 })),
    recordRecent: jest.fn(async () => {}),
  };
});

test('带图下载：ZIP 里正文用论文标题命名，图片路径和正文一致', async () => {
  settings.saveImages = true;
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toMatchObject({ ok: true, filename: 'Risk... (2024).zip', downloadId: 6, images: 1, failedImages: 1 });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'exporter-')), 'a.zip');
  fs.writeFileSync(file, Buffer.from(deps.downloadZip.mock.calls[0][0].base64, 'base64'));
  expect(execFileSync('unzip', ['-Z1', file]).toString().trim().split('\n')).toEqual(['Risk... (2024).md', 'images/01-a.jpg']);
  expect(execFileSync('unzip', ['-p', file, '*.md']).toString()).toBe(page.markdown);
});

test('选了文件夹：默认存进去并向页面要图片；登记的结果里不留正文和图片', async () => {
  Object.assign(mockFolder, { state: 'ready', name: 'Notes' });
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toMatchObject({ ok: true, target: 'folder', filename: 'Notes/Risk... (2024).md' });
  expect(deps.sendToTab).toHaveBeenCalledWith(1, expect.objectContaining({ downloadImages: true }));
  expect(mockSave.mock.calls[0][0][0].images[0]).toEqual({ filename: '01-a.jpg', data: new Uint8Array([1, 2, 3]) });
  expect(JSON.stringify(stored[JOBS_KEY])).not.toMatch(/AQID|# T/);
});

test('文件夹权限失效：不取全文、不改成下载，报出文件夹名', async () => {
  Object.assign(mockFolder, { state: 'locked', name: 'Notes' });
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toEqual({ ok: false, error: 'folder_locked', folder: 'Notes' });
  expect(deps.sendToTab).not.toHaveBeenCalled();
  expect(deps.downloadMarkdown).not.toHaveBeenCalled();
});

test('只有摘要：下一步要用的链接原样带回，不保存、不记最近导出', async () => {
  const blocked = { ok: false, error: 'abstract_only', fullTextUrl: 'https://doi.org/10.1/x', openVersions: [{ kind: 'arxiv', url: 'https://arxiv.org/abs/1' }], notices: [], meta: { doi: '10.1/x' } };
  deps.sendToTab.mockResolvedValueOnce(blocked);
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toEqual(blocked);
  expect(deps.downloadMarkdown).not.toHaveBeenCalled();
  expect(deps.recordRecent).not.toHaveBeenCalled();
  const nothing = { ...blocked, error: 'no_content' };
  deps.sendToTab.mockResolvedValueOnce(nothing);
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toEqual(nothing);
  expect(deps.recordRecent).not.toHaveBeenCalled();
});

test('知识库和下载失败都不算保存成功', async () => {
  deps.saveToVault.mockRejectedValueOnce(new Error('ECONNREFUSED'));
  expect(await make().exportPage({ tabId: 1, url: URL_, target: 'mcp' })).toMatchObject({ ok: false, error: 'mcp_failed' });
  deps.downloadZip.mockResolvedValueOnce({ ok: false });
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toMatchObject({ ok: false, error: 'download_failed' });
  deps.downloadZip.mockResolvedValueOnce({ ok: false, error: 'Download interrupted: USER_CANCELED', code: 'download_canceled' });
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toMatchObject({ ok: false, error: 'download_canceled' });
});

test('保存窗口开着：登记进度并告诉页面；一直没选位置不记成失败', async () => {
  let progress;
  deps.downloadMarkdown.mockImplementationOnce(async (file, onWaiting) => {
    onWaiting();
    await new Promise((resolve) => setTimeout(resolve, 5));
    progress = Object.values(stored[JOBS_KEY])[0].progress;
    return { ok: false, code: 'download_pending' };
  });
  deps.sendToTab.mockResolvedValue({ ...page, images: [] });
  expect(await make().exportPage({ tabId: 1, url: URL_ })).toMatchObject({ ok: false, error: 'download_pending' });
  expect(progress).toEqual({ stage: 'saving' });
  expect(deps.sendToTab).toHaveBeenLastCalledWith(1, { type: 'JMD_EXPORT_SAVING' });
  expect(deps.recordRecent).not.toHaveBeenCalled();
});

test('取图时取消：马上结束，晚到的正文不保存，不记成失败；页面也停下来', async () => {
  let arrive;
  deps.sendToTab = jest.fn((_id, message) => (message.type === MSG.EXPORT ? new Promise((resolve) => { arrive = () => resolve(page); }) : Promise.resolve()));
  const exporter = make();
  const going = exporter.exportPage({ tabId: 1, url: URL_ });
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  expect(exporter.cancel({ tab: 2 })).toBe(false);
  expect(exporter.cancel({ tab: 1 })).toBe(true);
  expect(await going).toEqual({ ok: false, error: 'canceled' });
  expect(deps.sendToTab).toHaveBeenLastCalledWith(1, expect.objectContaining({ type: 'stopReading', read: deps.sendToTab.mock.calls[0][1].read }));
  arrive();
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  expect(deps.downloadMarkdown).not.toHaveBeenCalled();
  expect(deps.downloadZip).not.toHaveBeenCalled();
  expect(deps.recordRecent).not.toHaveBeenCalled();
});
