class LLMError extends Error {
    constructor(code, message, options = {}) {
        super(message);
        this.name = 'LLMError';
        this.code = code;
        this.cause = options.cause;
        Error.captureStackTrace?.(this, LLMError);
    }
}

const createError = (code, message, options) => new LLMError(code, message, options);

module.exports = {
    LLMError,
    createError,
    CODES: Object.freeze({
        CONFIGURATION: 'LLM_CONFIGURATION_ERROR',
        DISABLED: 'LLM_DISABLED',
        INVALID_REQUEST: 'LLM_INVALID_REQUEST',
        AUTHENTICATION: 'LLM_AUTHENTICATION_ERROR',
        RATE_LIMIT: 'LLM_RATE_LIMIT_ERROR',
        TIMEOUT: 'LLM_TIMEOUT_ERROR',
        CANCELLED: 'LLM_CANCELLED',
        NETWORK: 'LLM_NETWORK_ERROR',
        PROVIDER: 'LLM_PROVIDER_ERROR',
        INVALID_RESPONSE: 'LLM_INVALID_RESPONSE'
    })
};
