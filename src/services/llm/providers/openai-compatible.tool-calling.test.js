const { createLLMService } = require('../llm.service');
const { loadAIConfig } = require('../../../config/ai.config');

const config = loadAIConfig({ AI_AUTO_REPLY_ENABLED: 'true', LLM_BASE_URL: 'https://llm.example.test/v1', LLM_API_KEY: 'secret', LLM_MODEL: 'tool-model' });
const response = body => ({ ok: true, status: 200, json: jest.fn().mockResolvedValue(body) });
const tool = { type: 'function', function: { name: 'mcp_inventory_check_stock', description: 'Check stock', parameters: { type: 'object', properties: { code: { type: 'string' } } } }, registryId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock' };

test('sends standard OpenAI-compatible tools and normalizes proposals', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response({ model: 'tool-model', choices: [{ message: { content: null, tool_calls: [{ type: 'function', id: 'call_1', function: { name: 'mcp_inventory_check_stock', arguments: '{"code":"NV-482"}' } } ] }, finish_reason: 'tool_calls' }] }));
    const service = createLLMService(config, { fetchImpl });
    const result = await service.generateResponse({ messages: [{ role: 'user', content: 'Check stock' }], tools: [tool], maxToolCalls: 3 });
    const payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(payload.tools).toEqual([{ type: 'function', function: tool.function }]);
    expect(payload.tool_choice).toBe('auto');
    expect(result).toMatchObject({ type: 'tool_calls', calls: [{ toolId: 'mcp_inventory_check_stock', serverId: 'inventory' }] });
});

test('rejects mixed provider text and tool calls without retrying', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response({ choices: [{ message: { content: 'do this', tool_calls: [{ type: 'function', id: 'call_1', function: { name: 'mcp_inventory_check_stock', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] }));
    const service = createLLMService(config, { fetchImpl });
    await expect(service.generateResponse({ messages: [{ role: 'user', content: 'Check stock' }], tools: [tool] })).rejects.toMatchObject({ code: 'LLM_INVALID_RESPONSE' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
});
