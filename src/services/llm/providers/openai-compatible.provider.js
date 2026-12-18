const { createError, CODES } = require('../llm.errors');
const { validateGenerationRequest } = require('../llm.provider');
const { normalizeToolCalls } = require('../llm.tool-response');

class OpenAICompatibleProvider {
    constructor(config, options = {}) {
        this.config = config;
        this.fetch = options.fetchImpl || globalThis.fetch;
        if (typeof this.fetch !== 'function') {
            throw createError(CODES.CONFIGURATION, 'Native fetch is unavailable.');
        }
    }

    async generateResponse(request) {
        const validated = validateGenerationRequest(request);
        const controller = new AbortController();
        const timeoutMs = validated.timeoutMs || this.config.timeoutMs;
        let timedOut = false;
        let callerCancelled = Boolean(validated.signal?.aborted);
        let timeoutId;
        let removeAbortListener = () => {};

        if (callerCancelled) throw createError(CODES.CANCELLED, 'LLM request was cancelled.');

        if (validated.signal) {
            const onAbort = () => {
                callerCancelled = true;
                controller.abort(validated.signal.reason);
            };
            validated.signal.addEventListener('abort', onAbort, { once: true });
            removeAbortListener = () => validated.signal.removeEventListener('abort', onAbort);
        }

        timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, timeoutMs);

        const startedAt = Date.now();
        try {
            const response = await this.fetch(`${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    ...(this.config.apiKey ? { authorization: `Bearer ${this.config.apiKey}` } : {})
                },
                body: JSON.stringify({
                    model: this.config.model,
                    messages: [
                        ...(validated.systemPrompt || this.config.systemPrompt ? [{
                            role: 'system',
                            content: validated.systemPrompt || this.config.systemPrompt
                        }] : []),
                        ...validated.messages
                    ],
                    max_tokens: validated.maxOutputTokens || this.config.maxOutputTokens,
                    temperature: validated.temperature ?? this.config.temperature,
                    ...(validated.tools.length > 0 ? {
                        tools: validated.tools.map(tool => ({ type: 'function', function: tool.function })),
                        tool_choice: 'auto'
                    } : {})
                }),
                signal: controller.signal,
                redirect: 'manual'
            });

            if (response.status >= 300 && response.status < 400) {
                throw createError(CODES.PROVIDER, 'LLM provider returned an unexpected redirect.');
            }
            if (response.status === 401 || response.status === 403) {
                throw createError(CODES.AUTHENTICATION, 'LLM provider authentication failed.');
            }
            if (response.status === 429) {
                throw createError(CODES.RATE_LIMIT, 'LLM provider rate limit exceeded.');
            }
            if (!response.ok) {
                throw createError(CODES.PROVIDER, 'LLM provider returned an error.');
            }

            let payload;
            try {
                payload = await response.json();
            } catch (error) {
                throw createError(CODES.INVALID_RESPONSE, 'LLM provider returned invalid JSON.', { cause: error });
            }

            const choice = payload?.choices?.[0];
            const message = choice?.message;
            if (!choice || !message || typeof message !== 'object') throw createError(CODES.INVALID_RESPONSE, 'LLM provider returned a malformed response.');
            const hasToolCalls = Array.isArray(message.tool_calls);
            const text = message.content;
            if (hasToolCalls) {
                if (typeof text === 'string' && text.trim().length > 0) throw createError(CODES.INVALID_RESPONSE, 'LLM provider returned mixed text and tool calls.');
                if (choice.finish_reason !== undefined && choice.finish_reason !== null && choice.finish_reason !== 'tool_calls') throw createError(CODES.INVALID_RESPONSE, 'LLM provider returned an inconsistent tool-call finish reason.');
            } else if (typeof text !== 'string' || text.trim().length === 0) {
                throw createError(CODES.INVALID_RESPONSE, 'LLM provider returned no generated text.');
            }

            const usage = payload.usage || {};
            if (hasToolCalls) return {
                ...normalizeToolCalls(message.tool_calls, validated.tools, validated.maxToolCalls || this.config.maxToolCalls || 3),
                provider: this.config.provider,
                model: typeof payload.model === 'string' && payload.model ? payload.model : this.config.model,
                usage: {
                    inputTokens: numberOrNull(usage.prompt_tokens),
                    outputTokens: numberOrNull(usage.completion_tokens),
                    totalTokens: numberOrNull(usage.total_tokens)
                },
                latencyMs: Date.now() - startedAt,
                finishReason: typeof choice.finish_reason === 'string' ? choice.finish_reason : null
            };
            return {
                text,
                provider: this.config.provider,
                model: typeof payload.model === 'string' && payload.model ? payload.model : this.config.model,
                usage: {
                    inputTokens: numberOrNull(usage.prompt_tokens),
                    outputTokens: numberOrNull(usage.completion_tokens),
                    totalTokens: numberOrNull(usage.total_tokens)
                },
                latencyMs: Date.now() - startedAt,
                finishReason: typeof choice.finish_reason === 'string' ? choice.finish_reason : null
            };
        } catch (error) {
            if (error?.code) throw error;
            if (timedOut) throw createError(CODES.TIMEOUT, 'LLM request timed out.', { cause: error });
            if (callerCancelled || error?.name === 'AbortError') {
                throw createError(CODES.CANCELLED, 'LLM request was cancelled.', { cause: error });
            }
            throw createError(CODES.NETWORK, 'LLM provider request failed.', { cause: error });
        } finally {
            clearTimeout(timeoutId);
            removeAbortListener();
        }
    }
}

function numberOrNull(value) {
    return Number.isFinite(value) ? value : null;
}

module.exports = { OpenAICompatibleProvider };
