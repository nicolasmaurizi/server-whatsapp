const path = require('path');

const DEFAULTS = Object.freeze({
    enabled: false,
    directory: './knowledge',
    maxFiles: 20,
    maxFileChars: 10_000,
    maxTotalChars: 20_000,
    hotReloadEnabled: false,
    reloadIntervalMs: 5_000
});

const LIMITS = Object.freeze({
    maxFiles: { min: 1, max: 100 },
    maxFileChars: { min: 1, max: 100_000 },
    maxTotalChars: { min: 1, max: 1_000_000 },
    reloadIntervalMs: { min: 1_000, max: 600_000 }
});

function loadKnowledgeConfig(env = process.env, applicationRoot = process.cwd()) {
    const aiEnabled = parseBoolean(env.AI_AUTO_REPLY_ENABLED, false, 'AI_AUTO_REPLY_ENABLED');
    const requestedEnabled = parseBoolean(env.AI_KNOWLEDGE_ENABLED, false, 'AI_KNOWLEDGE_ENABLED');
    const requestedHotReload = parseBoolean(env.AI_KNOWLEDGE_HOT_RELOAD, false, 'AI_KNOWLEDGE_HOT_RELOAD');
    const config = {
        enabled: aiEnabled && requestedEnabled,
        requestedEnabled,
        aiEnabled,
        hotReloadEnabled: aiEnabled && requestedEnabled && requestedHotReload,
        requestedHotReload,
        directory: resolveDirectory(env.AI_KNOWLEDGE_DIRECTORY || DEFAULTS.directory, applicationRoot),
        maxFiles: parsePositiveInteger(env.AI_KNOWLEDGE_MAX_FILES, DEFAULTS.maxFiles, 'AI_KNOWLEDGE_MAX_FILES', LIMITS.maxFiles),
        maxFileChars: parsePositiveInteger(env.AI_KNOWLEDGE_MAX_FILE_CHARS, DEFAULTS.maxFileChars, 'AI_KNOWLEDGE_MAX_FILE_CHARS', LIMITS.maxFileChars),
        maxTotalChars: parsePositiveInteger(env.AI_KNOWLEDGE_MAX_TOTAL_CHARS, DEFAULTS.maxTotalChars, 'AI_KNOWLEDGE_MAX_TOTAL_CHARS', LIMITS.maxTotalChars),
        reloadIntervalMs: parsePositiveInteger(env.AI_KNOWLEDGE_RELOAD_INTERVAL_MS, DEFAULTS.reloadIntervalMs, 'AI_KNOWLEDGE_RELOAD_INTERVAL_MS', LIMITS.reloadIntervalMs)
    };

    if (config.maxTotalChars < config.maxFileChars) {
        throw configurationError('AI_KNOWLEDGE_MAX_TOTAL_CHARS must be greater than or equal to AI_KNOWLEDGE_MAX_FILE_CHARS.');
    }

    return Object.freeze(config);
}

function resolveDirectory(value, applicationRoot) {
    if (typeof value !== 'string' || value.trim() === '') {
        throw configurationError('AI_KNOWLEDGE_DIRECTORY is invalid.');
    }
    return path.resolve(applicationRoot, value);
}

function parseBoolean(value, defaultValue, name) {
    if (value === undefined || value === '') return defaultValue;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
    throw configurationError(name + ' must be true or false.');
}

function parsePositiveInteger(value, defaultValue, name, limits) {
    if (value === undefined || value === '') return defaultValue;
    if (!/^\d+$/.test(String(value).trim())) throw configurationError(name + ' is invalid.');
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < limits.min || parsed > limits.max) {
        throw configurationError(name + ' is invalid.');
    }
    return parsed;
}

function configurationError(message) {
    const error = new Error(message);
    error.code = 'KNOWLEDGE_CONFIGURATION_ERROR';
    return error;
}

module.exports = {
    DEFAULTS,
    LIMITS,
    loadKnowledgeConfig,
    resolveDirectory
};
