// 扩展内部消息类型（popup / content script / background）。
export const MSG = Object.freeze({
  PING: 'JMD_PING',
  INSPECT: 'JMD_INSPECT', // popup → content：页面识别结果
  ASK_SELECTION: 'JMD_ASK_SELECTION', // background → content：右键菜单，问选中的这段；text：浏览器认出的选中文字
  EXPORT: 'JMD_EXPORT', // popup / background → content：导出；action: none | download | copy
  COLLECT_IMAGES: 'JMD_COLLECT_IMAGES', // 预览页 → content：下载挑中部分里的图片，不重新取文章
  FETCH_JATS: 'JMD_FETCH_JATS', // content → background：取 Europe PMC fullTextXML
  FETCH_PLOS_XML: 'JMD_FETCH_PLOS_XML', // content → background：PLOS 文章的 XML（会跳到它的存储桶，页面里取不到）
  LOOKUP_DOI: 'JMD_LOOKUP_DOI', // content → background：出版商页面按 DOI 查 Europe PMC 的 PMCID（只在导出时）
  FIND_OPEN_VERSION: 'JMD_FIND_OPEN_VERSION', // content → background：本页只有摘要，按 DOI 找合法的免费全文（Unpaywall、bioRxiv / medRxiv）
  FIND_OPEN_TAB: 'JMD_FIND_OPEN_TAB', // popup → background：同一篇是不是开在另一个标签页里、那边有全文（不联网）
  READ_OPEN_TAB: 'JMD_READ_OPEN_TAB', // content → background：用那个标签页里的全文
  FETCH_ELSEVIER: 'JMD_FETCH_ELSEVIER', // content → background：Elsevier 全文接口（Key 只在后台读取、只发给 api.elsevier.com）
  ELSEVIER_TEST: 'JMD_ELSEVIER_TEST', // options → background：测试 Elsevier API Key（只取题录）
  EXPORT_PAGE: 'JMD_EXPORT_PAGE', // popup / content → background：导出一页并保存（笔记文件夹 / 知识库 / 下载）
  EXPORT_PROGRESS: 'JMD_EXPORT_PROGRESS', // content → background：图片下载进度
  EXPORT_SAVING: 'JMD_EXPORT_SAVING', // background → content：在等用户选保存位置
  SAVE_NOTE: 'JMD_SAVE_NOTE', // pdf-fast.js / 预览页 → background：保存已经转换好的 Markdown
  PDF_START: 'JMD_PDF_START', // popup → background：开始 PDF 解析（带本次的 OA 确认）
  PDF_FAST: 'JMD_PDF_FAST', // popup → 注入的 pdf-fast.js：在文章页里用 pdf.js 读 PDF 文字层（不经过第三方）
  PDF_READER: 'JMD_PDF_READER', // content → background：把 pdf-fast.js 装进这个页面，提问时在页面里读 PDF
  FETCH_PDF: 'JMD_FETCH_PDF', // pdf-fast.js → background：别的受支持站点上的免费 PDF，页面里会被 CORS 拦下
  PDF_TEST: 'JMD_PDF_TEST', // options → background：测试后端 Token（不提交任务）
  FETCH_ASSET: 'JMD_FETCH_ASSET', // content → background：页面里被 CORS 拦下的图片，只限已授权的支持站点
  MCP_GET_STATUS: 'JMD_MCP_GET_STATUS', // popup / options → background：读取本地 MCP Bridge 状态
  MCP_RECONNECT: 'JMD_MCP_RECONNECT', // options → background：重新连接本地 MCP Bridge
});

export const ACTIONS = Object.freeze({ NONE: 'none', DOWNLOAD: 'download', COPY: 'copy' });
