const MAX_ARGUMENT_BYTES = 50_000;
const CALL_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function normalizeToolCalls(toolCalls, tools, maxToolCalls = 3) {
    if (!Array.isArray(toolCalls) || toolCalls.length === 0) throw responseError('LLM provider returned an empty tool-call proposal.');
    if (toolCalls.length > maxToolCalls) throw responseError('LLM provider returned too many tool-call proposals.');
    const mappings = new Map((tools || []).map(tool => [tool.function?.name, tool]));
    const ids = new Set();
    const calls = toolCalls.map(call => {
        if (!call || call.type !== 'function' || typeof call.id !== 'string' || !CALL_ID_PATTERN.test(call.id) || ids.has(call.id)) throw responseError('LLM provider returned an invalid tool-call proposal.');
        ids.add(call.id);
        const mapping = mappings.get(call.function?.name);
        if (!mapping || typeof call.function?.arguments !== 'string' || Buffer.byteLength(call.function.arguments) > MAX_ARGUMENT_BYTES) throw responseError('LLM provider returned an unknown or oversized tool-call proposal.');
        let argumentsValue;
        try { argumentsValue = JSON.parse(call.function.arguments); } catch { throw responseError('LLM provider returned invalid tool-call arguments.'); }
        if (!argumentsValue || typeof argumentsValue !== 'object' || Array.isArray(argumentsValue)) throw responseError('LLM provider returned invalid tool-call arguments.');
        return { callId: call.id, providerName: call.function.name, toolId: mapping.registryId, serverId: mapping.serverId, toolName: mapping.toolName, arguments: argumentsValue };
    });
    return { type: 'tool_calls', calls };
}

function responseError(message) { const error = new Error(message); error.code = 'LLM_INVALID_TOOL_RESPONSE'; return error; }
module.exports = { normalizeToolCalls, MAX_ARGUMENT_BYTES };
