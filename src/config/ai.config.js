const { createError, CODES } = require('../services/llm/llm.errors');

const DEFAULTS = Object.freeze({
    provider: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    timeoutMs: 15_000,
    maxOutputTokens: 500,
    temperature: 0.3,
    systemPrompt: "Respond helpfully and concisely in the user's language.",
    autoReplyMaxConcurrent: 3,
    autoReplyChatCooldownMs: 5_000,
    autoReplyDedupTtlMs: 600_000,
    autoReplyDedupMaxEntries: 10_000,
    autoReplyMaxResponseChars: 2_000,
    autoReplyAllowedChatIds: [],
    contextMaxTotalChars: 40_000
});

function loadAIConfig(env = process.env) {
    const enabled = parseBoolean(env.AI_AUTO_REPLY_ENABLED, false, 'AI_AUTO_REPLY_ENABLED');
    const config = {
        enabled,
        provider: env.LLM_PROVIDER || DEFAULTS.provider,
        baseUrl: env.LLM_BASE_URL || DEFAULTS.baseUrl,
        apiKey: env.LLM_API_KEY || '',
        model: env.LLM_MODEL || '',
        timeoutMs: parseInteger(env.LLM_TIMEOUT_MS, DEFAULTS.timeoutMs, 'LLM_TIMEOUT_MS', 1, 120_000),
        maxOutputTokens: parseInteger(env.LLM_MAX_OUTPUT_TOKENS, DEFAULTS.maxOutputTokens, 'LLM_MAX_OUTPUT_TOKENS', 1, 8_192),
        temperature: parseNumber(env.LLM_TEMPERATURE, DEFAULTS.temperature, 'LLM_TEMPERATURE', 0, 2),
        systemPrompt: env.AI_SYSTEM_PROMPT || DEFAULTS.systemPrompt,
        autoReplyMaxConcurrent: parseInteger(env.AI_AUTO_REPLY_MAX_CONCURRENT, DEFAULTS.autoReplyMaxConcurrent, 'AI_AUTO_REPLY_MAX_CONCURRENT', 1, 100),
        autoReplyChatCooldownMs: parseInteger(env.AI_AUTO_REPLY_CHAT_COOLDOWN_MS, DEFAULTS.autoReplyChatCooldownMs, 'AI_AUTO_REPLY_CHAT_COOLDOWN_MS', 0, 86_400_000),
        autoReplyDedupTtlMs: parseInteger(env.AI_AUTO_REPLY_DEDUP_TTL_MS, DEFAULTS.autoReplyDedupTtlMs, 'AI_AUTO_REPLY_DEDUP_TTL_MS', 1_000, 86_400_000),
        autoReplyDedupMaxEntries: parseInteger(env.AI_AUTO_REPLY_DEDUP_MAX_ENTRIES, DEFAULTS.autoReplyDedupMaxEntries, 'AI_AUTO_REPLY_DEDUP_MAX_ENTRIES', 1, 100_000),
        autoReplyMaxResponseChars: parseInteger(env.AI_AUTO_REPLY_MAX_RESPONSE_CHARS, DEFAULTS.autoReplyMaxResponseChars, 'AI_AUTO_REPLY_MAX_RESPONSE_CHARS', 1, 20_000),
        autoReplyAllowedChatIds: parseAllowlist(env.AI_AUTO_REPLY_ALLOWED_CHAT_IDS),
        contextMaxTotalChars: parseInteger(env.AI_CONTEXT_MAX_TOTAL_CHARS, DEFAULTS.contextMaxTotalChars, 'AI_CONTEXT_MAX_TOTAL_CHARS', 1, 100_000)
    };

    if (!enabled) return Object.freeze(config);

    if (config.provider !== 'openai-compatible') {
        throw configurationError('Unsupported LLM provider.');
    }
    validateBaseUrl(config.baseUrl);
    if (!config.model.trim()) throw configurationError('LLM_MODEL is required when AI is enabled.');
    if (config.systemPrompt.length > 20_000) throw configurationError('AI_SYSTEM_PROMPT is too large.');
    if (!isLocalUrl(new URL(config.baseUrl)) && !config.apiKey.trim()) {
        throw configurationError('LLM_API_KEY is required for remote providers.');
    }

    return Object.freeze(config);
}

function parseBoolean(value, defaultValue, name) {
    if (value === undefined || value === '') return defaultValue;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
    throw configurationError(`${name} must be true or false.`);
}

function parseInteger(value, defaultValue, name, min, max) {
    if (value === undefined || value === '') return defaultValue;
    if (!/^-?\d+$/.test(String(value).trim())) throw configurationError(`${name} is invalid.`);
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw configurationError(`${name} is invalid.`);
    return parsed;
}

function parseNumber(value, defaultValue, name, min, max) {
    if (value === undefined || value === '') return defaultValue;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw configurationError(`${name} is invalid.`);
    return parsed;
}

function validateBaseUrl(value) {
    let url;
    try {
        url = new URL(value);
    } catch {
        throw configurationError('LLM_BASE_URL is invalid.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw configurationError('LLM_BASE_URL is invalid.');
    }
    if (url.protocol !== 'https:' && !isLocalUrl(url)) {
        throw configurationError('Remote LLM providers must use HTTPS.');
    }
    return url;
}

function isLocalUrl(url) {
    const hostname = url.hostname.toLowerCase();
    return hostname === 'localhost' || hostname.endsWith('.localhost') ||
        hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

function configurationError(message) {
    return createError(CODES.CONFIGURATION, message);
}

function parseAllowlist(value) {
    if (value === undefined || value.trim() === '') return [];
    const values = value.split(',').map(item => item.trim()).filter(Boolean);
    if (values.some(item => /\s/.test(item))) throw configurationError('AI_AUTO_REPLY_ALLOWED_CHAT_IDS is invalid.');
    return [...new Set(values)];
}

module.exports = {
    DEFAULTS,
    loadAIConfig,
    isLocalUrl,
    validateBaseUrl
};
