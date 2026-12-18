const fs = require('fs');
const path = require('path');
const { knowledgeError } = require('./knowledge.errors');

const SUPPORTED_EXTENSIONS = new Set(['.md', '.txt', '.json', '.csv']);
const EXCLUDED_FILENAMES = new Set(['readme.md']);

class KnowledgeLoader {
    constructor(config, filesystem = fs.promises) {
        this.config = config;
        this.filesystem = filesystem;
    }

    async load() {
        const directory = await this.validateDirectory();
        const candidates = await this.listEligibleEntries(directory);

        if (candidates.length === 0) {
            throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge directory contains no eligible documents.');
        }

        const documents = [];
        const identifiers = new Map();
        let totalCharacters = 0;

        for (const entry of candidates) {
            const filename = entry.name;
            const filePath = this.safePath(directory, filename);
            const content = await this.readDocument(filePath, filename);
            if (content === null) continue;

            const characterCount = content.length;
            if (characterCount > this.config.maxFileChars) {
                throw knowledgeError('KNOWLEDGE_LIMIT_ERROR', 'Knowledge document exceeds the configured character limit.');
            }
            totalCharacters += characterCount;
            if (totalCharacters > this.config.maxTotalChars) {
                throw knowledgeError('KNOWLEDGE_LIMIT_ERROR', 'Knowledge content exceeds the configured total character limit.');
            }

            const base = path.basename(filename, path.extname(filename));
            const normalizedBase = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'document';
            const occurrence = (identifiers.get(normalizedBase) || 0) + 1;
            identifiers.set(normalizedBase, occurrence);
            const id = occurrence === 1 ? normalizedBase : normalizedBase + '-' + occurrence;
            documents.push(Object.freeze({
                id,
                filename,
                extension: path.extname(filename).toLowerCase(),
                content,
                characterCount
            }));
        }

        if (documents.length === 0) {
            throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge directory contains no non-empty documents.');
        }

        return Object.freeze({
            documents: Object.freeze(documents),
            totalCharacters
        });
    }

    async getFingerprint() {
        const directory = await this.validateDirectory();
        const fingerprint = [];
        const entries = await this.listEligibleEntries(directory);
        for (const entry of entries) {
            const filePath = this.safePath(directory, entry.name);
            try {
                const stats = await this.filesystem.lstat(filePath);
                if (!stats.isFile() || stats.isSymbolicLink()) continue;
                fingerprint.push({
                    filename: entry.name,
                    size: stats.size,
                    mtimeNs: String(stats.mtimeNs ?? stats.mtimeMs),
                    ctimeNs: String(stats.ctimeNs ?? stats.ctimeMs),
                    inode: String(stats.ino ?? 0),
                    mode: stats.mode
                });
            } catch (error) {
                if (error?.code === 'ENOENT') continue;
                throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge metadata cannot be read.', error);
            }
        }
        return JSON.stringify(fingerprint);
    }

    async listEligibleEntries(directory) {
        const candidates = [];
        let handle;
        try {
            handle = await this.filesystem.opendir(directory);
            for await (const entry of handle) {
                if (!this.isEligibleEntry(entry)) continue;
                candidates.push(entry);
                if (candidates.length > this.config.maxFiles) {
                    throw knowledgeError('KNOWLEDGE_LIMIT_ERROR', 'Knowledge file count exceeds the configured limit.');
                }
            }
        } catch (error) {
            if (error?.code?.startsWith('KNOWLEDGE_')) throw error;
            throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge directory cannot be read.', error);
        } finally {
            await handle?.close?.().catch?.(() => {});
        }
        return candidates.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
    }

    async validateDirectory() {
        let stats;
        try {
            stats = await this.filesystem.lstat(this.config.directory);
        } catch (error) {
            throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge directory does not exist or cannot be accessed.', error);
        }
        if (!stats.isDirectory() || stats.isSymbolicLink()) {
            throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge path must be a real directory.');
        }
        return path.resolve(this.config.directory);
    }

    isEligibleEntry(entry) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink() || !entry.isFile()) return false;
        const lowerName = entry.name.toLowerCase();
        if (EXCLUDED_FILENAMES.has(lowerName) || lowerName.includes('.example.')) return false;
        return SUPPORTED_EXTENSIONS.has(path.extname(lowerName));
    }

    safePath(directory, filename) {
        const root = path.resolve(directory);
        const resolved = path.resolve(root, filename);
        const relative = path.relative(root, resolved);
        if (relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
            throw knowledgeError('KNOWLEDGE_SECURITY_ERROR', 'Knowledge document path is invalid.');
        }
        return resolved;
    }

    async readDocument(filePath, filename) {
        let handle;
        try {
            handle = await this.filesystem.open(filePath, 'r');
            const stats = await handle.stat();
            if (!stats.isFile()) throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge entry is not a regular file.');

            const maxBytes = this.config.maxFileChars * 4 + 3;
            if (stats.size > maxBytes) {
                throw knowledgeError('KNOWLEDGE_LIMIT_ERROR', 'Knowledge document exceeds the configured byte limit.');
            }

            const buffer = Buffer.allocUnsafe(maxBytes + 1);
            const result = await handle.read(buffer, 0, buffer.length, 0);
            if (result.bytesRead > maxBytes) {
                throw knowledgeError('KNOWLEDGE_LIMIT_ERROR', 'Knowledge document exceeds the configured byte limit.');
            }

            let content;
            try {
                content = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, result.bytesRead));
            } catch (error) {
                throw knowledgeError('KNOWLEDGE_CONTENT_ERROR', 'Knowledge document is not valid UTF-8.', error);
            }
            if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
            content = content.replace(/\r\n?/g, '\n');
            if (content.includes('\0')) {
                throw knowledgeError('KNOWLEDGE_CONTENT_ERROR', 'Knowledge document contains binary content.');
            }
            if (content.trim().length === 0) return null;

            if (path.extname(filename).toLowerCase() === '.json') {
                try {
                    JSON.parse(content);
                } catch (error) {
                    throw knowledgeError('KNOWLEDGE_CONTENT_ERROR', 'Knowledge JSON document is invalid.', error);
                }
            }
            return content;
        } catch (error) {
            if (error?.code?.startsWith('KNOWLEDGE_')) throw error;
            throw knowledgeError('KNOWLEDGE_INITIALIZATION_ERROR', 'Knowledge document cannot be read.', error);
        } finally {
            if (handle) await handle.close().catch(() => {});
        }
    }
}

module.exports = {
    SUPPORTED_EXTENSIONS,
    KnowledgeLoader
};
