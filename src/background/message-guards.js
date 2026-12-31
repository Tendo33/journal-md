// 后台消息的来源校验：复用共享模块 ../utils/sender-guards，限定支持站点（https）。
import { isSupportedHost } from '../core/sites/registry';
import { MSG } from '../utils/messages';
import { extensionPagePrefixes, isExtensionPageSender, isTrustedHostSender } from '../utils/sender-guards';

/** 点了图标以后，读 PDF 的正文脚本会跑在任何网站上。它只能要读 PDF 的脚本、报读到第几页，别的照旧只听支持的网站 */
export function isPageReader(sender, runtimeId, message) {
  return Boolean(sender?.tab && sender.id === runtimeId) && [MSG.PDF_READER, MSG.EXPORT_PROGRESS].includes(message?.type);
}

export { extensionPagePrefixes, isExtensionPageSender };

export function isTrustedSender(sender, runtimeId, baseUrl) {
  return isTrustedHostSender(sender, runtimeId, isSupportedHost, baseUrl);
}
