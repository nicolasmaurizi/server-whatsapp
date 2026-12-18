const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { loadMCPServerDefinitions } = require('./mcp.config.loader');
let directory;
beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-test-')); });
afterEach(async () => { await fs.rm(directory, { recursive: true, force: true }); });
async function write(value) { const file = path.join(directory, 'mcp.json'); await fs.writeFile(file, JSON.stringify(value), 'utf8'); return file; }
test('loads streamable HTTP definitions with deny-by-default tools', async () => {
    const defs = await loadMCPServerDefinitions(await write({ mcpServers: { local: { transport: 'streamable-http', url: 'http://127.0.0.1:3000/mcp' } } }), 5, {});
    expect(defs[0].allowedTools).toEqual([]);
});
test('rejects non-loopback HTTP and unknown properties', async () => {
    await expect(loadMCPServerDefinitions(await write({ mcpServers: { bad: { transport: 'streamable-http', url: 'http://example.com/mcp' } } }), 5, {})).rejects.toThrow();
    await expect(loadMCPServerDefinitions(await write({ mcpServers: { bad: { transport: 'streamable-http', url: 'https://example.com/mcp', extra: true } } }), 5, {})).rejects.toThrow();
});
test('requires bearer token environment variables', async () => {
    await expect(loadMCPServerDefinitions(await write({ mcpServers: { secure: { transport: 'streamable-http', url: 'https://example.com/mcp', auth: { type: 'bearer', tokenEnv: 'MCP_TOKEN' } } } }), 5, {})).rejects.toThrow();
});
