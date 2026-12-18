const { AutoReplyService } = require('./auto-reply.service');

test('defers tool-call proposals and never sends them to WhatsApp', async () => {
    const sendMessage = jest.fn();
    const service = new AutoReplyService({
        llmService: { generateResponse: jest.fn().mockResolvedValue({ type: 'tool_calls', calls: [{ callId: 'call_1', toolId: 'mcp_inventory_check_stock', serverId: 'inventory', toolName: 'check_stock', arguments: { code: 'NV-482' } }] }) },
        config: { systemPrompt: 'Be concise.', autoReplyMaxConcurrent: 1, autoReplyChatCooldownMs: 0, autoReplyDedupTtlMs: 1000, autoReplyDedupMaxEntries: 10, autoReplyMaxResponseChars: 100, contextMaxTotalChars: 1000, autoReplyAllowedChatIds: [] },
        sendMessage,
        logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() }
    });
    const result = await service.process({ messageId: 'm1', chatId: 'chat@c.us', text: 'Check stock' });
    expect(result.status).toBe('deferred_tool_calls');
    expect(sendMessage).not.toHaveBeenCalled();
    expect(service.activeCount).toBe(0);
});

test('advertises no tools when MCP is disabled', async () => {
    const generateResponse = jest.fn().mockResolvedValue({ text: 'No tools.' });
    const service = new AutoReplyService({ llmService: { generateResponse }, config: { systemPrompt: 'Be concise.', autoReplyMaxConcurrent: 1, autoReplyChatCooldownMs: 0, autoReplyDedupTtlMs: 1000, autoReplyDedupMaxEntries: 10, autoReplyMaxResponseChars: 100, contextMaxTotalChars: 1000, autoReplyAllowedChatIds: [] }, sendMessage: jest.fn(), mcpEnabled: false, toolRegistry: { getRegisteredTools: jest.fn(() => [{ id: 'secret', serverId: 's', name: 'secret', inputSchema: { type: 'object' } }]) }, logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } });
    await service.process({ messageId: 'm2', chatId: 'chat@c.us', text: 'Hello' });
    expect(generateResponse.mock.calls[0][0].tools).toBeUndefined();
});
