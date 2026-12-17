const { loadAIConfig } = require('../../config/ai.config');
const { createLLMService } = require('./llm.service');

const config = (overrides = {}) => loadAIConfig({
    AI_AUTO_REPLY_ENABLED: 'true',
    LLM_BASE_URL: 'https://llm.example.test/v1',
    LLM_API_KEY: 'secret-test-key',
    LLM_MODEL: 'test-model',
    ...overrides
});

const response = (body, options = {}) => ({
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: jest.fn().mockResolvedValue(body)
});

describe('generic LLM service', () => {
    test('disabled service does not invoke a provider', async () => {
        const fetchImpl = jest.fn().mockResolvedValue(response({
            choices: [{ message: { content: 'ok' } }]
        }));
        const service = createLLMService(loadAIConfig({}), { fetchImpl });

        await expect(service.generateResponse({ messages: [{ role: 'user', content: 'Hello' }] }))
            .rejects.toMatchObject({ code: 'LLM_DISABLED' });
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    test('invokes the provider and normalizes its response', async () => {
        const fetchImpl = jest.fn().mockResolvedValue(response({
            model: 'server-model',
            choices: [{ message: { content: 'Hello back.' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 }
        }));
        const service = createLLMService(config(), { fetchImpl });

        const result = await service.generateResponse({
            systemPrompt: 'Be concise.',
            messages: [{ role: 'user', content: 'Hello' }]
        });

        expect(result).toMatchObject({
            text: 'Hello back.',
            provider: 'openai-compatible',
            model: 'server-model',
            usage: { inputTokens: 4, outputTokens: 3, totalTokens: 7 },
            finishReason: 'stop'
        });
        expect(result.latencyMs).toEqual(expect.any(Number));
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    test('rejects invalid requests and does not mutate caller input', async () => {
        const fetchImpl = jest.fn().mockResolvedValue(response({
            choices: [{ message: { content: 'ok' } }]
        }));
        const service = createLLMService(config(), { fetchImpl });
        const messages = [{ role: 'user', content: 'Hello' }];

        await expect(service.generateResponse({ messages })).resolves.toBeDefined();
        expect(messages).toEqual([{ role: 'user', content: 'Hello' }]);
        await expect(service.generateResponse({ messages: [] })).rejects.toMatchObject({ code: 'LLM_INVALID_REQUEST' });
        await expect(service.generateResponse({ messages: [{ role: 'tool', content: 'x' }] }))
            .rejects.toMatchObject({ code: 'LLM_INVALID_REQUEST' });
        await expect(service.generateResponse({ messages: [{ role: 'user', content: ' ' }] }))
            .rejects.toMatchObject({ code: 'LLM_INVALID_REQUEST' });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    test('normalizes provider failures without exposing provider details', async () => {
        const fetchImpl = jest.fn().mockRejectedValue(new Error('secret-test-key provider payload'));
        const service = createLLMService(config(), { fetchImpl });

        const error = await service.generateResponse({ messages: [{ role: 'user', content: 'Hello' }] }).catch(err => err);
        expect(error).toMatchObject({ code: 'LLM_NETWORK_ERROR' });
        expect(error.message).not.toContain('secret-test-key');
        expect(error.message).not.toContain('provider payload');
    });
});
