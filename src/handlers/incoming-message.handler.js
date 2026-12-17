const PRIVATE_CHAT_SUFFIXES = new Set(['@c.us', '@lid', '@s.whatsapp.net']);

function extractEligibleIncomingMessage(message) {
    if (!message || typeof message !== 'object') return { eligible: false, reason: 'invalid_message' };
    if (message.fromMe === true || message.id?.fromMe === true) return { eligible: false, reason: 'from_me' };
    if (message.isStatus === true || message.broadcast === true) return { eligible: false, reason: 'status_or_broadcast' };
    if (message.type !== 'chat') return { eligible: false, reason: 'unsupported_type' };

    const messageId = message.id?._serialized;
    const chatId = message.from || message.id?.remote;
    const text = message.body;
    if (typeof messageId !== 'string' || messageId.length === 0) return { eligible: false, reason: 'invalid_message_id' };
    if (!isPrivateChatId(chatId)) return { eligible: false, reason: 'unsupported_chat' };
    if (typeof text !== 'string' || text.trim().length === 0) return { eligible: false, reason: 'empty_text' };

    return {
        eligible: true,
        message: { messageId, chatId, text }
    };
}

function isPrivateChatId(chatId) {
    if (typeof chatId !== 'string' || chatId.length === 0) return false;
    if (chatId === 'status@broadcast' || chatId.endsWith('@g.us') || chatId.endsWith('@broadcast') || chatId.endsWith('@newsletter')) {
        return false;
    }
    return [...PRIVATE_CHAT_SUFFIXES].some(suffix => chatId.endsWith(suffix));
}

function createIncomingMessageHandler({ autoReplyService, logger = console }) {
    if (!autoReplyService || typeof autoReplyService.process !== 'function') {
        throw new TypeError('Incoming message handler requires AutoReplyService.');
    }

    return function handleIncomingMessage(message) {
        let extracted;
        try {
            extracted = extractEligibleIncomingMessage(message);
        } catch (error) {
            logger.error?.('ai_auto_reply_message_handler_failed', { code: error?.code || 'UNKNOWN' });
            return Promise.resolve({ status: 'failed', code: 'HANDLER_ERROR' });
        }
        if (!extracted.eligible) {
            logger.info?.('ai_auto_reply_message_ignored', { reason: extracted.reason });
            return Promise.resolve({ status: 'ignored', reason: extracted.reason });
        }
        return Promise.resolve(autoReplyService.process(extracted.message)).catch(error => {
            logger.error?.('ai_auto_reply_message_handler_failed', { code: error?.code || 'UNKNOWN' });
            return { status: 'failed', code: error?.code || 'UNKNOWN' };
        });
    };
}

const registrations = new WeakMap();

function registerIncomingMessageHandler(client, options) {
    if (!client || typeof client.on !== 'function') throw new TypeError('A WhatsApp client is required.');
    const existing = registrations.get(client);
    if (existing) return existing;

    const handler = createIncomingMessageHandler(options);
    client.on('message', handler);
    const registration = {
        handler,
        unregister() {
            if (typeof client.removeListener === 'function') client.removeListener('message', handler);
            registrations.delete(client);
        }
    };
    registrations.set(client, registration);
    return registration;
}

module.exports = {
    PRIVATE_CHAT_SUFFIXES,
    extractEligibleIncomingMessage,
    createIncomingMessageHandler,
    registerIncomingMessageHandler
};
