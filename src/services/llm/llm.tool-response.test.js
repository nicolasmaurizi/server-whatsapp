const { normalizeToolCalls } = require('./llm.tool-response');

const tools = [{ type: 'function', function: { name: 'mcp_inventory_check_stock', parameters: { type: 'object' } }, registryId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock' }];

test('normalizes known provider proposals to internal registry references', () => {
    expect(normalizeToolCalls([{ type: 'function', id: 'call_123', function: { name: 'mcp_inventory_check_stock', arguments: '{"code":"NV-482"}' } }], tools)).toEqual({ type: 'tool_calls', calls: [{ callId: 'call_123', providerName: 'mcp_inventory_check_stock', toolId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock', arguments: { code: 'NV-482' } }] });
});

test('rejects unknown tools, invalid JSON, duplicate IDs, and excessive calls', () => {
    const base = { type: 'function', id: 'call_123', function: { name: 'mcp_inventory_check_stock', arguments: '{}' } };
    expect(() => normalizeToolCalls([{ ...base, function: { ...base.function, name: 'unknown' } }], tools)).toThrow();
    expect(() => normalizeToolCalls([{ ...base, function: { ...base.function, arguments: '{' } }], tools)).toThrow();
    expect(() => normalizeToolCalls([base, base], tools)).toThrow();
    expect(() => normalizeToolCalls([base, { ...base, id: 'call_124' }, { ...base, id: 'call_125' }, { ...base, id: 'call_126' }], tools, 3)).toThrow();
});
