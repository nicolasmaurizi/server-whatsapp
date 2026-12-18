const app = require('./server');

const PORT = 3000;
const server = app.listen(PORT, () => console.log('🚀 Servidor en http://localhost:' + PORT + '/qr'));

let shuttingDown = false;
async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    await app.stopAI?.();
    await app.stopKnowledgeHotReload?.();
    await app.stopMCP?.();
    server.close();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
