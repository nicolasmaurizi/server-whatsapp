const crypto = require('node:crypto');

const TOOL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const MAX_DESCRIPTION_CHARS = 4_000;
const MAX_SCHEMA_BYTES = 100_000;
const MAX_SCHEMA_DEPTH = 20;
const MAX_SCHEMA_NODES = 1_000;

class MCPToolRegistry {
    constructor() { this.snapshot = Object.freeze([]); }

    publish(entries) {
        const ids = new Set();
        const names = new Set();
        const normalized = entries.map(entry => {
            const value = normalizeRegistryEntry(entry);
            if (ids.has(value.id)) throw registryError('Duplicate MCP registry identifier.');
            const serverName = `${value.serverId}:${value.name}`;
            if (names.has(serverName)) throw registryError('Duplicate MCP tool definition.');
            ids.add(value.id); names.add(serverName); return deepFreeze(value);
        });
        normalized.sort((a, b) => a.id.localeCompare(b.id));
        this.snapshot = Object.freeze(normalized);
    }

    clear() { this.snapshot = Object.freeze([]); }
    getRegisteredTools() { return this.snapshot.map(entry => cloneValue(entry)); }
    getToolDefinition(toolId) { const entry = this.snapshot.find(item => item.id === toolId); return entry ? cloneValue(entry) : undefined; }
}

function validateDiscoveredTool(tool, serverId, allowedTools) {
    if (!isPlainObject(tool) || typeof tool.name !== 'string' || !TOOL_NAME_PATTERN.test(tool.name) || !isPlainObject(tool.inputSchema)) throw registryError('MCP tool definition is invalid.');
    if (tool.description !== undefined && (typeof tool.description !== 'string' || tool.description.length > MAX_DESCRIPTION_CHARS)) throw registryError('MCP tool description is invalid or too large.');
    if (tool.title !== undefined && (typeof tool.title !== 'string' || tool.title.length > 512)) throw registryError('MCP tool title is invalid or too large.');
    validateSchema(tool.inputSchema);
    if (tool.outputSchema !== undefined) validateSchema(tool.outputSchema);
    if (tool.annotations !== undefined) { if (!isPlainObject(tool.annotations)) throw registryError('MCP tool annotations are invalid.'); validateRemoteObject(tool.annotations, 4_000, 8, 100); }
    const authorized = allowedTools.includes(tool.name);
    return { id: makeToolId(serverId, tool.name), serverId, name: tool.name, ...(tool.description === undefined ? {} : { description: tool.description }), ...(tool.title === undefined ? {} : { title: tool.title }), inputSchema: cloneValue(tool.inputSchema), ...(tool.outputSchema === undefined ? {} : { outputSchema: cloneValue(tool.outputSchema) }), ...(tool.annotations === undefined ? {} : { annotations: cloneValue(tool.annotations) }), authorized };
}

function validateSchema(schema) {
    if (!isPlainObject(schema)) throw registryError('MCP tool schema must be an object.');
    const size = Buffer.byteLength(JSON.stringify(schema));
    if (size > MAX_SCHEMA_BYTES) throw registryError('MCP tool schema is too large.');
    validateRemoteObject(schema, MAX_SCHEMA_BYTES, MAX_SCHEMA_DEPTH, MAX_SCHEMA_NODES);
}

function normalizeRegistryEntry(entry) { const value = { ...entry, id: entry.id || makeToolId(entry.serverId, entry.name) }; delete value.authorized; return value; }

function makeToolId(serverId, toolName) {
    const readable = `mcp_${sanitize(serverId)}_${sanitize(toolName)}`;
    if (readable.length <= 64) return readable;
    const suffix = crypto.createHash('sha256').update(`${serverId}:${toolName}`).digest('hex').slice(0, 16);
    return `mcp_${sanitize(serverId).slice(0, 20)}_${sanitize(toolName).slice(0, 20)}_${suffix}`.slice(0, 64);
}

function sanitize(value) { return value.replace(/[^A-Za-z0-9_]/g, '_'); }
function validateRemoteObject(value, maxBytes, maxDepth, maxNodes) { const seen = new WeakSet(); let nodes = 0; function visit(current, depth) { if (++nodes > maxNodes || depth > maxDepth) throw registryError('MCP remote metadata is too complex.'); if (current && typeof current === 'object') { if (seen.has(current)) throw registryError('MCP remote metadata contains a cycle.'); seen.add(current); for (const key of Object.keys(current)) { if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw registryError('MCP remote metadata contains an unsafe property.'); visit(current[key], depth + 1); } seen.delete(current); } } visit(value, 0); if (Buffer.byteLength(JSON.stringify(value)) > maxBytes) throw registryError('MCP remote metadata is too large.'); }
function isPlainObject(value) { return value && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null); }
function cloneValue(value) { if (Array.isArray(value)) return value.map(cloneValue); if (isPlainObject(value)) { const clone = {}; for (const key of Object.keys(value)) Object.defineProperty(clone, key, { value: cloneValue(value[key]), enumerable: true, writable: true, configurable: true }); return clone; } return value; }
function deepFreeze(value) { if (value && typeof value === 'object' && !Object.isFrozen(value)) { for (const child of Object.values(value)) deepFreeze(child); Object.freeze(value); } return value; }
function registryError(message) { const error = new Error(message); error.code = 'MCP_TOOL_VALIDATION_ERROR'; return error; }

module.exports = { MCPToolRegistry, validateDiscoveredTool, validateSchema, makeToolId, MAX_SCHEMA_BYTES, MAX_SCHEMA_DEPTH, MAX_SCHEMA_NODES };
