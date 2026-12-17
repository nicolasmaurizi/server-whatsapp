const { OpenAICompatibleProvider } = require('./openai-compatible.provider');

const config = (overrides = {}) => ({
    enabled: true,
    provider: 'openai-compatible',
    baseUrl: 'https://llm.example.test/v1/',
    apiKey: 'secret-key',
    model: 'configured-model',
    timeoutMs: 15_000,
    maxOutputTokens: 500,
    temperature: 0.3,
    systemPrompt: 'Configured system prompt.',
    ...overrides
});

const response = (body, options = {}) => ({
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: jest.fn().mockResolvedValue(body)
});

const request = { messages: [{ role: 'user', content: 'Hello' }] };

describe('OpenAI-compatible provider', () => {
    test('builds the endpoint, authorization, model, messages, and generation parameters', async () => {
        const fetchImpl = jest.fn().mockResolvedValue(response({
            choices: [{ message: { content: 'Hi' }, finish_reason: 'stop' }]
        }));
        const provider = new OpenAICompatibleProvider(config(), { fetchImpl });

        await provider.generateResponse({ ...request, maxOutputTokens: 42, temperature: 0.7 });
        const [url, options] = fetchImpl.mock.calls[0];
        const body = JSON.parse(options.body);
        expect(url).toBe('https://llm.example.test/v1/chat/completions');
        expect(options.redirect).toBe('manual');
        expect(options.headers.authorization).toBe('Bearer secret-key');
        expect(body).toMatchObject({ model: 'configured-model', max_tokens: 42, temperature: 0.7 });
        expect(body.messages).toEqual([
            { role: 'system', content: 'Configured system prompt.' },
            { role: 'user', content: 'Hello' }
        ]);
    });

    test('parses optional usage and finish reason as null when absent', async () => {
        const fetchImpl = jest.fn().mockResolvedValue(response({
            choices: [{ message: { content: 'Hi' } }]
        }));
        const result = await new OpenAICompatibleProvider(config(), { fetchImpl }).generateResponse(request);
        expect(result.usage).toEqual({ inputTokens: null, outputTokens: null, totalTokens: null });
        expect(result.finishReason).toBeNull();
        expect(result.model).toBe('configured-model');
    });

    test.each([
        [401, 'LLM_AUTHENTICATION_ERROR'],
        [403, 'LLM_AUTHENTICATION_ERROR'],
        [429, 'LLM_RATE_LIMIT_ERROR'],
        [500, 'LLM_PROVIDER_ERROR'],
        [302, 'LLM_PROVIDER_ERROR']
    ])('normalizes HTTP %s as %s without parsing sensitive bodies', async (status, code) => {
        const fetchImpl = jest.fn().mockResolvedValue(response({ error: 'secret provider body' }, { ok: false, status }));
        const provider = new OpenAICompatibleProvider(config(), { fetchImpl });
        const error = await provider.generateResponse(request).catch(err => err);
        expect(error).toMatchObject({ code });
        expect(error.message).not.toContain('secret provider body');
    });

    test('rejects invalid JSON and empty generated text', async () => {
        const invalidJson = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockRejectedValue(new SyntaxError('invalid json'))
        });
        await expect(new OpenAICompatibleProvider(config(), { fetchImpl: invalidJson }).generateResponse(request))
            .rejects.toMatchObject({ code: 'LLM_INVALID_RESPONSE' });

        const empty = jest.fn().mockResolvedValue(response({ choices: [{ message: { content: ' ' } }] }));
        await expect(new OpenAICompatibleProvider(config(), { fetchImpl: empty }).generateResponse(request))
            .rejects.toMatchObject({ code: 'LLM_INVALID_RESPONSE' });
    });

    test('normalizes network and timeout failures', async () => {
        const network = jest.fn().mockRejectedValue(new Error('raw network details'));
        await expect(new OpenAICompatibleProvider(config(), { fetchImpl: network }).generateResponse(request))
            .rejects.toMatchObject({ code: 'LLM_NETWORK_ERROR' });

        const timeout = jest.fn((_url, options) => new Promise((resolve, reject) => {
            options.signal.addEventListener('abort', () => {
                const error = new Error('aborted');
                error.name = 'AbortError';
                reject(error);
            });
        }));
        await expect(new OpenAICompatibleProvider(config({ timeoutMs: 5 }), { fetchImpl: timeout }).generateResponse(request))
            .rejects.toMatchObject({ code: 'LLM_TIMEOUT_ERROR' });
    });

    test('supports caller cancellation', async () => {
        const controller = new AbortController();
        const fetchImpl = jest.fn((_url, options) => new Promise((resolve, reject) => {
            options.signal.addEventListener('abort', () => {
                const error = new Error('aborted');
                error.name = 'AbortError';
                reject(error);
            });
        }));
        const promise = new OpenAICompatibleProvider(config(), { fetchImpl })
            .generateResponse({ ...request, signal: controller.signal });
        controller.abort();
        await expect(promise).rejects.toMatchObject({ code: 'LLM_CANCELLED' });
    });

    test('omits authorization for an explicitly local credential-free provider', async () => {
        const fetchImpl = jest.fn().mockResolvedValue(response({ choices: [{ message: { content: 'Local answer' } }] }));
        await new OpenAICompatibleProvider(config({
            baseUrl: 'http://localhost:11434/v1',
            apiKey: ''
        }), { fetchImpl }).generateResponse(request);
        expect(fetchImpl.mock.calls[0][1].headers.authorization).toBeUndefined();
    });
});
