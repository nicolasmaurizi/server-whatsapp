const http = require('node:http');
const crypto = require('node:crypto');
const { McpServer, createMcpHandler } = require('@modelcontextprotocol/server');
const { toNodeHandler, localhostHostValidation, localhostOriginValidation } = require('@modelcontextprotocol/node');
const { registerTools } = require('./tools/tools');

function createDemoServer(config) {
    const handler = createMcpHandler(() => { const mcp = new McpServer({ name: 'noventia-demo', version: '1.0.0' }); registerTools(mcp); return mcp; }, { responseMode: 'json' });
    const nodeHandler = toNodeHandler(handler, { maxRequestBodySize: config.maxRequestBytes });
    const validateHost = localhostHostValidation();
    const validateOrigin = localhostOriginValidation();
    const server = http.createServer((request, response) => {
        let requestPath;
        try { requestPath = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname; } catch { response.writeHead(400); response.end(); return; }
        if (requestPath !== config.path) { response.writeHead(404); response.end(); return; }
        if (!validateHost(request, response) || !validateOrigin(request, response)) return;
        if (!authenticate(request, response, config)) return;
        request.auth = config.authEnabled ? { clientId: 'local-demo-client', scopes: ['mcp'] } : undefined;
        void nodeHandler(request, response).catch(() => { if (!response.headersSent) { response.writeHead(500); response.end(); } });
    });
    let closed = false;
    return {
        server,
        handler,
        start() { return new Promise((resolve, reject) => { const onError = error => { server.off('listening', onListening); reject(error); }; const onListening = () => { server.off('error', onError); resolve(server); }; server.once('error', onError); server.once('listening', onListening); server.listen(config.port, config.host); }); },
        async close() { if (closed) return; closed = true; await handler.close(); if (server.listening) await new Promise(resolve => server.close(() => resolve())); }
    };
}

function authenticate(request, response, config) {
    if (!config.authEnabled) return true;
    const value = request.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/.exec(value);
    if (!match || !constantTimeEqual(match[1], config.token)) { response.writeHead(401, { 'WWW-Authenticate': 'Bearer' }); response.end(); return false; }
    return true;
}
function constantTimeEqual(left, right) { const a = Buffer.from(String(left)); const b = Buffer.from(String(right)); return a.length === b.length && crypto.timingSafeEqual(a, b); }
module.exports = { createDemoServer, constantTimeEqual };
