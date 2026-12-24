// 预览页：文章只取一次。慢网络下两次取到的来源可能不同，再取一遍会把别的章节存下来。
import { MSG } from '@utils/messages';

const PAGE = 'https://www.nature.com/articles/x';
const markdown = '# Paper\n\n## Results\n\nr ![a](images/a.png)\n\n## Methods\n\nm ![b](images/b.png)\n';
const assets = [{ path: 'images/a.png', url: 'https://x.test/a.png' }, { path: 'images/b.png', url: 'https://x.test/b.png' }];
const settle = () => new Promise((resolve) => { setTimeout(resolve, 60); });

test('saving a picked section with images uses the note on screen', async () => {
  const asked = [];
  const saved = [];
  const get = async (key) => (key === 'settings' ? { settings: { saveImages: true } } : {});
  window.history.replaceState(null, '', `/preview.html?tab=7&url=${encodeURIComponent(PAGE)}`);
  document.body.innerHTML = '<main id="preview"></main>';
  global.chrome = {
    tabs: {
      get: async () => ({ id: 7, url: PAGE, windowId: 1 }),
      sendMessage: async (id, message) => {
        asked.push(message.type);
        if (message.type === MSG.COLLECT_IMAGES) return { markdown: message.markdown, images: message.assets.map(({ path }) => ({ filename: path })), failedImages: 0 };
        return { ok: true, markdown, assets, filename: 'Paper.md', notices: [], meta: {} };
      },
    },
    runtime: { getURL: (path) => path, getManifest: () => ({ version: '0' }), sendMessage: async (message) => { if (message.type === MSG.SAVE_NOTE) saved.push(message); return { ok: true, filename: 'Paper.zip' }; } },
    storage: { sync: { get }, local: { get }, onChanged: { addListener: () => {} } },
    i18n: { getMessage: () => '', getUILanguage: () => 'en' },
  };
  await import('@/ui/preview/preview.js');
  await settle();
  expect([...document.querySelectorAll('.pv-go')].map((x) => x.textContent)).toEqual(['Results', 'Methods']);

  document.querySelectorAll('.pv-item input')[0].click();
  [...document.querySelectorAll('.pv-acts .btn')].find((x) => /Export Markdown/.test(x.textContent)).click();
  await settle();
  expect(asked).toEqual([MSG.EXPORT, MSG.COLLECT_IMAGES]);
  expect(saved[0].markdown).toBe('# Paper\n\n## Methods\n\nm ![b](images/b.png)\n');
  expect(saved[0].images).toEqual([{ filename: 'images/b.png' }]);
});
