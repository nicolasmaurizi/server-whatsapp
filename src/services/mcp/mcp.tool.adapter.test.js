const { createProviderToolCatalog } = require('./mcp.tool.adapter');

const entry = (id, serverId = 'inventory', name = 'check_stock') => ({ id, serverId, name, description: 'Check stock', inputSchema: { type: 'object', properties: { code: { type: 'string' } } } });

test('advertises only registry entries with deterministic provider-safe names', () => {
    const catalog = createProviderToolCatalog([entry('mcp_inventory_check_stock')]);
    expect(catalog).toEqual([expect.objectContaining({ type: 'function', registryId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock' })]);
    expect(catalog[0].function).toEqual(expect.objectContaining({ name: 'mcp_inventory_check_stock', parameters: expect.any(Object) }));
    expect(Object.isFrozen(catalog[0].function)).toBe(true);
});

test('rejects function-name collisions and oversized catalogs', () => {
    expect(() => createProviderToolCatalog([entry('same'), entry('same', 'other')])).toThrow('collide');
    expect(() => createProviderToolCatalog([entry('one')], { maxBytes: 10 })).toThrow('large');
});
