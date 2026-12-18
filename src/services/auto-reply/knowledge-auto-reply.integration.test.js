const { createLLMService } = require('../llm/llm.service');
const { AutoReplyService } = require('./auto-reply.service');
const { createIncomingMessageHandler } = require('../../handlers/incoming-message.handler');
const { KnowledgeService } = require('../knowledge/knowledge.service');

const aiConfig = {
    enabled: true,
    provider: 'openai-compatible',
    baseUrl: 'http://localhost:11434/v1',
    apiKey: '',
    model: 'test-model',
    timeoutMs: 1000,
    maxOutputTokens: 100,
    temperature: 0.2,
    systemPrompt: 'Answer helpfully.',
    contextMaxTotalChars: 40_000,
    autoReplyMaxConcurrent: 2,
    autoReplyChatCooldownMs: 0,
    autoReplyDedupTtlMs: 600_000,
    autoReplyDedupMaxEntries: 100,
    autoReplyMaxResponseChars: 100,
    autoReplyAllowedChatIds: []
};

const knowledgeConfig = {
    enabled: true,
    hotReloadEnabled: true,
    reloadIntervalMs: 5_000,
    maxFiles: 20,
    maxFileChars: 1000,
    maxTotalChars: 2000
};

function snapshot(content) {
    return {
        documents: [{
            id: 'company',
            filename: 'company.md',
            extension: '.md',
            content,
            characterCount: content.length
        }],
        totalCharacters: content.length
    };
}

function timer() {
    return {
        setTimeout: jest.fn(() => ({ unref: jest.fn() })),
        clearTimeout: jest.fn()
    };
}

function incoming(messageId, text) {
    return {
        type: 'chat',
        fromMe: false,
        from: '123@c.us',
        body: text,
        id: { _serialized: messageId, remote: '123@c.us', fromMe: false }
    };
}

describe('knowledge-to-LLM automatic reply integration', () => {
    test('sends an eligible reply using the actual provider payload with knowledge', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: 'Abrimos a las nueve.' } }] })
        });
        const llmService = createLLMService(aiConfig, { fetchImpl });
        const loader = {
            getFingerprint: jest.fn().mockResolvedValue('initial'),
            load: jest.fn().mockResolvedValue(snapshot('Horario: lunes a viernes, 09:00.'))
        };
        const knowledge = new KnowledgeService({
            config: knowledgeConfig,
            loader,
            timer: timer(),
            logger: { info: jest.fn(), error: jest.fn() }
        });
        await knowledge.initialize();
        const sendMessage = jest.fn().mockResolvedValue(true);
        const reply = new AutoReplyService({
            llmService,
            config: aiConfig,
            knowledgeService: knowledge,
            sendMessage,
            logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() }
        });
        const handler = createIncomingMessageHandler({ autoReplyService: reply, logger: { info: jest.fn(), error: jest.fn() } });

        await expect(handler(incoming('message-1', '¿A qué hora abren?'))).resolves.toEqual({ status: 'sent' });

        const payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
        expect(payload.messages[0].role).toBe('system');
        expect(payload.messages.some(item => item.content.includes('Horario: lunes a viernes, 09:00.'))).toBe(true);
        expect(payload.messages.at(-1)).toEqual({ role: 'user', content: '¿A qué hora abren?' });
        expect(sendMessage).toHaveBeenCalledWith('123@c.us', 'Abrimos a las nueve.');
        expect(loader.getFingerprint).toHaveBeenCalledTimes(2);
    });

    test('uses a newly published snapshot for subsequent requests without filesystem reads', async () => {
        let fingerprint = 'initial';
        let current = snapshot('Precio NV-482: 47.850 pesos argentinos.');
        const loader = {
            getFingerprint: jest.fn(() => Promise.resolve(fingerprint)),
            load: jest.fn(() => Promise.resolve(current))
        };
        const knowledge = new KnowledgeService({
            config: knowledgeConfig,
            loader,
            timer: timer(),
            logger: { info: jest.fn(), error: jest.fn() }
        });
        await knowledge.initialize();
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: 'OK' } }] })
        });
        const reply = new AutoReplyService({
            llmService: createLLMService(aiConfig, { fetchImpl }),
            config: aiConfig,
            knowledgeService: knowledge,
            sendMessage: jest.fn().mockResolvedValue(true),
            logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() }
        });
        const handler = createIncomingMessageHandler({ autoReplyService: reply, logger: { info: jest.fn(), error: jest.fn() } });

        await handler(incoming('message-1', '¿Precio?'));
        const readsBeforeReload = loader.getFingerprint.mock.calls.length;

        fingerprint = 'updated';
        current = snapshot('Precio NV-482: 52.300 pesos argentinos.');
        await expect(knowledge.reloadNow()).resolves.toBe(true);
        await handler(incoming('message-2', '¿Precio actualizado?'));

        const secondPayload = JSON.parse(fetchImpl.mock.calls[1][1].body);
        expect(secondPayload.messages.some(item => item.content.includes('52.300 pesos argentinos.'))).toBe(true);
        expect(secondPayload.messages.some(item => item.content.includes('47.850 pesos argentinos.'))).toBe(false);
        expect(loader.getFingerprint.mock.calls.length).toBeGreaterThan(readsBeforeReload);
    });

    test('keeps the last good snapshot after an invalid update and recovers later', async () => {
        let fingerprint = 'initial';
        let invalid = false;
        const loader = {
            getFingerprint: jest.fn(() => Promise.resolve(fingerprint)),
            load: jest.fn(() => invalid
                ? Promise.reject(Object.assign(new Error('invalid JSON'), { code: 'KNOWLEDGE_CONTENT_ERROR' }))
                : Promise.resolve(snapshot('Garantía: 18 meses.')))
        };
        const logs = { info: jest.fn(), error: jest.fn(), warn: jest.fn() };
        const knowledge = new KnowledgeService({ config: knowledgeConfig, loader, timer: timer(), logger: logs });
        await knowledge.initialize();
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: 'OK' } }] })
        });
        const reply = new AutoReplyService({
            llmService: createLLMService(aiConfig, { fetchImpl }),
            config: aiConfig,
            knowledgeService: knowledge,
            sendMessage: jest.fn().mockResolvedValue(true),
            logger: logs
        });
        const handler = createIncomingMessageHandler({ autoReplyService: reply, logger: logs });

        fingerprint = 'invalid';
        invalid = true;
        await expect(knowledge.reloadNow()).resolves.toBe(false);
        await handler(incoming('message-1', '¿Garantía?'));
        let payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
        expect(payload.messages.some(item => item.content.includes('Garantía: 18 meses.'))).toBe(true);

        invalid = false;
        fingerprint = 'recovered';
        loader.load.mockImplementation(() => Promise.resolve(snapshot('Garantía: 18 meses y soporte.')));
        await expect(knowledge.reloadNow()).resolves.toBe(true);
        expect(knowledge.getMetadata().lastReloadStatus).toBe('success');
        expect(logs.error).toHaveBeenCalledTimes(1);
    });
});
