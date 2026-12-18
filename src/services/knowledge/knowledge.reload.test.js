const { KnowledgeService } = require('./knowledge.service');

const baseConfig = {
    enabled: true,
    hotReloadEnabled: true,
    reloadIntervalMs: 5_000,
    maxFiles: 20,
    maxFileChars: 1000,
    maxTotalChars: 2000
};

function document(content) {
    return {
        id: 'company',
        filename: 'company.md',
        extension: '.md',
        content,
        characterCount: content.length
    };
}

function snapshot(content) {
    return { documents: [document(content)], totalCharacters: content.length };
}

function makeTimer() {
    return {
        setTimeout: jest.fn(() => ({ unref: jest.fn() })),
        clearTimeout: jest.fn()
    };
}

describe('KnowledgeService hot reload', () => {
    test('publishes valid changes atomically and ignores unchanged fingerprints', async () => {
        const timer = makeTimer();
        let fingerprint = 'one';
        const loader = {
            getFingerprint: jest.fn(() => Promise.resolve(fingerprint)),
            load: jest.fn(() => Promise.resolve(snapshot(fingerprint)))
        };
        const logger = { info: jest.fn(), error: jest.fn() };
        const service = new KnowledgeService({ config: baseConfig, loader, timer, logger });

        await service.initialize();
        expect(service.getMetadata()).toMatchObject({
            hotReloadEnabled: true,
            snapshotVersion: 1,
            documentCount: 1,
            lastReloadStatus: 'success'
        });
        expect(timer.setTimeout).toHaveBeenCalledTimes(1);

        expect(await service.reloadNow()).toBe(false);
        expect(loader.load).toHaveBeenCalledTimes(1);

        fingerprint = 'two';
        expect(await service.reloadNow()).toBe(true);
        expect(service.getDocuments()[0].content).toBe('two');
        expect(service.getMetadata().snapshotVersion).toBe(2);
        expect(loader.load).toHaveBeenCalledTimes(2);
        expect(logger.info).toHaveBeenCalledWith('Knowledge hot reload applied', expect.any(Object));
    });

    test('preserves the last known good snapshot and suppresses repeated identical failures', async () => {
        let fingerprint = 'one';
        let failure = true;
        const logger = { info: jest.fn(), error: jest.fn() };
        const loader = {
            getFingerprint: jest.fn(() => Promise.resolve(fingerprint)),
            load: jest.fn(() => failure
                ? Promise.reject(Object.assign(new Error('bad json'), { code: 'KNOWLEDGE_CONTENT_ERROR' }))
                : Promise.resolve(snapshot('recovered')))
        };
        const service = new KnowledgeService({ config: baseConfig, loader, timer: makeTimer(), logger });
        loader.load.mockResolvedValueOnce(snapshot('one'));
        await service.initialize();

        fingerprint = 'bad';
        expect(await service.reloadNow()).toBe(false);
        expect(service.getDocuments()[0].content).toBe('one');
        expect(service.getMetadata().lastReloadStatus).toBe('error');
        expect(logger.error).toHaveBeenCalledTimes(1);

        expect(await service.reloadNow()).toBe(false);
        expect(logger.error).toHaveBeenCalledTimes(1);

        failure = false;
        fingerprint = 'recovered';
        expect(await service.reloadNow()).toBe(true);
        expect(service.getDocuments()[0].content).toBe('recovered');
        expect(logger.info).toHaveBeenCalledWith('Knowledge hot reload recovered');
    });

    test('does not overlap reloads and does not publish after shutdown', async () => {
        let fingerprint = 'one';
        let resolveLoad;
        const loader = {
            getFingerprint: jest.fn(() => Promise.resolve(fingerprint)),
            load: jest.fn()
        };
        loader.load.mockResolvedValueOnce(snapshot('one'));
        const service = new KnowledgeService({ config: baseConfig, loader, timer: makeTimer(), logger: { info: jest.fn(), error: jest.fn() } });
        await service.initialize();

        fingerprint = 'two';
        loader.load.mockImplementationOnce(() => new Promise(resolve => { resolveLoad = resolve; }));
        const first = service.reloadNow();
        const second = service.reloadNow();
        expect(first).toBe(second);
        await new Promise(resolve => setImmediate(resolve));
        expect(loader.load).toHaveBeenCalledTimes(2);

        const stopping = service.stopHotReload();
        resolveLoad(snapshot('two'));
        await stopping;
        await first;
        expect(service.getDocuments()[0].content).toBe('one');
        expect(service.getMetadata().snapshotVersion).toBe(1);
    });

    test('start and stop are idempotent and disabled services schedule nothing', async () => {
        const timer = makeTimer();
        const service = new KnowledgeService({
            config: { ...baseConfig, hotReloadEnabled: false },
            loader: { load: jest.fn(() => Promise.resolve(snapshot('one'))), getFingerprint: jest.fn(() => Promise.resolve('one')) },
            timer,
            logger: { info: jest.fn(), error: jest.fn() }
        });
        await service.initialize();
        expect(service.startHotReload()).toBe(false);
        expect(timer.setTimeout).not.toHaveBeenCalled();
        await service.stopHotReload();
        await service.stopHotReload();
        expect(timer.clearTimeout).not.toHaveBeenCalled();
    });
});
