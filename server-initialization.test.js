const request = require('supertest');

describe('WhatsApp initialization failure handling', () => {
    const originalEnv = { ...process.env };
    let client;
    let app;
    let errorSpy;

    beforeEach(() => {
        jest.resetModules();
        process.env = { ...originalEnv, AI_AUTO_REPLY_ENABLED: 'false' };

        client = {
            on: jest.fn(),
            initialize: jest.fn().mockRejectedValue(new Error('TimeoutError secret-ish')),
            destroy: jest.fn().mockResolvedValue(true),
            sendMessage: jest.fn()
        };

        jest.doMock('whatsapp-web.js', () => ({
            Client: jest.fn().mockImplementation(() => client),
            LocalAuth: jest.fn()
        }));

        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        app = require('./server');
    });

    afterEach(() => {
        errorSpy.mockRestore();
        jest.dontMock('whatsapp-web.js');
        jest.resetModules();
        process.env = { ...originalEnv };
    });

    test('contains initialization rejection and exposes a sanitized failure status', async () => {
        await new Promise(resolve => setImmediate(resolve));

        expect(client.destroy).toHaveBeenCalledTimes(1);
        expect(app.getWhatsAppInitializationStatus()).toBe('failed');
        expect(errorSpy).toHaveBeenCalledWith(
            'WhatsApp client initialization failed',
            { name: 'Error' }
        );
        expect(errorSpy.mock.calls.flat()).not.toContain('TimeoutError secret-ish');

        const response = await request(app).get('/qr');
        expect(response.statusCode).toBe(200);
        expect(response.text).toContain('WhatsApp client initialization failed');
    });
});
