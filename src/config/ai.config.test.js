const { loadAIConfig } = require('./ai.config');

const enabledEnv = (overrides = {}) => ({
    AI_AUTO_REPLY_ENABLED: 'true',
    LLM_PROVIDER: 'openai-compatible',
    LLM_BASE_URL: 'https://llm.example.test/v1',
    LLM_API_KEY: 'test-key',
    LLM_MODEL: 'test-model',
    ...overrides
});

describe('AI configuration', () => {
    test('defaults to disabled without requiring credentials or a model', () => {
        const config = loadAIConfig({});
        expect(config.enabled).toBe(false);
        expect(config.apiKey).toBe('');
        expect(config.model).toBe('');
    });

    test('accepts explicit false and true values', () => {
        expect(loadAIConfig({ AI_AUTO_REPLY_ENABLED: 'false' }).enabled).toBe(false);
        expect(loadAIConfig(enabledEnv()).enabled).toBe(true);
    });

    test('rejects ambiguous feature flag values', () => {
        expect(() => loadAIConfig({ AI_AUTO_REPLY_ENABLED: 'yes' })).toThrow('AI_AUTO_REPLY_ENABLED must be true or false');
    });

    test.each([
        ['provider', { LLM_PROVIDER: 'other' }],
        ['model', { LLM_MODEL: '' }],
        ['url', { LLM_BASE_URL: 'http://remote.example.test/v1' }],
        ['timeout', { LLM_TIMEOUT_MS: '0' }],
        ['tokens', { LLM_MAX_OUTPUT_TOKENS: '0' }],
        ['temperature', { LLM_TEMPERATURE: '3' }]
    ])('rejects invalid enabled %s configuration', (_name, overrides) => {
        expect(() => loadAIConfig(enabledEnv(overrides))).toThrow(/LLM|Unsupported/);
    });

    test('requires credentials for a remote provider', () => {
        expect(() => loadAIConfig(enabledEnv({ LLM_API_KEY: '' }))).toThrow('LLM_API_KEY is required');
    });

    test('allows credential-free explicitly local configuration', () => {
        const config = loadAIConfig(enabledEnv({
            LLM_BASE_URL: 'http://localhost:11434/v1',
            LLM_API_KEY: ''
        }));
        expect(config.baseUrl).toBe('http://localhost:11434/v1');
    });

    test('loads bounded automatic reply limits and chat allowlist', () => {
        const config = loadAIConfig(enabledEnv({
            AI_AUTO_REPLY_MAX_CONCURRENT: '5',
            AI_AUTO_REPLY_CHAT_COOLDOWN_MS: '100',
            AI_AUTO_REPLY_DEDUP_TTL_MS: '2000',
            AI_AUTO_REPLY_DEDUP_MAX_ENTRIES: '50',
            AI_AUTO_REPLY_MAX_RESPONSE_CHARS: '1000',
            AI_AUTO_REPLY_ALLOWED_CHAT_IDS: '123@c.us, 456@lid,123@c.us'
        }));
        expect(config.autoReplyMaxConcurrent).toBe(5);
        expect(config.autoReplyChatCooldownMs).toBe(100);
        expect(config.autoReplyDedupTtlMs).toBe(2000);
        expect(config.autoReplyDedupMaxEntries).toBe(50);
        expect(config.autoReplyMaxResponseChars).toBe(1000);
        expect(config.autoReplyAllowedChatIds).toEqual(['123@c.us', '456@lid']);
        expect(config.contextMaxTotalChars).toBe(40_000);
    });

    test('loads and validates the complete context limit', () => {
        expect(loadAIConfig(enabledEnv({ AI_CONTEXT_MAX_TOTAL_CHARS: '50000' })).contextMaxTotalChars).toBe(50_000);
        expect(() => loadAIConfig(enabledEnv({ AI_CONTEXT_MAX_TOTAL_CHARS: '0' })))
            .toThrow('AI_CONTEXT_MAX_TOTAL_CHARS is invalid');
    });

    test('rejects invalid automatic reply limits', () => {
        expect(() => loadAIConfig(enabledEnv({ AI_AUTO_REPLY_MAX_CONCURRENT: '0' })))
            .toThrow('AI_AUTO_REPLY_MAX_CONCURRENT is invalid');
        expect(() => loadAIConfig(enabledEnv({ AI_AUTO_REPLY_ALLOWED_CHAT_IDS: '123 @c.us' })))
            .toThrow('AI_AUTO_REPLY_ALLOWED_CHAT_IDS is invalid');
    });

    test('does not expose credentials through configuration errors', () => {
        expect(() => loadAIConfig(enabledEnv({ LLM_MODEL: '' }))).not.toThrow('test-key');
    });
});
