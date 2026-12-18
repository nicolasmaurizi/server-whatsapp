const http = require('node:http');
const { MCPClient } = require('./mcp.client');

test('initializes, discovers, calls, and shuts down through the official SDK over local Streamable HTTP', async () => {
    const requests = [];
    const server = http.createServer(async (request, response) => {
        if (request.method === 'DELETE') { response.writeHead(200); response.end(); return; }
        if (request.method !== 'POST') { response.writeHead(405); response.end(); return; }
        let body = ''; for await (const chunk of request) body += chunk;
        const message = JSON.parse(body); requests.push(message.method);
        if (message.id === undefined) { response.writeHead(202); response.end(); return; }
        let result;
        if (message.method === 'initialize') result = { protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'local-fixture', version: '1.0.0' } };
        else if (message.method === 'tools/list') result = { tools: [{ name: 'check_stock', description: 'fixture', inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] } }] };
        else if (message.method === 'tools/call') result = { content: [{ type: 'text', text: 'stock=12' }] };
        else { response.writeHead(404); response.end(); return; }
        response.writeHead(200, { 'content-type': 'application/json' }); response.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const client = new MCPClient({ id: 'fixture', url: `http://127.0.0.1:${port}/mcp`, transport: 'streamable-http', auth: { type: 'none' }, allowedTools: ['check_stock'] }, { timeoutMs: 2000 });
    try {
        await client.connect();
        const listing = await client.listTools({});
        const result = await client.callTool({ name: 'check_stock', arguments: { code: 'NV-482' } });
        expect(listing.tools[0].name).toBe('check_stock');
        expect(result.content[0].text).toBe('stock=12');
        expect(requests).toEqual(expect.arrayContaining(['initialize', 'notifications/initialized', 'tools/list', 'tools/call']));
    } finally { await client.disconnect(); await new Promise(resolve => server.close(resolve)); }
});
