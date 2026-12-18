const { discoverToolsFromClient } = require('./mcp.discovery');
const definition = { id: 'inventory', allowedTools: ['check_stock', 'describe_stock'] };
const valid = name => ({ name, description: 'safe metadata', inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] } });

test('discovers paginated tools and follows opaque cursors', async () => {
    const calls = [];
    const client = { listTools: jest.fn(async params => { calls.push(params); return params.cursor ? { tools: [valid('describe_stock')] } : { tools: [valid('check_stock')], nextCursor: 'opaque-1' }; }) };
    const result = await discoverToolsFromClient(client, definition, { discoveryTimeoutMs: 100, maxToolsPerServer: 5, maxDiscoveryPages: 3 });
    expect(calls).toEqual([{}, { cursor: 'opaque-1' }]);
    expect(result.authorizedToolCount).toBe(2);
});

test('rejects pagination cycles, invalid tools, and tool limits', async () => {
    const cycle = { listTools: jest.fn(async () => ({ tools: [], nextCursor: 'same' })) };
    await expect(discoverToolsFromClient(cycle, definition, { discoveryTimeoutMs: 100, maxToolsPerServer: 5, maxDiscoveryPages: 5 })).rejects.toThrow('cursor repeated');
    const invalid = { listTools: jest.fn(async () => ({ tools: [{ name: 'bad name', inputSchema: {} }] })) };
    await expect(discoverToolsFromClient(invalid, definition, { discoveryTimeoutMs: 100, maxToolsPerServer: 5, maxDiscoveryPages: 5 })).rejects.toThrow();
    const limited = { listTools: jest.fn(async () => ({ tools: [valid('check_stock'), valid('other')] })) };
    await expect(discoverToolsFromClient(limited, definition, { discoveryTimeoutMs: 100, maxToolsPerServer: 1, maxDiscoveryPages: 5 })).rejects.toThrow('tool count');
});

test('times out and cancels the underlying request', async () => {
    let aborted = false;
    const client = { listTools: jest.fn(async (params, options) => new Promise((resolve, reject) => { options.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }); })) };
    await expect(discoverToolsFromClient(client, definition, { discoveryTimeoutMs: 10, maxToolsPerServer: 5, maxDiscoveryPages: 5 })).rejects.toThrow('timed out');
    expect(aborted).toBe(true);
});

test('rejects duplicate tool names before allowlist filtering', async () => {
    const client = { listTools: jest.fn(async () => ({ tools: [valid('check_stock'), valid('check_stock')] })) };
    await expect(discoverToolsFromClient(client, definition, { discoveryTimeoutMs: 100, maxToolsPerServer: 5, maxDiscoveryPages: 5 })).rejects.toThrow();
});
