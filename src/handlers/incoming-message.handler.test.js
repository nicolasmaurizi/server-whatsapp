const {
    extractEligibleIncomingMessage,
    registerIncomingMessageHandler
} = require('./incoming-message.handler');

const incoming = (overrides = {}) => ({
    id: { _serialized: 'false_123@c.us_ABC', remote: '123@c.us', fromMe: false },
    from: '123@c.us',
    fromMe: false,
    type: 'chat',
    body: 'Hello',
    isStatus: false,
    broadcast: false,
    ...overrides
});

describe('incoming WhatsApp message handler', () => {
    test.each([
        ['from me', { fromMe: true }],
        ['group', { from: '123@g.us' }],
        ['status', { isStatus: true }],
        ['broadcast', { broadcast: true }],
        ['media', { type: 'image' }],
        ['empty', { body: '   ' }],
        ['invalid id', { id: {} }],
        ['unknown chat', { from: '123@newsletter' }]
    ])('ignores %s messages', (_name, overrides) => {
        expect(extractEligibleIncomingMessage(incoming(overrides)).eligible).toBe(false);
    });

    test.each(['123@c.us', '123@lid', '123@s.whatsapp.net'])('accepts private chat identifier %s', chatId => {
        const result = extractEligibleIncomingMessage(incoming({ from: chatId, id: { _serialized: `id-${chatId}`, remote: chatId } }));
        expect(result).toEqual({
            eligible: true,
            message: { messageId: `id-${chatId}`, chatId, text: 'Hello' }
        });
    });

    test('registers one message listener per client and supports cleanup', () => {
        const client = { on: jest.fn(), removeListener: jest.fn() };
        const autoReplyService = { process: jest.fn() };
        const first = registerIncomingMessageHandler(client, { autoReplyService, logger: { info: jest.fn(), error: jest.fn() } });
        const second = registerIncomingMessageHandler(client, { autoReplyService, logger: { info: jest.fn(), error: jest.fn() } });

        expect(second).toBe(first);
        expect(client.on).toHaveBeenCalledTimes(1);
        expect(client.on).toHaveBeenCalledWith('message', first.handler);
        first.unregister();
        expect(client.removeListener).toHaveBeenCalledWith('message', first.handler);
    });
});
