const { MessageDeduplication } = require('./message-deduplication');
const { ContextBuilder } = require('../context/context.builder');
const { createProviderToolCatalog } = require('../mcp/mcp.tool.adapter');

class AutoReplyService {
    constructor({ llmService, config, sendMessage, logger = console, deduplication, clock = () => Date.now(), knowledgeService, contextBuilder, toolRegistry, mcpEnabled = false, executionEnabled = false, authorizedExecutionChatIds = [], maxToolCalls = 3, toolOrchestrator }) {
        if (!llmService || typeof llmService.generateResponse !== 'function') {
            throw new TypeError('AutoReplyService requires an LLM service.');
        }
        if (typeof sendMessage !== 'function') throw new TypeError('AutoReplyService requires a message sender.');

        this.llmService = llmService;
        this.config = config;
        this.sendMessage = sendMessage;
        this.logger = logger;
        this.clock = clock;
        this.knowledgeService = knowledgeService || null;
        this.contextBuilder = contextBuilder || new ContextBuilder({ maxTotalChars: config.contextMaxTotalChars });
        this.toolRegistry = toolRegistry || null;
        this.mcpEnabled = Boolean(mcpEnabled);
        this.executionEnabled = Boolean(executionEnabled);
        this.authorizedExecutionChatIds = new Set(authorizedExecutionChatIds);
        this.maxToolCalls = maxToolCalls;
        this.toolOrchestrator = toolOrchestrator || null;
        this.deduplication = deduplication || new MessageDeduplication({
            ttlMs: config.autoReplyDedupTtlMs,
            maxEntries: config.autoReplyDedupMaxEntries,
            clock
        });
        this.allowedChatIds = new Set(config.autoReplyAllowedChatIds || []);
        this.inFlightChats = new Set();
        this.cooldownByChat = new Map();
        this.activeCount = 0;
        this.stopping = false;
        this.shutdownController = new AbortController();
    }

    async process(message) {
        const validation = validateNormalizedMessage(message);
        if (!validation.valid) return this.ignore(validation.reason);
        if (this.stopping) return this.ignore('shutdown');
        if (this.allowedChatIds.size > 0 && !this.allowedChatIds.has(message.chatId)) {
            return this.ignore('not_allowlisted');
        }

        const now = this.clock();
        this.cleanupCooldowns(now);
        const lastAccepted = this.cooldownByChat.get(message.chatId);
        if (lastAccepted !== undefined && now - lastAccepted < this.config.autoReplyChatCooldownMs) {
            return this.ignore('chat_cooldown');
        }
        if (this.inFlightChats.has(message.chatId)) return this.ignore('chat_in_flight');
        if (this.activeCount >= this.config.autoReplyMaxConcurrent) return this.ignore('global_capacity');
        if (!this.deduplication.claim(message.messageId, now)) return this.ignore('duplicate_or_dedup_capacity');

        this.inFlightChats.add(message.chatId);
        this.cooldownByChat.set(message.chatId, now);
        this.activeCount += 1;
        this.logger.info?.('ai_auto_reply_processing_started');

        try {
            const context = this.contextBuilder.build({
                systemPrompt: this.config.systemPrompt,
                knowledge: this.getKnowledgeContext(),
                userMessage: message.text
            });
            const tools = this.getToolCatalog(message.chatId);
            let result;
            if (tools.length > 0 && this.executionEnabled && this.toolOrchestrator) result = await this.toolOrchestrator.run(context, tools, message.chatId, this.shutdownController.signal);
            else result = await this.llmService.generateResponse(tools.length > 0 ? { ...context, tools, maxToolCalls: this.maxToolCalls } : context);
            if (result?.type === 'tool_calls') {
                this.logger.info?.('ai_auto_reply_tool_calls_deferred', { count: result.calls?.length || 0 });
                return { status: 'deferred_tool_calls', calls: result.calls };
            }
            const text = result?.text;
            if (typeof text !== 'string' || text.trim().length === 0) {
                this.logger.warn?.('ai_auto_reply_invalid_response');
                return this.ignore('invalid_response');
            }
            if (text.length > this.config.autoReplyMaxResponseChars) {
                this.logger.warn?.('ai_auto_reply_response_too_large');
                return this.ignore('response_too_large');
            }

            await this.sendMessage(message.chatId, text);
            this.logger.info?.('ai_auto_reply_sent');
            return { status: 'sent' };
        } catch (error) {
            this.logger.error?.('ai_auto_reply_failed', { code: error?.code || 'UNKNOWN' });
            return { status: 'failed', code: error?.code || 'UNKNOWN' };
        } finally {
            this.activeCount -= 1;
            this.inFlightChats.delete(message.chatId);
        }
    }

    getKnowledgeContext() {
        if (!this.knowledgeService?.isEnabled?.()) {
            return { enabled: false, available: false, documents: [] };
        }
        return {
            enabled: true,
            available: Boolean(this.knowledgeService.isAvailable?.()),
            documents: this.knowledgeService.getDocuments?.()
        };
    }

    getToolCatalog(chatId) {
        if (!this.mcpEnabled || !this.toolRegistry?.getRegisteredTools) return [];
        if (this.executionEnabled && (!this.authorizedExecutionChatIds.size || !this.authorizedExecutionChatIds.has(chatId))) return [];
        const entries = this.executionEnabled && this.toolRegistry.getExecutionEligibleTools ? this.toolRegistry.getExecutionEligibleTools() : this.toolRegistry.getRegisteredTools();
        return createProviderToolCatalog(entries);
    }

    shutdown() {
        this.stopping = true;
        this.shutdownController.abort();
        this.toolOrchestrator?.shutdown?.();
    }

    cleanupCooldowns(now = this.clock()) {
        for (const [chatId, timestamp] of this.cooldownByChat) {
            if (now - timestamp >= this.config.autoReplyChatCooldownMs) this.cooldownByChat.delete(chatId);
        }
        while (this.cooldownByChat.size > this.config.autoReplyDedupMaxEntries) {
            this.cooldownByChat.delete(this.cooldownByChat.keys().next().value);
        }
    }

    ignore(reason) {
        this.logger.info?.('ai_auto_reply_ignored', { reason });
        return { status: 'ignored', reason };
    }
}

function validateNormalizedMessage(message) {
    if (!message || typeof message !== 'object') return { valid: false, reason: 'invalid_message' };
    if (typeof message.messageId !== 'string' || message.messageId.length === 0) return { valid: false, reason: 'invalid_message_id' };
    if (typeof message.chatId !== 'string' || message.chatId.length === 0) return { valid: false, reason: 'invalid_chat_id' };
    if (typeof message.text !== 'string' || message.text.trim().length === 0) return { valid: false, reason: 'empty_text' };
    return { valid: true };
}

module.exports = { AutoReplyService, validateNormalizedMessage };
