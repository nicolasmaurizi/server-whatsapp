const { createError, CODES } = require('./llm.errors');
const { validateGenerationRequest } = require('./llm.provider');
const { OpenAICompatibleProvider } = require('./providers/openai-compatible.provider');

class LLMService {
    constructor(config, options = {}) {
        this.config = config;
        this.provider = null;
        if (config.enabled) {
            if (config.provider !== 'openai-compatible') {
                throw createError(CODES.CONFIGURATION, 'Unsupported LLM provider.');
            }
            this.provider = new OpenAICompatibleProvider(config, options);
        }
    }

    async generateResponse(request) {
        if (!this.config.enabled) {
            throw createError(CODES.DISABLED, 'AI automatic replies are disabled.');
        }
        const validated = validateGenerationRequest(request);
        return this.provider.generateResponse(validated);
    }
}

function createLLMService(config, options) {
    return new LLMService(config, options);
}

module.exports = { LLMService, createLLMService };
