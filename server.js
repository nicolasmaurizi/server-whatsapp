const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const QRCode = require('qrcode');
const { loadAIConfig } = require('./src/config/ai.config');
const { createLLMService } = require('./src/services/llm/llm.service');
const { AutoReplyService } = require('./src/services/auto-reply/auto-reply.service');
const { registerIncomingMessageHandler } = require('./src/handlers/incoming-message.handler');
const { loadKnowledgeConfig } = require('./src/config/knowledge.config');
const { KnowledgeService } = require('./src/services/knowledge/knowledge.service');
const { loadMCPConfig } = require('./src/config/mcp.config');
const { MCPManager } = require('./src/services/mcp/mcp.manager');
const { MCPExecutionPolicy } = require('./src/services/mcp/mcp.execution.policy');
const { MCPToolExecutor } = require('./src/services/mcp/mcp.tool.executor');
const { LLMToolOrchestrator } = require('./src/services/llm/llm.tool.orchestrator');

const app = express();
app.use(express.json());

const aiConfig = loadAIConfig();
const knowledgeConfig = loadKnowledgeConfig(process.env, __dirname);
const knowledgeService = new KnowledgeService({ config: knowledgeConfig });
const mcpConfig = loadMCPConfig(process.env, __dirname);
const mcpManager = new MCPManager({ config: mcpConfig });

let qrCodeImage = null;
let initializationStatus = 'initializing';
let activeAutoReplyService = null;

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] }
});

client.on('qr', async qr => {
    try {
        qrCodeImage = await QRCode.toDataURL(qr); // Genera imagen base64
        console.log('QR generado y listo para mostrar en navegador');
    } catch (err) {
        console.error('Error generando QR:', err);
    }
});

client.on('ready', () => {
    console.log('✅ Cliente de WhatsApp listo');
    initializationStatus = 'ready';
    qrCodeImage = null; // Limpia el QR una vez conectado
});

client.on('disconnected', () => {
    initializationStatus = 'disconnected';
});

async function initializeWhatsAppClient() {
    try {
        const knowledgeInitialization = knowledgeService.initialize();
        if (knowledgeInitialization) {
            await knowledgeInitialization;
            const metadata = knowledgeService.getMetadata();
            console.log('Local knowledge base enabled');
            console.log(`Knowledge documents loaded: ${metadata.documentCount}`);
            console.log(`Knowledge characters loaded: ${metadata.totalCharacters}`);
        } else {
            console.log('Local knowledge base disabled');
        }

        const mcpInitialization = mcpManager.initialize();
        if (mcpInitialization?.then) await mcpInitialization;

        if (aiConfig.enabled) {
            const llmService = createLLMService(aiConfig);
            const executionPolicy = new MCPExecutionPolicy({ manager: mcpManager, authorizedChatIds: aiConfig.autoReplyAllowedChatIds, maxToolCalls: mcpConfig.maxToolCalls });
            const toolExecutor = new MCPToolExecutor({ config: mcpConfig, logger: console });
            const toolOrchestrator = new LLMToolOrchestrator({ llmService, executionPolicy, executor: toolExecutor, config: mcpConfig, logger: console });
            const autoReplyService = new AutoReplyService({
                llmService,
                config: aiConfig,
                sendMessage: (chatId, text) => client.sendMessage(chatId, text),
                logger: console,
                knowledgeService,
                toolRegistry: mcpManager,
                mcpEnabled: mcpConfig.enabled,
                executionEnabled: mcpConfig.executionEnabled,
                authorizedExecutionChatIds: aiConfig.autoReplyAllowedChatIds,
                maxToolCalls: mcpConfig.maxToolCalls,
                toolOrchestrator
            });
            activeAutoReplyService = autoReplyService;
            registerIncomingMessageHandler(client, { autoReplyService, logger: console });
            console.log('AI automatic replies enabled');
        }

        await client.initialize();
    } catch (error) {
        initializationStatus = 'failed';
        console.error('WhatsApp client initialization failed', { name: error?.name || 'Error' });
        if (typeof client.destroy === 'function') {
            try {
                await client.destroy();
            } catch (cleanupError) {
                console.error('WhatsApp client cleanup failed', { name: cleanupError?.name || 'Error' });
            }
        }
    }
}

initializeWhatsAppClient();

// Endpoint para enviar un mensaje
app.post('/send', async (req, res) => {
    const { number, message } = req.body;

    if (!number || !message) {
        return res.status(400).json({ error: 'Faltan parámetros: number, message' });
    }

    try {
        // WhatsApp requiere el formato internacional sin "+" y con @c.us
        const chatId = number.includes('@c.us') ? number : `${number}@c.us`;
        await client.sendMessage(chatId, message);
        res.json({ status: 'Mensaje enviado' });
    } catch (err) {
        console.error('❌ Error enviando mensaje:', err);
        res.status(500).json({ error: 'No se pudo enviar el mensaje' });
    }
});

// Endpoint para mostrar QR en navegador
app.get('/qr', (req, res) => {
    if (initializationStatus === 'failed') {
        return res.send('<h2>WhatsApp client initialization failed</h2>');
    }
    if (!qrCodeImage) {
        return res.send('<h2>No hay QR disponible (cliente ya conectado o en proceso)</h2>');
    }
    res.send(`
        <html>
        <body style="text-align:center;">
            <h1>Escanea el QR con tu WhatsApp</h1>
            <img src="${qrCodeImage}" />
        </body>
        </html>
    `);
});

app.getWhatsAppInitializationStatus = () => initializationStatus;
app.getKnowledgeMetadata = () => knowledgeService.getMetadata();
app.stopKnowledgeHotReload = () => knowledgeService.shutdown();
app.stopAI = () => activeAutoReplyService?.shutdown?.();
app.getMCPMetadata = () => mcpManager.getMetadata();
app.getMCPRegisteredTools = () => mcpManager.getRegisteredTools();
app.getMCPToolDefinition = toolId => mcpManager.getToolDefinition(toolId);
app.getMCPDiscoveryMetadata = () => mcpManager.getDiscoveryMetadata();
app.stopMCP = () => mcpManager.shutdown();

module.exports = app; 

