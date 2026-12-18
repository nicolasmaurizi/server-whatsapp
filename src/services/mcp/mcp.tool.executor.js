const { MCPResultNormalizer } = require('./mcp.result.normalizer');

class MCPToolExecutor {
    constructor({ config, logger = console } = {}) { this.config = config; this.logger = logger; this.stopping = false; this.activeExecutions = 0; }
    async executeBatch(authorizedCalls, budget, signal) {
        if (this.stopping || signal?.aborted) throw executionError('MCP execution cancelled.', 'MCP_EXECUTION_CANCELLED');
        budget.reserve(authorizedCalls.length);
        const normalizer = new MCPResultNormalizer({ maxResultChars: this.config.maxToolResultChars, maxTotalResultChars: this.config.maxTotalToolResultChars });
        const results = [];
        try {
            for (const item of authorizedCalls) {
                if (this.stopping || signal?.aborted) throw executionError('MCP execution cancelled.', 'MCP_EXECUTION_CANCELLED');
                if (budget.remainingTime() <= 0) throw executionError('MCP execution duration exceeded.', 'MCP_EXECUTION_TIMEOUT');
                if (this.activeExecutions >= this.config.maxConcurrentToolExecutions) throw executionError('MCP execution concurrency limit reached.', 'MCP_EXECUTION_CONCURRENCY_LIMIT');
                this.activeExecutions++;
                const startedAt = Date.now();
                try {
                    const raw = await callWithTimeout(item.target.client, { name: item.target.tool.name, arguments: item.call.arguments }, Math.min(this.config.toolTimeoutMs, budget.remainingTime()), signal);
                    results.push({ callId: item.call.callId, ...(normalizer.normalize(raw, item.target.tool)) });
                    this.logger.info?.('mcp_tool_execution_completed', { toolId: item.target.tool.id, status: 'completed', durationMs: Date.now() - startedAt });
                } catch (error) {
                    if (error?.code?.startsWith('MCP_EXECUTION_') || error?.code === 'MCP_RESULT_LIMIT' || error?.code === 'MCP_RESULT_INVALID' || error?.code === 'MCP_RESULT_UNSUPPORTED_CONTENT' || error?.code === 'MCP_RESULT_SCHEMA_INVALID') throw error;
                    this.logger.warn?.('mcp_tool_execution_failed', { toolId: item.target.tool.id, status: 'failed', durationMs: Date.now() - startedAt, category: 'protocol_error' });
                    results.push({ callId: item.call.callId, ok: false, result: { error: 'MCP_TOOL_UNAVAILABLE' } });
                } finally { this.activeExecutions--; }
            }
            return results;
        } finally { budget.release(authorizedCalls.length); }
    }
    shutdown() { this.stopping = true; }
}
function callWithTimeout(client, params, timeoutMs, parentSignal) { const controller = new AbortController(); let timer; let removeParent = () => {}; if (parentSignal) { if (parentSignal.aborted) return Promise.reject(executionError('MCP execution cancelled.', 'MCP_EXECUTION_CANCELLED')); const onAbort = () => controller.abort(parentSignal.reason); parentSignal.addEventListener('abort', onAbort, { once: true }); removeParent = () => parentSignal.removeEventListener('abort', onAbort); } const request = client.callTool(params, { signal: controller.signal }); return Promise.race([request, new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(executionError('MCP tool execution timed out.', 'MCP_EXECUTION_TIMEOUT')); }, timeoutMs); })]).finally(() => { clearTimeout(timer); removeParent(); }); }
function executionError(message, code) { const error = new Error(message); error.code = code; return error; }
module.exports = { MCPToolExecutor };
