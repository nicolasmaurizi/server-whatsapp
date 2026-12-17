const { AutoReplyService } = require('./auto-reply.service');

const makeConfig = (overrides = {}) => ({
    systemPrompt: 'Be concise.',
    autoReplyMaxConcurrent: 2,
    autoReplyChatCooldownMs: 0,
    autoReplyDedupTtlMs: 600_000,
    autoReplyDedupMaxEntries: 100,
    autoReplyMaxResponseChars: 100,
    autoReplyAllowedChatIds: [],
    ...overrides
});

const message = (overrides = {}) => ({
    messageId: 'false_123@c.us_ABC',
    chatId: '123@c.us',
    text: 'Hello',
    ...overrides
});

const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

describe('AutoReplyService', () => {
    test('passes only message text to the LLM and replies to the original chat', async () => {
        const llmService = { generateResponse: jest.fn().mockResolvedValue({ text: 'Hi there' }) };
        const sendMessage = jest.fn().mockResolvedValue(true);
        const service = new AutoReplyService({ llmService, config: makeConfig(), sendMessage, logger });

        await expect(service.process(message())).resolves.toEqual({ status: 'sent' });
        expect(llmService.generateResponse).toHaveBeenCalledWith({
            systemPrompt: 'Be concise.',
            messages: [{ role: 'user', content: 'Hello' }]
        });
        expect(JSON.stringify(llmService.generateResponse.mock.calls[0])).not.toContain('123@c.us');
        expect(sendMessage).toHaveBeenCalledWith('123@c.us', 'Hi there');
    });

    test('honors an allowlist and ignores unlisted chats', async () => {
        const llmService = { generateResponse: jest.fn() };
        const sendMessage = jest.fn();
        const service = new AutoReplyService({
            llmService,
            config: makeConfig({ autoReplyAllowedChatIds: ['allowed@lid'] }),
            sendMessage,
            logger
        });

        await expect(service.process(message({ chatId: 'other@c.us' }))).resolves.toEqual({ status: 'ignored', reason: 'not_allowlisted' });
        expect(llmService.generateResponse).not.toHaveBeenCalled();
    });

    test('deduplicates concurrent events and prevents duplicate replies', async () => {
        let resolveLLM;
        const llmService = { generateResponse: jest.fn(() => new Promise(resolve => { resolveLLM = resolve; })) };
        const sendMessage = jest.fn().mockResolvedValue(true);
        const service = new AutoReplyService({ llmService, config: makeConfig(), sendMessage, logger });

        const first = service.process(message());
        const second = await service.process(message());
        resolveLLM({ text: 'Only once' });

        await expect(first).resolves.toEqual({ status: 'sent' });
        expect(second.status).toBe('ignored');
        expect(llmService.generateResponse).toHaveBeenCalledTimes(1);
        expect(sendMessage).toHaveBeenCalledTimes(1);
    });

    test('enforces global concurrency and per-chat cooldown', async () => {
        let resolveFirst;
        const llmService = { generateResponse: jest.fn(() => new Promise(resolve => { resolveFirst = resolve; })) };
        const service = new AutoReplyService({
            llmService,
            config: makeConfig({ autoReplyMaxConcurrent: 1, autoReplyChatCooldownMs: 5000 }),
            sendMessage: jest.fn(),
            logger
        });

        const first = service.process(message({ chatId: 'one@lid', messageId: 'one' }));
        await Promise.resolve();
        const second = service.process(message({ chatId: 'two@lid', messageId: 'two' }));
        expect(service.activeCount).toBe(1);
        expect(llmService.generateResponse).toHaveBeenCalledTimes(1);
        resolveFirst({ text: 'done' });
        await expect(second).resolves.toEqual({ status: 'ignored', reason: 'global_capacity' });
        await first;
        await expect(service.process(message({ chatId: 'one@lid', messageId: 'another' })))
            .resolves.toEqual({ status: 'ignored', reason: 'chat_cooldown' });
    });

    test('does not send empty or oversized responses and releases state after errors', async () => {
        const llmService = { generateResponse: jest.fn()
            .mockResolvedValueOnce({ text: ' ' })
            .mockResolvedValueOnce({ text: '123456' })
            .mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'LLM_TIMEOUT_ERROR' })) };
        const sendMessage = jest.fn();
        const service = new AutoReplyService({
            llmService,
            config: makeConfig({ autoReplyMaxResponseChars: 5 }),
            sendMessage,
            logger
        });

        await expect(service.process(message({ messageId: 'empty' }))).resolves.toMatchObject({ status: 'ignored', reason: 'invalid_response' });
        await expect(service.process(message({ messageId: 'large' }))).resolves.toMatchObject({ status: 'ignored', reason: 'response_too_large' });
        await expect(service.process(message({ messageId: 'error' }))).resolves.toMatchObject({ status: 'failed', code: 'LLM_TIMEOUT_ERROR' });
        expect(sendMessage).not.toHaveBeenCalled();
        expect(service.activeCount).toBe(0);
        expect(service.inFlightChats.size).toBe(0);
    });

    test('shutdown prevents new automatic replies', async () => {
        const llmService = { generateResponse: jest.fn() };
        const service = new AutoReplyService({ llmService, config: makeConfig(), sendMessage: jest.fn(), logger });
        service.shutdown();

        await expect(service.process(message())).resolves.toEqual({ status: 'ignored', reason: 'shutdown' });
        expect(llmService.generateResponse).not.toHaveBeenCalled();
    });
});
