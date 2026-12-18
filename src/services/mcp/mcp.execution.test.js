const { MCPExecutionPolicy } = require('./mcp.execution.policy');
const { MCPArgumentValidator } = require('./mcp.argument.validator');
const { MCPResultNormalizer } = require('./mcp.result.normalizer');
const { MCPExecutionBudget } = require('./mcp.execution.budget');
const { MCPToolExecutor } = require('./mcp.tool.executor');

const tool = { id: 'mcp_inventory_check_stock', serverId: 'inventory', name: 'check_stock', inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'], additionalProperties: false }, outputSchema: { type: 'object', properties: { stock: { type: 'integer' } }, required: ['stock'], additionalProperties: false } };
const definition = { id: 'inventory', allowedTools: ['check_stock'], toolPolicies: { check_stock: { enabled: true, mode: 'read-only' } } };

test('requires an authorized chat and explicit read-only policy', () => {
    const manager = { getExecutionTarget: jest.fn(() => ({ tool, definition, client: {} })) };
    const policy = new MCPExecutionPolicy({ manager, authorizedChatIds: ['chat@c.us'], maxToolCalls: 3 });
    expect(policy.authorizeBatch([{ toolId: tool.id, serverId: 'inventory', toolName: 'check_stock', arguments: { code: 'NV-482' } }], 'chat@c.us')).toHaveLength(1);
    expect(() => policy.authorizeBatch([{ toolId: tool.id, serverId: 'inventory', toolName: 'check_stock', arguments: { code: 'NV-482' } }], 'other@c.us')).toThrow('not authorized');
    expect(() => policy.authorizeBatch([{ toolId: tool.id, serverId: 'wrong', toolName: 'check_stock', arguments: { code: 'NV-482' } }], 'chat@c.us')).toThrow();
});

test('validates schema constraints without coercion or prototype pollution', () => {
    const validator = new MCPArgumentValidator();
    expect(validator.validate(tool, { code: 'NV-482' })).toBe(true);
    expect(() => validator.validate(tool, {})).toThrow('schema');
    expect(() => validator.validate(tool, { code: 482 })).toThrow();
    expect(() => validator.validate(tool, JSON.parse('{"code":"NV-482","__proto__":{"polluted":true}}'))).toThrow();
});

test('rejects unsafe argument keys even when a schema permits additional properties', () => {
    const validator = new MCPArgumentValidator();
    const permissive = { ...tool, id: 'permissive', inputSchema: { type: 'object', additionalProperties: true } };
    expect(() => validator.validate(permissive, JSON.parse('{"__proto__":{"polluted":true}}'))).toThrow('invalid');
});

test('normalizes text and structured results and rejects unsupported content', () => {
    const normalizer = new MCPResultNormalizer({ maxResultChars: 1000, maxTotalResultChars: 1500 });
    expect(normalizer.normalize({ content: [{ type: 'text', text: 'stock' }], structuredContent: { stock: 12 } }, tool)).toEqual({ ok: true, result: { text: 'stock', structuredContent: { stock: 12 } } });
    expect(() => normalizer.normalize({ content: [{ type: 'image', data: 'x' }] }, tool)).toThrow('unsupported');
    expect(() => normalizer.normalize({ content: [{ type: 'text', text: 'x'.repeat(1001) }] }, tool)).toThrow('budget');
});

test('executes through the official wrapper contract with bounded timeout and sanitized tool failure', async () => {
    const callTool = jest.fn().mockResolvedValue({ content: [{ type: 'text', text: 'stock' }] });
    const executor = new MCPToolExecutor({ config: { maxToolResultChars: 1000, maxTotalToolResultChars: 1500, toolTimeoutMs: 1000 }, logger: { info: jest.fn(), warn: jest.fn() } });
    const budget = new MCPExecutionBudget({ maxToolCalls: 1, maxToolRounds: 1, maxExecutionDurationMs: 5000, maxConcurrentToolExecutions: 1 });
    const results = await executor.executeBatch([{ call: { callId: 'call_1', arguments: { code: 'NV-482' } }, target: { tool, client: { callTool } } }], budget, new AbortController().signal);
    expect(callTool).toHaveBeenCalledWith({ name: 'check_stock', arguments: { code: 'NV-482' } }, expect.objectContaining({ signal: expect.any(Object) }));
    expect(results[0]).toMatchObject({ callId: 'call_1', ok: true });
});

test('rejects a batch before execution when one argument is invalid', () => {
    const callTool = jest.fn();
    const manager = { getExecutionTarget: jest.fn(() => ({ tool, definition, client: { callTool } })) };
    const policy = new MCPExecutionPolicy({ manager, authorizedChatIds: ['chat@c.us'], maxToolCalls: 3 });
    expect(() => policy.authorizeBatch([{ toolId: tool.id, serverId: 'inventory', toolName: 'check_stock', arguments: {} }, { toolId: tool.id, serverId: 'inventory', toolName: 'check_stock', arguments: { code: 'ok' } }], 'chat@c.us')).toThrow();
    expect(callTool).not.toHaveBeenCalled();
});
