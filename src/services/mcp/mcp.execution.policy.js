const { MCPArgumentValidator } = require('./mcp.argument.validator');

class MCPExecutionPolicy {
    constructor({ manager, authorizedChatIds = [], maxToolCalls = 3, validator = new MCPArgumentValidator() } = {}) { this.manager = manager; this.authorizedChatIds = new Set(authorizedChatIds); this.maxToolCalls = maxToolCalls; this.validator = validator; }
    authorizeBatch(calls, chatId) {
        if (!this.authorizedChatIds.size || !this.authorizedChatIds.has(chatId)) throw policyError('MCP execution chat is not authorized.', 'MCP_UNAUTHORIZED_CHAT');
        if (!Array.isArray(calls) || calls.length === 0 || calls.length > this.maxToolCalls) throw policyError('MCP tool-call batch exceeds the execution policy.', 'MCP_TOOL_CALL_LIMIT');
        return calls.map(call => {
            if (!call || typeof call.toolId !== 'string' || typeof call.serverId !== 'string' || typeof call.toolName !== 'string') throw policyError('MCP tool-call mapping is invalid.', 'MCP_UNAUTHORIZED_TOOL');
            const target = this.manager.getExecutionTarget(call.toolId);
            if (!target || target.tool.serverId !== call.serverId || target.tool.name !== call.toolName) throw policyError('MCP tool-call mapping is stale or unauthorized.', 'MCP_UNAUTHORIZED_TOOL');
            if (!target.definition.allowedTools.includes(target.tool.name)) throw policyError('MCP tool is not allowlisted.', 'MCP_UNAUTHORIZED_TOOL');
            const policy = target.definition.toolPolicies[target.tool.name];
            if (!policy?.enabled || policy.mode !== 'read-only') throw policyError('MCP tool execution is not explicitly enabled.', 'MCP_EXECUTION_DENIED');
            this.validator.validate(target.tool, call.arguments);
            return { call, target };
        });
    }
}
function policyError(message, code) { const error = new Error(message); error.code = code; return error; }
module.exports = { MCPExecutionPolicy };
