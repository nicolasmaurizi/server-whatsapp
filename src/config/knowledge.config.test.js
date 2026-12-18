const path = require('path');
const { DEFAULTS, loadKnowledgeConfig } = require('./knowledge.config');

describe('knowledge configuration', () => {
    test('is disabled by default and resolves defaults', () => {
        const config = loadKnowledgeConfig({}, 'C:\\app');
        expect(config.enabled).toBe(false);
        expect(config.directory).toBe(path.resolve('C:\\app', DEFAULTS.directory));
        expect(config.maxFiles).toBe(20);
    });

    test('requires both AI and knowledge flags for effective activation', () => {
        expect(loadKnowledgeConfig({ AI_KNOWLEDGE_ENABLED: 'true' }).enabled).toBe(false);
        expect(loadKnowledgeConfig({ AI_AUTO_REPLY_ENABLED: 'true' }).enabled).toBe(false);
        expect(loadKnowledgeConfig({
            AI_AUTO_REPLY_ENABLED: 'true',
            AI_KNOWLEDGE_ENABLED: 'true',
            AI_KNOWLEDGE_DIRECTORY: 'custom'
        }, 'C:\\app').enabled).toBe(true);
        expect(loadKnowledgeConfig({
            AI_AUTO_REPLY_ENABLED: 'true',
            AI_KNOWLEDGE_ENABLED: 'true',
            AI_KNOWLEDGE_DIRECTORY: 'custom'
        }, 'C:\\app').directory).toBe(path.resolve('C:\\app', 'custom'));
    });

    test('requires all three flags for effective hot reload and validates interval bounds', () => {
        const base = {
            AI_AUTO_REPLY_ENABLED: 'true',
            AI_KNOWLEDGE_ENABLED: 'true',
            AI_KNOWLEDGE_HOT_RELOAD: 'true'
        };
        expect(loadKnowledgeConfig(base).hotReloadEnabled).toBe(true);
        expect(loadKnowledgeConfig({ ...base, AI_AUTO_REPLY_ENABLED: 'false' }).hotReloadEnabled).toBe(false);
        expect(loadKnowledgeConfig({ ...base, AI_KNOWLEDGE_ENABLED: 'false' }).hotReloadEnabled).toBe(false);
        expect(loadKnowledgeConfig({ ...base, AI_KNOWLEDGE_RELOAD_INTERVAL_MS: '1000' }).reloadIntervalMs).toBe(1000);
        expect(() => loadKnowledgeConfig({ ...base, AI_KNOWLEDGE_RELOAD_INTERVAL_MS: '999' }))
            .toThrow('AI_KNOWLEDGE_RELOAD_INTERVAL_MS is invalid');
        expect(() => loadKnowledgeConfig({ ...base, AI_KNOWLEDGE_RELOAD_INTERVAL_MS: '600001' }))
            .toThrow('AI_KNOWLEDGE_RELOAD_INTERVAL_MS is invalid');
    });

    test.each([
        ['AI_KNOWLEDGE_ENABLED', 'yes'],
        ['AI_AUTO_REPLY_ENABLED', 'enabled'],
        ['AI_KNOWLEDGE_MAX_FILES', '0'],
        ['AI_KNOWLEDGE_MAX_FILE_CHARS', '-1'],
        ['AI_KNOWLEDGE_MAX_TOTAL_CHARS', '1000001']
    ])('rejects invalid %s', (name, value) => {
        expect(() => loadKnowledgeConfig({ [name]: value })).toThrow(/must be true or false|is invalid/);
    });

    test('rejects an aggregate limit below the individual limit', () => {
        expect(() => loadKnowledgeConfig({
            AI_KNOWLEDGE_MAX_FILE_CHARS: '100',
            AI_KNOWLEDGE_MAX_TOTAL_CHARS: '50'
        })).toThrow('AI_KNOWLEDGE_MAX_TOTAL_CHARS');
    });
});
