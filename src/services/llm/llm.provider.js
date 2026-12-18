const { createError, CODES } = require('./llm.errors');

const SUPPORTED_ROLES = new Set(['system', 'user', 'assistant', 'tool']);
const MAX_MESSAGES = 100;
const MAX_MESSAGE_CONTENT_LENGTH = 20_000;
const MAX_TOTAL_CONTENT_LENGTH = 100_000;
const MAX_TOOLS = 100;
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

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
        if (role === 'tool') {
            if (typeof message.tool_call_id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(message.tool_call_id) || typeof content !== 'string' || content.length === 0) throw createError(CODES.INVALID_REQUEST, `Message ${index} is an invalid tool result.`);
            if (content.length > MAX_MESSAGE_CONTENT_LENGTH) throw createError(CODES.INVALID_REQUEST, `Message ${index} exceeds the maximum content size.`);
            totalLength += content.length;
            return { role, content, tool_call_id: message.tool_call_id };
        }
        if (role === 'assistant' && content === null && Array.isArray(message.tool_calls)) {
            if (message.tool_calls.length === 0 || message.tool_calls.some(call => !call || call.type !== 'function' || typeof call.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(call.id) || typeof call.function?.name !== 'string' || typeof call.function?.arguments !== 'string')) throw createError(CODES.INVALID_REQUEST, `Message ${index} has invalid tool calls.`);
            return { role, content: null, tool_calls: message.tool_calls.map(call => ({ type: 'function', id: call.id, function: { name: call.function.name, arguments: call.function.arguments } })) };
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
    const tools = validateTools(request.tools);
    if (request.toolChoice !== undefined && request.toolChoice !== 'auto') {
        throw createError(CODES.INVALID_REQUEST, 'toolChoice is invalid.');
    }
    validateOptionalInteger(request.maxToolCalls, 'maxToolCalls', 1, 10);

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
        signal: request.signal,
        tools,
        toolChoice: tools.length > 0 ? 'auto' : undefined,
        maxToolCalls: request.maxToolCalls
    };
}

function validateTools(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > MAX_TOOLS) {
        throw createError(CODES.INVALID_REQUEST, 'tools is invalid.');
    }
    if (value.length === 0) return [];
    const names = new Set();
    return value.map(tool => {
        if (!tool || tool.type !== 'function' || !tool.function || typeof tool.function !== 'object' ||
            typeof tool.function.name !== 'string' || !TOOL_NAME_PATTERN.test(tool.function.name) ||
            names.has(tool.function.name) || !tool.function.parameters || typeof tool.function.parameters !== 'object' || Array.isArray(tool.function.parameters)) {
            throw createError(CODES.INVALID_REQUEST, 'Tool definition is invalid.');
        }
        names.add(tool.function.name);
        return {
            type: 'function',
            function: {
                name: tool.function.name,
                ...(tool.function.description === undefined ? {} : { description: tool.function.description }),
                parameters: cloneJson(tool.function.parameters)
            },
            registryId: typeof tool.registryId === 'string' ? tool.registryId : undefined,
            serverId: typeof tool.serverId === 'string' ? tool.serverId : undefined,
            toolName: typeof tool.toolName === 'string' ? tool.toolName : undefined
        };
    });
}

function cloneJson(value) { try { return JSON.parse(JSON.stringify(value)); } catch { throw createError(CODES.INVALID_REQUEST, 'Tool definition is invalid.'); } }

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
    ,MAX_TOOLS
};
