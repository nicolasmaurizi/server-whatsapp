const { loadMCPConfig } = require('./mcp.config');
test('MCP is disabled unless both AI and MCP flags are enabled', () => {
    expect(loadMCPConfig({ AI_AUTO_REPLY_ENABLED: 'false', AI_MCP_ENABLED: 'true' }, process.cwd()).enabled).toBe(false);
    expect(loadMCPConfig({ AI_AUTO_REPLY_ENABLED: 'true', AI_MCP_ENABLED: 'true' }, process.cwd()).enabled).toBe(true);
});
test('MCP configuration uses bounded defaults', () => {
    const config = loadMCPConfig({}, process.cwd());
    expect(config.connectionTimeoutMs).toBe(10000);
    expect(config.maxServers).toBe(5);
});
