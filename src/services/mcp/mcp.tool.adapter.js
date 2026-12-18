const MAX_ADVERTISED_TOOLS = 100;
const MAX_ADVERTISED_BYTES = 200_000;
const FUNCTION_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function createProviderToolCatalog(entries, options = {}) {
    if (!Array.isArray(entries)) throw adapterError('MCP tool catalog is invalid.');
    const maxTools = options.maxTools || MAX_ADVERTISED_TOOLS;
    const maxBytes = options.maxBytes || MAX_ADVERTISED_BYTES;
    if (entries.length > maxTools) throw adapterError('MCP tool catalog exceeds the provider tool limit.');
    const names = new Set();
    const catalog = entries.map(entry => {
        if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || typeof entry.serverId !== 'string' || typeof entry.name !== 'string' || !entry.inputSchema || typeof entry.inputSchema !== 'object') throw adapterError('MCP tool catalog contains an invalid entry.');
        const providerName = makeProviderFunctionName(entry);
        if (!FUNCTION_NAME_PATTERN.test(providerName) || names.has(providerName)) throw adapterError('MCP provider function names collide or are invalid.');
        names.add(providerName);
        const definition = { type: 'function', function: { name: providerName, ...(typeof entry.description === 'string' ? { description: entry.description } : {}), parameters: cloneJson(entry.inputSchema) }, registryId: entry.id, serverId: entry.serverId, toolName: entry.name };
        if (Buffer.byteLength(JSON.stringify(definition)) > maxBytes) throw adapterError('MCP provider tool catalog is too large.');
        return definition;
    });
    if (Buffer.byteLength(JSON.stringify(catalog)) > maxBytes) throw adapterError('MCP provider tool catalog is too large.');
    return Object.freeze(catalog.map(definition => deepFreeze(definition)));
}

function makeProviderFunctionName(entry) { return entry.id; }
function cloneJson(value) { return JSON.parse(JSON.stringify(value)); }
function adapterError(message) { const error = new Error(message); error.code = 'LLM_TOOL_ADAPTER_ERROR'; return error; }
function deepFreeze(value) { if (value && typeof value === 'object' && !Object.isFrozen(value)) { for (const child of Object.values(value)) deepFreeze(child); Object.freeze(value); } return value; }

module.exports = { createProviderToolCatalog, makeProviderFunctionName, MAX_ADVERTISED_TOOLS, MAX_ADVERTISED_BYTES };
