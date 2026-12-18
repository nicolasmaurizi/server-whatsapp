const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { MCPManager } = require('./mcp.manager');

test('isolates discovery failures and keeps successful authorized tools', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-manager-'));
    const file = path.join(directory, 'mcp.json');
    await fs.writeFile(file, JSON.stringify({ mcpServers: { good: { transport: 'streamable-http', url: 'http://127.0.0.1:3001', allowedTools: ['read'] }, bad: { transport: 'streamable-http', url: 'http://127.0.0.1:3002', allowedTools: ['read'] } } }));
    const tool = { name: 'read', inputSchema: { type: 'object', properties: {} } };
    const clients = new Map();
    const manager = new MCPManager({ config: { enabled: true, configFile: file, maxServers: 5, discoveryTimeoutMs: 100, maxToolsPerServer: 5, maxDiscoveryPages: 3 }, clientFactory: definition => { const client = { connect: jest.fn(), disconnect: jest.fn(), getMetadata: () => ({ id: definition.id }), listTools: jest.fn(async () => { if (definition.id === 'bad') throw new Error('offline'); return { tools: [tool] }; }) }; clients.set(definition.id, client); return client; }, logger: { error: jest.fn() } });
    const metadata = await manager.initialize();
    expect(manager.getRegisteredTools().map(item => item.serverId)).toEqual(['good']);
    expect(metadata.discovery.bad.status).toBe('failed');
    expect(metadata.discovery.good.authorizedToolCount).toBe(1);
    await manager.shutdown();
    expect(manager.getRegisteredTools()).toEqual([]);
    await fs.rm(directory, { recursive: true, force: true });
});

test('does not discover when MCP is disabled', async () => {
    const manager = new MCPManager({ config: { enabled: false }, clientFactory: () => { throw new Error('not allowed'); } });
    await manager.initialize();
    expect(manager.getRegisteredTools()).toEqual([]);
});
