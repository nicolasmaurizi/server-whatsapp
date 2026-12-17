describe('server AI listener integration', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
        process.env = { ...originalEnv };
        jest.resetModules();
        jest.dontMock('whatsapp-web.js');
    });

    test('registers one incoming listener only when AI is enabled', () => {
        const client = {
            on: jest.fn(),
            initialize: jest.fn(),
            sendMessage: jest.fn().mockResolvedValue(true)
        };
        const Client = jest.fn().mockImplementation(() => client);
        jest.doMock('whatsapp-web.js', () => ({ Client, LocalAuth: jest.fn() }));
        process.env.AI_AUTO_REPLY_ENABLED = 'true';
        process.env.LLM_PROVIDER = 'openai-compatible';
        process.env.LLM_BASE_URL = 'http://localhost:11434/v1';
        process.env.LLM_MODEL = 'test-model';
        process.env.LLM_API_KEY = '';

        require('../../server');

        expect(client.on).toHaveBeenCalledWith('message', expect.any(Function));
        expect(client.on.mock.calls.filter(([event]) => event === 'message')).toHaveLength(1);
        expect(client.initialize).toHaveBeenCalledTimes(1);
    });
});
