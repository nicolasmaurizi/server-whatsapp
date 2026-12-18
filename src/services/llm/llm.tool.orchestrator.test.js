const { LLMToolOrchestrator } = require('./llm.tool.orchestrator');

const context = { systemPrompt: 'Be concise.', messages: [{ role: 'user', content: 'Check stock' }] };
const tools = [{ type: 'function', function: { name: 'mcp_inventory_check_stock', parameters: { type: 'object' } }, registryId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock' }];
const config = { maxToolCalls: 3, maxToolRounds: 1, maxExecutionDurationMs: 5000, maxConcurrentToolExecutions: 3 };

test('executes a proposal and preserves the conversation in a tool-role continuation without tools', async () => {
    const llmService = { generateResponse: jest.fn()
        .mockResolvedValueOnce({ type: 'tool_calls', calls: [{ callId: 'call_1', providerName: 'mcp_inventory_check_stock', toolId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock', arguments: { code: 'NV-482' } }] })
        .mockResolvedValueOnce({ text: 'Hay stock.' }) };
    const executionPolicy = { authorizeBatch: jest.fn(calls => calls.map(call => ({ call, target: { tool: { name: 'check_stock', id: call.toolId }, client: {} } }))) };
    const executor = { executeBatch: jest.fn().mockResolvedValue([{ callId: 'call_1', ok: true, result: { structuredContent: { stock: 12 } } }]) };
    const orchestrator = new LLMToolOrchestrator({ llmService, executionPolicy, executor, config });
    await expect(orchestrator.run(context, tools, 'chat@c.us', new AbortController().signal)).resolves.toMatchObject({ text: 'Hay stock.' });
    const continuation = llmService.generateResponse.mock.calls[1][0];
    expect(continuation.tools).toBeUndefined();
    expect(continuation.messages).toEqual([
        context.messages[0],
        expect.objectContaining({ role: 'assistant', content: null, tool_calls: [expect.objectContaining({ id: 'call_1' })] }),
        { role: 'tool', tool_call_id: 'call_1', content: JSON.stringify({ structuredContent: { stock: 12 } }) }
    ]);
});

test('fails closed when the model proposes another tool round', async () => {
    const llmService = { generateResponse: jest.fn().mockResolvedValueOnce({ type: 'tool_calls', calls: [{ callId: 'call_1', providerName: 'mcp_inventory_check_stock', toolId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock', arguments: {} }] }).mockResolvedValueOnce({ type: 'tool_calls', calls: [] }) };
    const orchestrator = new LLMToolOrchestrator({ llmService, executionPolicy: { authorizeBatch: calls => calls.map(call => ({ call, target: { tool: { name: 'check_stock' }, client: {} } })) }, executor: { executeBatch: jest.fn().mockResolvedValue([{ callId: 'call_1', ok: false, result: { error: 'MCP_TOOL_UNAVAILABLE' } }]) }, config });
    await expect(orchestrator.run(context, tools, 'chat@c.us', new AbortController().signal)).rejects.toMatchObject({ code: 'LLM_UNEXPECTED_TOOL_CALLS' });
});
