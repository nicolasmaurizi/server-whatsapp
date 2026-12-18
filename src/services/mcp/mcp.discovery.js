const { validateDiscoveredTool } = require('./mcp.tool-registry');

const MAX_RESPONSE_BYTES = 1_000_000;

async function discoverToolsFromClient(client, definition, options, lifecycle = {}) {
    const maxPages = options.maxDiscoveryPages;
    const maxTools = options.maxToolsPerServer;
    const seenCursors = new Set();
    const seenToolNames = new Set();
    const allEntries = [];
    let cursor;
    let pages = 0;
    try {
        while (true) {
            if (lifecycle.isClosed?.()) throw discoveryError('MCP discovery interrupted by shutdown.', 'MCP_DISCOVERY_CANCELLED');
            if (pages >= maxPages) throw discoveryError('MCP discovery exceeded the maximum page count.', 'MCP_DISCOVERY_PAGE_LIMIT');
            if (cursor !== undefined) {
                if (seenCursors.has(cursor)) throw discoveryError('MCP discovery pagination cursor repeated.', 'MCP_DISCOVERY_CURSOR_CYCLE');
                seenCursors.add(cursor);
            }
            const controller = new AbortController();
            const response = await withTimeout(client.listTools(cursor === undefined ? {} : { cursor }, { signal: controller.signal }), options.discoveryTimeoutMs, () => controller.abort());
            pages++;
            if (!response || typeof response !== 'object' || Array.isArray(response) || !Array.isArray(response.tools)) throw discoveryError('MCP tools/list returned a malformed response.', 'MCP_DISCOVERY_INVALID_RESPONSE');
            if (Buffer.byteLength(JSON.stringify(response)) > MAX_RESPONSE_BYTES) throw discoveryError('MCP tools/list response is too large.', 'MCP_DISCOVERY_RESPONSE_LIMIT');
            for (const tool of response.tools) {
                if (allEntries.length >= maxTools) throw discoveryError('MCP discovery exceeded the maximum tool count.', 'MCP_DISCOVERY_TOOL_LIMIT');
                if (!tool || typeof tool.name !== 'string' || seenToolNames.has(tool.name)) throw discoveryError('MCP discovery returned a duplicate tool name.', 'MCP_DISCOVERY_DUPLICATE_TOOL');
                seenToolNames.add(tool.name);
                allEntries.push(validateDiscoveredTool(tool, definition.id, definition.allowedTools));
            }
            if (response.nextCursor === undefined || response.nextCursor === null || response.nextCursor === '') break;
            if (typeof response.nextCursor !== 'string') throw discoveryError('MCP tools/list returned an invalid pagination cursor.', 'MCP_DISCOVERY_INVALID_CURSOR');
            cursor = response.nextCursor;
        }
        const authorized = allEntries.filter(entry => entry.authorized).map(({ authorized: ignored, ...entry }) => entry);
        return { entries: authorized, pages, discoveredToolCount: allEntries.length, authorizedToolCount: authorized.length };
    } catch (error) {
        error.code = error.code || 'MCP_DISCOVERY_FAILED';
        throw error;
    }
}

function withTimeout(promise, timeoutMs, onTimeout) { let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => { Promise.resolve(onTimeout()).catch(() => {}); const error = discoveryError('MCP tool discovery timed out.', 'MCP_DISCOVERY_TIMEOUT'); reject(error); }, timeoutMs); })]).finally(() => clearTimeout(timer)); }
function discoveryError(message, code) { const error = new Error(message); error.code = code; return error; }

module.exports = { discoverToolsFromClient, MAX_RESPONSE_BYTES };
