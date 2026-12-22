// 后台消息的来源校验：复用共享模块 ../utils/sender-guards，限定支持站点（https）。
import { isSupportedHost } from '../core/sites/registry';
import { extensionPagePrefixes, isExtensionPageSender, isTrustedHostSender } from '../utils/sender-guards';

export { extensionPagePrefixes, isExtensionPageSender };

export function isTrustedSender(sender, runtimeId, baseUrl) {
  return isTrustedHostSender(sender, runtimeId, isSupportedHost, baseUrl);
}
