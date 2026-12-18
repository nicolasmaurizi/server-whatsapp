const http = require('node:http');
const { Client, StreamableHTTPClientTransport } = require('@modelcontextprotocol/client');
const { loadConfig } = require('../src/config');
const { createDemoServer } = require('../src/server');

let app;
let baseUrl;
beforeEach(async () => { app = createDemoServer({ host: '127.0.0.1', port: 0, path: '/mcp', authEnabled: true, token: 'demo-token', maxRequestBytes: 64 * 1024 }); await app.start(); baseUrl = `http://127.0.0.1:${app.server.address().port}/mcp`; });
afterEach(async () => { await app.close(); });

test('validates configuration and requires credentials', () => {
    expect(() => loadConfig({ MCP_DEMO_AUTH_ENABLED: 'true', MCP_DEMO_TOKEN: '' })).toThrow();
    expect(loadConfig({ MCP_DEMO_AUTH_ENABLED: 'false' })).toMatchObject({ host: '127.0.0.1', port: 3100, authEnabled: false });
});

test('supports authenticated initialization, discovery, all tools, zero stock, and not-found results', async () => {
    const client = new Client({ name: 'demo-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(baseUrl), { requestInit: { headers: { Authorization: 'Bearer demo-token' } } });
    try {
        await client.connect(transport);
        const listing = await client.listTools();
        expect(listing.tools.map(tool => tool.name)).toEqual(['search_products', 'get_product', 'get_price', 'check_stock', 'get_order_status']);
        expect((await client.callTool({ name: 'search_products', arguments: { query: 'NV-', limit: 2 } })).structuredContent.matches).toHaveLength(2);
        expect((await client.callTool({ name: 'get_product', arguments: { product_code: 'NV-482' } })).structuredContent.found).toBe(true);
        expect((await client.callTool({ name: 'get_price', arguments: { product_code: 'NV-482' } })).structuredContent.price).toBe(52300);
        expect((await client.callTool({ name: 'check_stock', arguments: { product_code: 'NV-640' } })).structuredContent.availability).toBe('OUT_OF_STOCK');
        expect((await client.callTool({ name: 'get_order_status', arguments: { order_id: 'DEMO-1002' } })).structuredContent.status).toBe('SHIPPED');
        expect((await client.callTool({ name: 'get_product', arguments: { product_code: 'NV-999' } })).isError).toBe(true);
        expect((await client.callTool({ name: 'get_order_status', arguments: { order_id: 'DEMO-9999' } })).isError).toBe(true);
    } finally { await client.close(); await transport.close(); }
});

test('rejects missing and incorrect bearer credentials', async () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    await expect(fetch(baseUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body })).resolves.toMatchObject({ status: 401 });
    await expect(fetch(baseUrl, { method: 'POST', headers: { authorization: 'Bearer wrong', 'content-type': 'application/json' }, body })).resolves.toMatchObject({ status: 401 });
    await expect(fetch(baseUrl, { method: 'POST', headers: { authorization: 'Bearer demo-token', 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body })).resolves.toMatchObject({ status: 200 });
});

test('rejects hostile Host and Origin headers', async () => {
    const request = (headers) => new Promise(resolve => { const url = new URL(baseUrl); const req = http.request({ hostname: '127.0.0.1', port: url.port, path: url.pathname, method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer demo-token', ...headers } }, response => { response.resume(); response.on('end', () => resolve(response.statusCode)); }); req.end('{}'); });
    expect(await request({ Host: 'evil.example' })).toBe(403);
    expect(await request({ Origin: 'http://evil.example' })).toBe(403);
});

test('returns a bounded client error for a malformed request URL', async () => {
    const response = await new Promise(resolve => { const req = http.request({ hostname: '127.0.0.1', port: new URL(baseUrl).port, path: '%', method: 'POST', headers: { Host: '127.0.0.1', authorization: 'Bearer demo-token' } }, resolve); req.end(); });
    response.resume();
    expect(response.statusCode).toBe(400);
});

test('enforces the bounded request body through the official Node adapter', async () => {
    const response = await fetch(baseUrl, { method: 'POST', headers: { authorization: 'Bearer demo-token', 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: 'x'.repeat(70 * 1024) });
    expect(response.status).toBe(413);
});

test('rejects invalid tool arguments and shuts down cleanly', async () => {
    const client = new Client({ name: 'demo-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(baseUrl), { requestInit: { headers: { Authorization: 'Bearer demo-token' } } });
    await client.connect(transport);
    await expect(client.callTool({ name: 'check_stock', arguments: { product_code: 'bad' } })).resolves.toMatchObject({ isError: true });
    await client.close(); await transport.close(); await app.close();
    expect(app.server.listening).toBe(false);
});
