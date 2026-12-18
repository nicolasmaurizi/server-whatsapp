const { loadConfig } = require('./config');
const { createDemoServer } = require('./server');

async function main() {
    const config = loadConfig();
    const app = createDemoServer(config);
    await app.start();
    console.log(`Noventia demo MCP server listening on http://${config.host}:${config.port}${config.path}`);
    let stopping = false;
    const shutdown = async () => { if (stopping) return; stopping = true; await app.close(); };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
}
if (require.main === module) main().catch(error => { console.error('Demo MCP server failed to start', { code: error?.code || 'MCP_DEMO_STARTUP_ERROR' }); process.exitCode = 1; });
module.exports = { main };
