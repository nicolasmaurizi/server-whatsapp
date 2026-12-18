const { MCPManager } = require('./mcp.manager');
test('disabled manager does not load configuration or connect', async () => {
    const manager = new MCPManager({ config: { enabled: false }, clientFactory: () => { throw new Error('must not connect'); } });
    expect(await manager.initialize()).toMatchObject({ enabled: false, status: 'disabled', connectedServers: [] });
});
test('manager reports a missing active configuration as a controlled initialization error', async () => {
    const manager = new MCPManager({ config: { enabled: true, configFile: require('node:path').join(__dirname, 'missing-mcp-config.json'), maxServers: 5 }, logger: { error: jest.fn() } });
    await expect(manager.initialize()).rejects.toThrow('MCP configuration file does not exist');
});
