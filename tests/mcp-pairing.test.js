/**
 * @jest-environment node
 */
// 配对 Token 可粘贴（与 `npx to-md-mcp init` 的共享 Token 对齐）+ 设置页给出统一 to-md-mcp 配置
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_MCP_PORT,
  buildUnifiedMcpClientConfig,
  normalizeMcpToken,
  resolveMcpTokenInput,
} from '@utils/mcp-protocol';

describe('MCP pairing with to-md-mcp', () => {
  test('accepts pasted tokens and rejects malformed ones', () => {
    expect(normalizeMcpToken('  0123456789abcdef0123456789abcdef  ')).toEqual({ token: '0123456789abcdef0123456789abcdef', error: '' });
    expect(normalizeMcpToken('custom_Token-1234')).toEqual({ token: 'custom_Token-1234', error: '' });
    expect(normalizeMcpToken('').error).toBe('empty');
    expect(normalizeMcpToken('short').error).toBe('invalid');
    expect(normalizeMcpToken('has space in the middle 1234').error).toBe('invalid');
    expect(normalizeMcpToken('x'.repeat(129)).error).toBe('invalid');
  });

  test('resolves the token the settings page should store', () => {
    const pasted = 'abcdefabcdefabcdefabcdefabcdefab';
    expect(resolveMcpTokenInput({ raw: pasted })).toEqual({ token: pasted, invalid: false });
    expect(resolveMcpTokenInput({ raw: 'bad token' })).toEqual({ token: '', invalid: true });
    expect(resolveMcpTokenInput({ raw: '', enabled: false })).toEqual({ token: '', invalid: false });
    expect(resolveMcpTokenInput({ raw: '', enabled: true }).token).toMatch(/^[0-9a-f]{32}$/);
    const regen = resolveMcpTokenInput({ raw: pasted, regen: true });
    expect(regen.invalid).toBe(false);
    expect(regen.token).toMatch(/^[0-9a-f]{32}$/);
    expect(regen.token).not.toBe(pasted);
  });

  test('settings config snippet targets npx to-md-mcp with the shared token', () => {
    const token = 'abcdefabcdefabcdefabcdefabcdefab';
    expect(JSON.parse(buildUnifiedMcpClientConfig({ port: DEFAULT_MCP_PORT, token }))).toEqual({
      mcpServers: { 'to-md': { command: 'npx', args: ['-y', 'to-md-mcp'], env: { TO_MD_TOKEN: token } } },
    });
    const custom = JSON.parse(buildUnifiedMcpClientConfig({ port: 18001, token }));
    expect(custom.mcpServers['to-md'].env).toEqual({ TO_MD_TOKEN: token, JOURNAL_MD_PORT: '18001' });
    expect(JSON.parse(buildUnifiedMcpClientConfig()).mcpServers['to-md'].env.TO_MD_TOKEN).toBe('<PASTE_TOKEN_FROM_SETTINGS>');
  });

  test('token field is editable and the settings page no longer points at mcp/bin.js', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src/ui/options/options.html'), 'utf8');
    const input = html.match(/<input[^>]*id="mcpToken"[^>]*>/)[0];
    expect(input).not.toMatch(/\breadonly\b/);
    expect(html).not.toMatch(/mcp\/bin\.js/);
  });

  test('both locales carry the to-md-mcp guidance and token error', () => {
    for (const loc of ['en', 'zh_CN']) {
      const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', `src/_locales/${loc}/messages.json`), 'utf8'));
      expect(m.optMcpTokenErr.message).toBeTruthy();
      for (const k of ['optMcpEnabledHelp', 'optMcpTokenHelp', 'optMcpConfigSub', 'optMcpStateErrorDesc']) {
        if (k !== 'optMcpConfigSub') expect(m[k].message).toMatch(/to-md-mcp/);
        expect(m[k].message).not.toMatch(/mcp\/bin\.js|JOURNAL_MD_TOKEN/);
      }
    }
  });

  test('settings page has no duplicated element ids', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src/ui/options/options.html'), 'utf8');
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});
