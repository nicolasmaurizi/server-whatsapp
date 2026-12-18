const { loadMCPServerDefinitions } = require('./mcp.config.loader');
const { MCPClient } = require('./mcp.client');
const { MCPToolRegistry } = require('./mcp.tool-registry');
const { discoverToolsFromClient } = require('./mcp.discovery');
class MCPManager {
    constructor({ config, env = process.env, clientFactory, logger = console } = {}) { this.config = config; this.env = env; this.clientFactory = clientFactory || (definition => new MCPClient(definition, { timeoutMs: config.connectionTimeoutMs, env })); this.logger = logger; this.clients = new Map(); this.definitions = new Map(); this.serverStates = new Map(); this.registry = new MCPToolRegistry(); this.status = config?.enabled ? 'pending' : 'disabled'; this.failures = []; this.closed = false; }
    initialize() { if (!this.config?.enabled) return this.getMetadata(); return this.initializeEnabled(); }
    async initializeEnabled() { const definitions = await loadMCPServerDefinitions(this.config.configFile, this.config.maxServers, this.env); const enabledDefinitions = definitions.filter(definition => definition.enabled); this.definitions = new Map(enabledDefinitions.map(definition => [definition.id, definition])); this.status = 'connecting'; await Promise.all(enabledDefinitions.map(async definition => { const client = this.clientFactory(definition); try { await client.connect(); this.clients.set(definition.id, client); this.serverStates.set(definition.id, { status: 'connected', pages: 0, discoveredToolCount: 0, authorizedToolCount: 0 }); } catch (error) { this.recordFailure(definition.id, error?.code || 'MCP_CONNECTION_FAILED'); } }));
        this.status = 'discovering';
        const entries = [];
        await Promise.all([...this.clients.entries()].map(async ([id, client]) => { const definition = enabledDefinitions.find(item => item.id === id); try { const result = await discoverToolsFromClient(client, definition, this.config, { isClosed: () => this.closed }); if (this.closed) return; entries.push(...result.entries); this.serverStates.set(id, { status: result.authorizedToolCount > 0 ? 'ready' : 'empty', pages: result.pages, discoveredToolCount: result.discoveredToolCount, authorizedToolCount: result.authorizedToolCount }); } catch (error) { if (!this.closed) { this.serverStates.set(id, { status: 'failed', pages: 0, discoveredToolCount: 0, authorizedToolCount: 0, code: error?.code || 'MCP_DISCOVERY_FAILED' }); this.logger.error?.('MCP tool discovery failed', { id, code: error?.code || 'MCP_DISCOVERY_FAILED' }); } } }));
        if (!this.closed) { this.registry.publish(entries); this.status = 'ready'; }
        return this.getMetadata(); }
    async shutdown() { this.closed = true; this.registry.clear(); await Promise.allSettled([...this.clients.values()].map(client => client.disconnect())); this.clients.clear(); this.definitions.clear(); this.status = 'shutdown'; }
    recordFailure(id, code) { this.failures.push({ id, code }); this.serverStates.set(id, { status: 'failed', pages: 0, discoveredToolCount: 0, authorizedToolCount: 0, code }); this.logger.error?.('MCP server connection failed', { id, code }); }
    discoverTools() { return this.initializeEnabled(); }
    getRegisteredTools() { return this.registry.getRegisteredTools(); }
    getToolDefinition(toolId) { return this.registry.getToolDefinition(toolId); }
    getExecutionTarget(toolId) { const tool = this.registry.getToolDefinition(toolId); if (!tool) return undefined; const client = this.clients.get(tool.serverId); const definition = this.definitions.get(tool.serverId); if (!client || !definition) return undefined; return { tool, client, definition }; }
    getExecutionEligibleTools() { return this.registry.getRegisteredTools().filter(tool => { const definition = this.definitions.get(tool.serverId); return Boolean(definition?.allowedTools.includes(tool.name) && definition.toolPolicies[tool.name]?.enabled && definition.toolPolicies[tool.name]?.mode === 'read-only' && this.clients.has(tool.serverId)); }); }
    clearRegistry() { this.registry.clear(); }
    getDiscoveryMetadata() { const result = {}; for (const [id, state] of this.serverStates) result[id] = { ...state, toolExecutionReady: false }; return result; }
    getMetadata() { return { enabled: Boolean(this.config?.enabled), status: this.status, connectedServers: [...this.clients.values()].map(client => client.getMetadata()), failedServers: this.failures.map(item => ({ ...item })), discovery: this.getDiscoveryMetadata(), registeredToolCount: this.registry.getRegisteredTools().length, toolExecutionReady: false }; }
}
module.exports = { MCPManager };
