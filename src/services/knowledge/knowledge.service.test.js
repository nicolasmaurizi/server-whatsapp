const { KnowledgeService } = require('./knowledge.service');

const config = {
    enabled: true,
    directory: 'unused',
    maxFiles: 20,
    maxFileChars: 100,
    maxTotalChars: 200
};

describe('KnowledgeService', () => {
    test('disabled initialization performs no loader work', () => {
        const loader = { load: jest.fn() };
        const service = new KnowledgeService({ config: { ...config, enabled: false }, loader });
        expect(service.initialize()).toBeUndefined();
        expect(loader.load).not.toHaveBeenCalled();
        expect(service.isEnabled()).toBe(false);
        expect(service.getDocuments()).toEqual([]);
    });

    test('initializes once and exposes safe immutable metadata and documents', async () => {
        const loader = {
            load: jest.fn().mockResolvedValue({
                documents: [Object.freeze({
                    id: 'company',
                    filename: 'company.md',
                    extension: '.md',
                    content: 'Hello',
                    characterCount: 5
                })],
                totalCharacters: 5
            })
        };
        const service = new KnowledgeService({ config, loader });
        await service.initialize();
        await service.initialize();

        expect(loader.load).toHaveBeenCalledTimes(1);
        expect(service.isAvailable()).toBe(true);
        expect(service.getMetadata()).toMatchObject({
            enabled: true,
            available: true,
            documentCount: 1,
            totalCharacters: 5,
            hotReloadEnabled: false,
            snapshotVersion: 1,
            lastReloadStatus: 'success'
        });
        expect(Object.isFrozen(service.getDocuments())).toBe(true);
        expect(Object.isFrozen(service.getDocuments()[0])).toBe(true);
        expect(Object.isFrozen(service.getMetadata())).toBe(true);
        expect(() => service.getDocuments().push({})).toThrow();
    });
});
