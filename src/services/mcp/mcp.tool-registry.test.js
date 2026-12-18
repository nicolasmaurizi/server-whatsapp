const { MCPToolRegistry, makeToolId, validateSchema } = require('./mcp.tool-registry');
const entry = (serverId, name) => ({ serverId, name, inputSchema: { type: 'object', properties: {} } });

test('creates deterministic provider-safe identifiers and preserves server identity', () => {
    expect(makeToolId('inventory', 'check_stock')).toBe('mcp_inventory_check_stock');
    expect(makeToolId('one', 'same')).not.toBe(makeToolId('two', 'same'));
});
test('publishes deterministic immutable snapshots and defensive reads', () => {
    const registry = new MCPToolRegistry();
    registry.publish([entry('zeta', 'same'), entry('alpha', 'same')]);
    const tools = registry.getRegisteredTools();
    expect(tools.map(item => item.id)).toEqual(['mcp_alpha_same', 'mcp_zeta_same']);
    tools[0].inputSchema.properties.changed = true;
    expect(registry.getToolDefinition('mcp_alpha_same').inputSchema.properties.changed).toBeUndefined();
    expect(Object.isFrozen(registry.getToolDefinition('mcp_alpha_same'))).toBe(false);
});
test('bounds schema complexity and rejects prototype pollution keys', () => {
    expect(() => validateSchema(JSON.parse('{"type":"object","__proto__":{"polluted":true}}'))).toThrow();
    const deep = {}; let current = deep; for (let index = 0; index < 22; index++) { current.next = {}; current = current.next; }
    expect(() => validateSchema(deep)).toThrow();
});
