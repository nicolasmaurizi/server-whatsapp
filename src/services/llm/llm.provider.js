const { createError, CODES } = require('./llm.errors');

const SUPPORTED_ROLES = new Set(['system', 'user', 'assistant']);
const MAX_MESSAGES = 100;
const MAX_MESSAGE_CONTENT_LENGTH = 20_000;
const MAX_TOTAL_CONTENT_LENGTH = 100_000;

function validateGenerationRequest(request) {
    if (!request || typeof request !== 'object' || Array.isArray(request)) {
        throw createError(CODES.INVALID_REQUEST, 'LLM request must be an object.');
    }

    const { messages } = request;
    if (!Array.isArray(messages) || messages.length === 0) {
        throw createError(CODES.INVALID_REQUEST, 'LLM request must contain at least one message.');
    }
    if (messages.length > MAX_MESSAGES) {
        throw createError(CODES.INVALID_REQUEST, 'LLM request contains too many messages.');
    }

    let totalLength = 0;
    const normalizedMessages = messages.map((message, index) => {
        if (!message || typeof message !== 'object' || Array.isArray(message)) {
            throw createError(CODES.INVALID_REQUEST, `Message ${index} is invalid.`);
        }
        const { role, content } = message;
        if (!SUPPORTED_ROLES.has(role)) {
            throw createError(CODES.INVALID_REQUEST, `Message ${index} has an unsupported role.`);
        }
        if (typeof content !== 'string' || content.trim().length === 0) {
            throw createError(CODES.INVALID_REQUEST, `Message ${index} must contain non-empty text.`);
        }
        if (content.length > MAX_MESSAGE_CONTENT_LENGTH) {
            throw createError(CODES.INVALID_REQUEST, `Message ${index} exceeds the maximum content size.`);
        }
        totalLength += content.length;
        return { role, content };
    });

    if (totalLength > MAX_TOTAL_CONTENT_LENGTH) {
        throw createError(CODES.INVALID_REQUEST, 'LLM request content exceeds the maximum size.');
    }

    if (request.systemPrompt !== undefined &&
        (typeof request.systemPrompt !== 'string' || request.systemPrompt.length > MAX_MESSAGE_CONTENT_LENGTH)) {
        throw createError(CODES.INVALID_REQUEST, 'System prompt is invalid or too large.');
    }

    validateOptionalInteger(request.maxOutputTokens, 'maxOutputTokens', 1, 8_192);
    validateOptionalNumber(request.temperature, 'temperature', 0, 2);
    validateOptionalInteger(request.timeoutMs, 'timeoutMs', 1, 120_000);

    if (request.signal !== undefined &&
        (typeof request.signal !== 'object' || typeof request.signal.addEventListener !== 'function')) {
        throw createError(CODES.INVALID_REQUEST, 'Cancellation signal is invalid.');
    }

    return {
        systemPrompt: request.systemPrompt,
        messages: normalizedMessages,
        maxOutputTokens: request.maxOutputTokens,
        temperature: request.temperature,
        timeoutMs: request.timeoutMs,
        signal: request.signal
    };
}

function validateOptionalInteger(value, name, min, max) {
    if (value === undefined) return;
    if (!Number.isInteger(value) || value < min || value > max) {
        throw createError(CODES.INVALID_REQUEST, `${name} is invalid.`);
    }
}

function validateOptionalNumber(value, name, min, max) {
    if (value === undefined) return;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
        throw createError(CODES.INVALID_REQUEST, `${name} is invalid.`);
    }
}

module.exports = {
    validateGenerationRequest,
    MAX_MESSAGES,
    MAX_MESSAGE_CONTENT_LENGTH,
    MAX_TOTAL_CONTENT_LENGTH
};
