const { MCPClient } = require('./mcp.client');
test('initializes through the SDK and captures safe metadata without tool discovery', async () => {
    const calls = [];
    class FakeClient { async connect(transport) { calls.push(['connect', transport]); } getServerVersion() { return { name: 'fixture', version: '1' }; } getServerCapabilities() { return { tools: {}, resources: {} }; } async close() { calls.push(['client-close']); } }
    class FakeTransport { constructor(url, options) { this.url = url; this.options = options; } async close() { calls.push(['transport-close']); } }
    const client = new MCPClient({ id: 'fixture', url: 'http://127.0.0.1:3210/mcp', transport: 'streamable-http', auth: { type: 'none' }, allowedTools: [] }, { ClientClass: FakeClient, TransportClass: FakeTransport, timeoutMs: 100 });
    const metadata = await client.connect();
    expect(metadata.capabilities).toEqual({ resources: true, tools: true });
    expect(calls[0][0]).toBe('connect');
    expect(client.isConnected()).toBe(true);
    await client.disconnect();
    expect(client.isConnected()).toBe(false);
});
test('times out and closes a late SDK connection', async () => {
    let closed = false;
    class FakeClient { connect() { return new Promise(() => {}); } async close() {} }
    class FakeTransport { async close() { closed = true; } }
    const client = new MCPClient({ id: 'slow', url: 'http://127.0.0.1:3210/mcp', transport: 'streamable-http', auth: { type: 'none' }, allowedTools: [] }, { ClientClass: FakeClient, TransportClass: FakeTransport, timeoutMs: 10 });
    await expect(client.connect()).rejects.toThrow('timed out');
    expect(closed).toBe(true);
});
