const DEFAULTS = Object.freeze({ host: '127.0.0.1', port: 3100, path: '/mcp', authEnabled: true, maxRequestBytes: 64 * 1024 });

function loadConfig(env = process.env) {
    const host = env.MCP_DEMO_HOST || DEFAULTS.host;
    if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw configError('MCP_DEMO_HOST must be a loopback host.');
    const port = integer(env.MCP_DEMO_PORT, DEFAULTS.port, 'MCP_DEMO_PORT', 1, 65535);
    const route = env.MCP_DEMO_PATH || DEFAULTS.path;
    if (!/^\/[A-Za-z0-9/_-]{0,100}$/.test(route) || route.includes('//')) throw configError('MCP_DEMO_PATH is invalid.');
    const authEnabled = boolean(env.MCP_DEMO_AUTH_ENABLED, DEFAULTS.authEnabled, 'MCP_DEMO_AUTH_ENABLED');
    const token = env.MCP_DEMO_TOKEN || '';
    if (authEnabled && !token) throw configError('MCP_DEMO_TOKEN is required when authentication is enabled.');
    return Object.freeze({ host, port, path: route, authEnabled, token, maxRequestBytes: DEFAULTS.maxRequestBytes });
}
function boolean(value, fallback, name) { if (value === undefined || value === '') return fallback; const normalized = String(value).trim().toLowerCase(); if (normalized === 'true') return true; if (normalized === 'false') return false; throw configError(`${name} must be true or false.`); }
function integer(value, fallback, name, min, max) { if (value === undefined || value === '') return fallback; if (!/^\d+$/.test(String(value).trim())) throw configError(`${name} is invalid.`); const parsed = Number(value); if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw configError(`${name} is invalid.`); return parsed; }
function configError(message) { const error = new Error(message); error.code = 'MCP_DEMO_CONFIGURATION_ERROR'; return error; }
module.exports = { DEFAULTS, loadConfig };
