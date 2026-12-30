// 说明文字要跟得上支持的站点和用到的外部服务
import { SITES, SITE_STATUS } from '@core/sites/registry';
import en from '../src/_locales/en/messages.json';
import zh from '../src/_locales/zh_CN/messages.json';

const SITE_WORDS = ['PMC', 'Europe PMC', 'PubMed', 'Springer', 'Nature', 'Frontiers', 'MDPI', 'PLOS', 'eLife', 'Wiley', 'Cell Press', 'Oxford Academic', 'Taylor & Francis', 'ScienceDirect'];

describe('copy', () => {
  const supported = SITES.filter((s) => s.status === SITE_STATUS.SUPPORTED);

  test('the site word list covers every supported site', () => {
    expect(supported).toHaveLength(SITE_WORDS.length);
  });

  test.each([['en', en], ['zh_CN', zh]])('%s: err_unsupported_page names every supported site', (_name, messages) => {
    for (const w of SITE_WORDS) expect(messages.err_unsupported_page.message).toContain(w);
  });

  test.each([['en', en], ['zh_CN', zh]])('%s: optPrivacy mentions every outside service', (_name, messages) => {
    for (const w of ['Europe PMC', 'Unpaywall', 'bioRxiv', 'medRxiv', 'Elsevier']) expect(messages.optPrivacy.message).toContain(w);
  });
});
