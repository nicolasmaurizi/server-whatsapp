const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createDemoServer } = require('../../../examples/mcp-demo-server/src/server');
const { MCPManager } = require('./mcp.manager');
const { MCPExecutionPolicy } = require('./mcp.execution.policy');
const { MCPToolExecutor } = require('./mcp.tool.executor');
const { LLMToolOrchestrator } = require('../llm/llm.tool.orchestrator');
const { AutoReplyService } = require('../auto-reply/auto-reply.service');

test('runs a local demo MCP tool through the existing client and mocked LLM continuation', async () => {
    const demo = createDemoServer({ host: '127.0.0.1', port: 0, path: '/mcp', authEnabled: true, token: 'demo-token', maxRequestBytes: 64 * 1024 });
    await demo.start();
    const port = demo.server.address().port;
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'noventia-e2e-'));
    const configFile = path.join(directory, 'mcp.json');
    await fs.writeFile(configFile, JSON.stringify({ mcpServers: { noventia: { enabled: true, transport: 'streamable-http', url: `http://127.0.0.1:${port}/mcp`, auth: { type: 'bearer', tokenEnv: 'MCP_NOVENTIA_TOKEN' }, allowedTools: ['check_stock'], toolPolicies: { check_stock: { enabled: true, mode: 'read-only' } } } } }));
    const manager = new MCPManager({ config: { enabled: true, configFile, maxServers: 5, discoveryTimeoutMs: 3000, maxToolsPerServer: 50, maxDiscoveryPages: 10 }, env: { MCP_NOVENTIA_TOKEN: 'demo-token' }, logger: { error: jest.fn(), warn: jest.fn() } });
    const fetchImpl = jest.fn()
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn().mockResolvedValue({ choices: [{ message: { content: null, tool_calls: [{ type: 'function', id: 'call_1', function: { name: 'mcp_noventia_check_stock', arguments: '{"product_code":"NV-482"}' } }] }, finish_reason: 'tool_calls' }] }) })
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn().mockResolvedValue({ choices: [{ message: { content: 'Hay 12 unidades disponibles.' }, finish_reason: 'stop' }] }) });
    const llmService = { generateResponse: jest.fn(async request => { const body = JSON.parse(JSON.stringify(request)); return body.tools ? { type: 'tool_calls', calls: [{ callId: 'call_1', providerName: 'mcp_noventia_check_stock', toolId: 'mcp_noventia_check_stock', serverId: 'noventia', toolName: 'check_stock', arguments: { product_code: 'NV-482' } }] } : { text: 'Hay 12 unidades disponibles.' }; }) };
    const config = { maxToolCalls: 3, maxToolRounds: 1, maxExecutionDurationMs: 10000, maxConcurrentToolExecutions: 3, toolTimeoutMs: 3000, maxToolResultChars: 12000, maxTotalToolResultChars: 24000 };
    const policy = new MCPExecutionPolicy({ manager, authorizedChatIds: ['chat@c.us'], maxToolCalls: 3 });
    const executor = new MCPToolExecutor({ config, logger: { info: jest.fn(), warn: jest.fn() } });
    const orchestrator = new LLMToolOrchestrator({ llmService, executionPolicy: policy, executor, config });
    const sent = jest.fn().mockResolvedValue(true);
    try {
        await manager.initialize();
        const service = new AutoReplyService({ llmService, config: { systemPrompt: 'Be concise.', autoReplyMaxConcurrent: 1, autoReplyChatCooldownMs: 0, autoReplyDedupTtlMs: 1000, autoReplyDedupMaxEntries: 10, autoReplyMaxResponseChars: 100, contextMaxTotalChars: 10000, autoReplyAllowedChatIds: ['chat@c.us'] }, sendMessage: sent, toolRegistry: manager, mcpEnabled: true, executionEnabled: true, authorizedExecutionChatIds: ['chat@c.us'], maxToolCalls: 3, toolOrchestrator: orchestrator, logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } });
        await expect(service.process({ messageId: 'm1', chatId: 'chat@c.us', text: '¿Hay NV-482?' })).resolves.toEqual({ status: 'sent' });
        expect(sent).toHaveBeenCalledWith('chat@c.us', 'Hay 12 unidades disponibles.');
        expect(llmService.generateResponse).toHaveBeenCalledTimes(2);
        expect(llmService.generateResponse.mock.calls[1][0].messages.some(message => message.role === 'tool' && message.content.includes('availableStock'))).toBe(true);
    } finally { await manager.shutdown(); await demo.close(); await fs.rm(directory, { recursive: true, force: true }); }
});
