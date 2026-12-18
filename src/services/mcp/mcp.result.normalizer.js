const Ajv = require('ajv/dist/2020');

class MCPResultNormalizer {
    constructor({ maxResultChars = 12_000, maxTotalResultChars = 24_000 } = {}) { this.maxResultChars = maxResultChars; this.maxTotalResultChars = maxTotalResultChars; this.totalChars = 0; this.ajv = new Ajv({ allErrors: false, strict: true, validateFormats: false }); }
    reset() { this.totalChars = 0; }
    normalize(result, tool) {
        if (!result || typeof result !== 'object' || !Array.isArray(result.content)) throw resultError('MCP tool result is malformed.', 'MCP_RESULT_INVALID');
        const textParts = [];
        for (const item of result.content) {
            if (!item || item.type !== 'text' || typeof item.text !== 'string') throw resultError('MCP tool returned an unsupported content type.', 'MCP_RESULT_UNSUPPORTED_CONTENT');
            textParts.push(item.text);
        }
        let structured;
        if (result.structuredContent !== undefined) {
            if (!isSafeValue(result.structuredContent)) throw resultError('MCP structured tool result is invalid.', 'MCP_RESULT_INVALID');
            structured = result.structuredContent;
            if (tool.outputSchema) {
                let valid;
                try { valid = this.ajv.compile(tool.outputSchema)(structured); } catch { throw resultError('MCP tool output schema is unsupported.', 'MCP_RESULT_SCHEMA_INVALID'); }
                if (!valid) throw resultError('MCP tool result does not match its output schema.', 'MCP_RESULT_SCHEMA_INVALID');
            }
        }
        const value = { ...(textParts.length ? { text: textParts.join('\n') } : {}), ...(structured === undefined ? {} : { structuredContent: structured }) };
        const serialized = JSON.stringify(value);
        const chars = serialized.length;
        if (chars > this.maxResultChars || this.totalChars + chars > this.maxTotalResultChars) throw resultError('MCP tool result exceeds the configured size budget.', 'MCP_RESULT_LIMIT');
        this.totalChars += chars;
        if (result.isError === true) return { ok: false, result: { error: 'MCP_TOOL_ERROR', details: value } };
        return { ok: true, result: value };
    }
}
function isSafeValue(value, seen = new WeakSet(), level = 0) { if (level > 20) return false; if (value && typeof value === 'object') { if (seen.has(value)) return false; seen.add(value); for (const [key, child] of Object.entries(value)) { if (key === '__proto__' || key === 'constructor' || key === 'prototype' || !isSafeValue(child, seen, level + 1)) return false; } seen.delete(value); } return true; }
function resultError(message, code) { const error = new Error(message); error.code = code; return error; }
module.exports = { MCPResultNormalizer };
