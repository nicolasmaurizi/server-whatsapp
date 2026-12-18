const Ajv = require('ajv/dist/2020');
const { MAX_SCHEMA_BYTES, MAX_SCHEMA_DEPTH, MAX_SCHEMA_NODES } = require('./mcp.tool-registry');

const MAX_ARGUMENT_BYTES = 50_000;
const MAX_ARGUMENT_DEPTH = 20;
const MAX_ARGUMENT_NODES = 1_000;

class MCPArgumentValidator {
    constructor() { this.cache = new Map(); }
    validate(tool, value) {
        if (!isPlainObject(value) || Buffer.byteLength(JSON.stringify(value)) > MAX_ARGUMENT_BYTES || complexity(value) > MAX_ARGUMENT_NODES || depth(value) > MAX_ARGUMENT_DEPTH || !safeKeys(value)) throw validationError('MCP tool arguments are invalid or too large.', 'MCP_ARGUMENT_INVALID');
        const schema = tool.inputSchema;
        inspectSchema(schema);
        let validate = this.cache.get(tool.id);
        if (!validate) {
            try { validate = new Ajv({ allErrors: false, strict: true, validateFormats: false, loopRequired: 100, loopEnum: 100 }).compile(schema); } catch { throw validationError('MCP tool input schema is unsupported.', 'MCP_SCHEMA_UNSUPPORTED'); }
            this.cache.set(tool.id, validate);
        }
        if (!validate(value)) throw validationError('MCP tool arguments do not match the registered schema.', 'MCP_ARGUMENT_SCHEMA_MISMATCH');
        return true;
    }
}

function inspectSchema(schema) { const seen = new WeakSet(); let nodes = 0; function visit(value, level) { if (++nodes > MAX_SCHEMA_NODES || level > MAX_SCHEMA_DEPTH) throw validationError('MCP schema is too complex.', 'MCP_SCHEMA_UNSUPPORTED'); if (!value || typeof value !== 'object') return; if (seen.has(value)) throw validationError('MCP schema contains a cycle.', 'MCP_SCHEMA_UNSUPPORTED'); seen.add(value); for (const [key, child] of Object.entries(value)) { if (key === '__proto__' || key === 'constructor' || key === 'prototype' || key === '$data') throw validationError('MCP schema contains an unsafe feature.', 'MCP_SCHEMA_UNSUPPORTED'); if (key === '$ref' && typeof child === 'string' && !child.startsWith('#')) throw validationError('External MCP schema references are not allowed.', 'MCP_SCHEMA_UNSUPPORTED'); if (key === 'pattern' && typeof child === 'string' && child.length > 500) throw validationError('MCP schema pattern is too large.', 'MCP_SCHEMA_UNSUPPORTED'); visit(child, level + 1); } seen.delete(value); } if (!isPlainObject(schema) || Buffer.byteLength(JSON.stringify(schema)) > MAX_SCHEMA_BYTES) throw validationError('MCP schema is invalid or too large.', 'MCP_SCHEMA_UNSUPPORTED'); visit(schema, 0); }
function complexity(value) { let count = 0; const seen = new WeakSet(); function visit(item) { if (!item || typeof item !== 'object') return; if (seen.has(item)) throw validationError('MCP arguments contain a cycle.', 'MCP_ARGUMENT_INVALID'); seen.add(item); count++; for (const child of Object.values(item)) visit(child); } visit(value); return count; }
function depth(value) { if (!value || typeof value !== 'object') return 0; return 1 + Math.max(0, ...Object.values(value).map(depth)); }
function safeKeys(value) { if (!value || typeof value !== 'object') return true; for (const [key, child] of Object.entries(value)) { if (key === '__proto__' || key === 'constructor' || key === 'prototype' || !safeKeys(child)) return false; } return true; }
function isPlainObject(value) { return value && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null); }
function validationError(message, code) { const error = new Error(message); error.code = code; return error; }
module.exports = { MCPArgumentValidator, MAX_ARGUMENT_BYTES, MAX_ARGUMENT_DEPTH, MAX_ARGUMENT_NODES };
