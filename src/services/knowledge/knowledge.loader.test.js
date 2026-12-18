const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { KnowledgeLoader } = require('./knowledge.loader');

async function makeDirectory() {
    return fs.mkdtemp(path.join(os.tmpdir(), 'server-whatsapp-knowledge-'));
}

function config(directory, overrides = {}) {
    return {
        enabled: true,
        directory,
        maxFiles: 20,
        maxFileChars: 10_000,
        maxTotalChars: 20_000,
        ...overrides
    };
}

describe('KnowledgeLoader', () => {
    let directory;

    beforeEach(async () => {
        directory = await makeDirectory();
    });

    afterEach(async () => {
        await fs.rm(directory, { recursive: true, force: true });
    });

    test('loads supported files in deterministic order and normalizes content', async () => {
        await fs.writeFile(path.join(directory, 'zeta.csv'), 'a,b\r\n1,2\r\n');
        await fs.writeFile(path.join(directory, 'company.md'), Buffer.from([0xef, 0xbb, 0xbf, ...Buffer.from('Unicode \rLine')]));
        await fs.writeFile(path.join(directory, 'company.txt'), 'texto');
        await fs.writeFile(path.join(directory, 'data.json'), '{"ok":true}');
        await fs.writeFile(path.join(directory, 'README.md'), 'do not load');
        await fs.writeFile(path.join(directory, 'example-business.example.md'), 'do not load');
        await fs.writeFile(path.join(directory, '.hidden.md'), 'do not load');
        await fs.writeFile(path.join(directory, 'notes.exe'), 'ignore');
        await fs.mkdir(path.join(directory, 'nested'));
        await fs.writeFile(path.join(directory, 'nested', 'nested.md'), 'ignore');

        const snapshot = await new KnowledgeLoader(config(directory)).load();

        expect(snapshot.documents.map(document => document.filename)).toEqual([
            'company.md',
            'company.txt',
            'data.json',
            'zeta.csv'
        ]);
        expect(snapshot.documents[0].content).toBe('Unicode \nLine');
        expect(snapshot.documents[0].id).toBe('company');
        expect(snapshot.documents[1].id).toBe('company-2');
        expect(snapshot.totalCharacters).toBe(snapshot.documents.reduce((sum, document) => sum + document.characterCount, 0));
    });

    test('rejects invalid JSON and invalid UTF-8', async () => {
        await fs.writeFile(path.join(directory, 'bad.json'), '{invalid');
        await expect(new KnowledgeLoader(config(directory)).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_CONTENT_ERROR'
        });

        await fs.rm(path.join(directory, 'bad.json'));
        await fs.writeFile(path.join(directory, 'bad.txt'), Buffer.from([0xc3, 0x28]));
        await expect(new KnowledgeLoader(config(directory)).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_CONTENT_ERROR'
        });

        await fs.rm(path.join(directory, 'bad.txt'));
        await fs.writeFile(path.join(directory, 'binary.txt'), Buffer.from([0x61, 0x00, 0x62]));
        await expect(new KnowledgeLoader(config(directory)).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_CONTENT_ERROR'
        });
    });

    test('rejects missing, empty, oversized, and excessive directories', async () => {
        await expect(new KnowledgeLoader(config(path.join(directory, 'missing'))).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_INITIALIZATION_ERROR'
        });

        await fs.writeFile(path.join(directory, 'empty.md'), '   ');
        await expect(new KnowledgeLoader(config(directory)).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_INITIALIZATION_ERROR'
        });

        await fs.rm(path.join(directory, 'empty.md'));
        await fs.writeFile(path.join(directory, 'large.md'), '123456');
        await expect(new KnowledgeLoader(config(directory, { maxFileChars: 5 })).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_LIMIT_ERROR'
        });

        await fs.rm(path.join(directory, 'large.md'));
        await fs.writeFile(path.join(directory, 'one.md'), 'one');
        await fs.writeFile(path.join(directory, 'two.md'), 'two');
        await expect(new KnowledgeLoader(config(directory, { maxFiles: 1 })).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_LIMIT_ERROR'
        });
    });

    test('rejects aggregate limits and ignores symbolic links', async () => {
        await fs.writeFile(path.join(directory, 'one.md'), '12345');
        await fs.writeFile(path.join(directory, 'two.md'), '67890');
        await expect(new KnowledgeLoader(config(directory, { maxTotalChars: 5 })).load()).rejects.toMatchObject({
            code: 'KNOWLEDGE_LIMIT_ERROR'
        });

        await fs.rm(path.join(directory, 'one.md'));
        await fs.rm(path.join(directory, 'two.md'));
        const target = path.join(directory, 'target.md');
        await fs.writeFile(target, 'target');
        try {
            await fs.symlink(target, path.join(directory, 'linked.md'));
            await expect(new KnowledgeLoader(config(directory)).load()).resolves.toMatchObject({
                documents: [expect.objectContaining({ filename: 'target.md' })]
            });
        } catch (error) {
            if (error && error.code === 'EPERM') return;
            throw error;
        }
    });
});
