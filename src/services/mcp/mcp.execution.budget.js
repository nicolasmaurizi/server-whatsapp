class MCPExecutionBudget {
    constructor({ maxToolCalls, maxToolRounds = 1, maxExecutionDurationMs, maxConcurrentToolExecutions = 3 } = {}) { this.maxToolCalls = maxToolCalls; this.maxToolRounds = maxToolRounds; this.maxExecutionDurationMs = maxExecutionDurationMs; this.maxConcurrentToolExecutions = maxConcurrentToolExecutions; this.startedAt = Date.now(); this.calls = 0; this.rounds = 0; this.active = 0; this.closed = false; }
    startRound() { if (this.closed || ++this.rounds > this.maxToolRounds || this.remainingTime() <= 0) throw budgetError('MCP execution budget exhausted.', 'MCP_BUDGET_EXHAUSTED'); }
    reserve(count) { if (this.closed || this.calls + count > this.maxToolCalls || this.remainingTime() <= 0) throw budgetError('MCP execution budget exhausted.', 'MCP_BUDGET_EXHAUSTED'); this.calls += count; }
    release(count = 1) { this.active = Math.max(0, this.active - count); }
    remainingTime() { return Math.max(0, this.maxExecutionDurationMs - (Date.now() - this.startedAt)); }
    close() { this.closed = true; }
}
function budgetError(message, code) { const error = new Error(message); error.code = code; return error; }
module.exports = { MCPExecutionBudget };
