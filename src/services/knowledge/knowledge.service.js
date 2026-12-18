const { KnowledgeLoader } = require('./knowledge.loader');

class KnowledgeService {
    constructor({ config, loader, logger = console, timer = globalThis } = {}) {
        if (!config) throw new TypeError('KnowledgeService requires configuration.');
        this.config = config;
        this.loader = loader || new KnowledgeLoader(config);
        this.logger = logger;
        this.timer = timer;
        this.documents = Object.freeze([]);
        this.fingerprint = null;
        this.signature = null;
        this.metadata = Object.freeze({
            enabled: config.enabled,
            hotReloadEnabled: Boolean(config.hotReloadEnabled),
            available: false,
            documentCount: 0,
            totalCharacters: 0,
            snapshotVersion: 0,
            lastSuccessfulReloadAt: null,
            lastReloadStatus: 'not_initialized'
        });
        this.initializationPromise = null;
        this.reloadPromise = null;
        this.reloadTimer = null;
        this.stopping = false;
        this.lastFailureCode = null;
    }

    initialize() {
        if (!this.config.enabled) return undefined;
        if (!this.initializationPromise) {
            this.stopping = false;
            this.initializationPromise = this.loadStableSnapshot().then(snapshot => {
                this.publish(snapshot);
                if (this.config.hotReloadEnabled) this.startHotReload();
                return this.metadata;
            });
        }
        return this.initializationPromise;
    }

    async loadStableSnapshot() {
        const before = await this.loader.getFingerprint?.();
        const snapshot = await this.loader.load();
        const after = await this.loader.getFingerprint?.();
        if (before !== undefined && after !== undefined && before !== after) {
            const error = new Error('Knowledge files changed while loading.');
            error.code = 'KNOWLEDGE_UNSTABLE_ERROR';
            throw error;
        }
        return {
            ...snapshot,
            fingerprint: after ?? before ?? null,
            signature: this.snapshotSignature(snapshot)
        };
    }

    startHotReload() {
        if (!this.config.hotReloadEnabled || !this.isAvailable() || this.stopping || this.reloadTimer) return false;
        this.logger.info?.('Local knowledge hot reload enabled');
        this.scheduleNextReload();
        return true;
    }

    scheduleNextReload() {
        if (!this.config.hotReloadEnabled || this.stopping || this.reloadTimer) return;
        this.reloadTimer = this.timer.setTimeout(() => {
            this.reloadTimer = null;
            this.reloadNow().finally(() => this.scheduleNextReload());
        }, this.config.reloadIntervalMs);
        this.reloadTimer?.unref?.();
    }

    reloadNow() {
        if (!this.config.hotReloadEnabled || this.stopping || this.reloadPromise) {
            return this.reloadPromise || Promise.resolve(false);
        }

        this.reloadPromise = this.performReload()
            .catch(error => {
                this.recordFailure(error);
                return false;
            })
            .finally(() => {
                this.reloadPromise = null;
            });
        return this.reloadPromise;
    }

    async performReload() {
        const currentFingerprint = await this.loader.getFingerprint();
        if (currentFingerprint === this.fingerprint) return false;

        const candidate = await this.loadStableSnapshot();
        if (this.stopping) return false;
        if (candidate.signature === this.signature) {
            this.fingerprint = candidate.fingerprint;
            return false;
        }

        this.publish(candidate);
        this.logger.info?.('Knowledge hot reload applied', {
            documentCount: this.metadata.documentCount,
            totalCharacters: this.metadata.totalCharacters,
            snapshotVersion: this.metadata.snapshotVersion
        });
        if (this.lastFailureCode) {
            this.logger.info?.('Knowledge hot reload recovered');
            this.lastFailureCode = null;
        }
        return true;
    }

    publish(snapshot) {
        this.documents = Object.freeze(snapshot.documents.map(document => Object.freeze({ ...document })));
        this.fingerprint = snapshot.fingerprint ?? this.fingerprint;
        this.signature = snapshot.signature || this.snapshotSignature(snapshot);
        this.metadata = Object.freeze({
            enabled: true,
            hotReloadEnabled: Boolean(this.config.hotReloadEnabled),
            available: true,
            documentCount: this.documents.length,
            totalCharacters: snapshot.totalCharacters,
            snapshotVersion: this.metadata.snapshotVersion + 1,
            lastSuccessfulReloadAt: new Date().toISOString(),
            lastReloadStatus: 'success'
        });
    }

    recordFailure(error) {
        const code = error?.code || 'KNOWLEDGE_RELOAD_ERROR';
        this.metadata = Object.freeze({
            ...this.metadata,
            lastReloadStatus: 'error'
        });
        if (this.lastFailureCode === code) return;
        this.lastFailureCode = code;
        this.logger.error?.('Knowledge hot reload rejected', { code });
    }

    stopHotReload() {
        this.stopping = true;
        if (this.reloadTimer) {
            this.timer.clearTimeout(this.reloadTimer);
            this.reloadTimer = null;
        }
        return this.reloadPromise || Promise.resolve();
    }

    async shutdown() {
        await this.stopHotReload();
    }

    snapshotSignature(snapshot) {
        return JSON.stringify(snapshot.documents.map(document => ({
            filename: document.filename,
            content: document.content
        })));
    }

    isEnabled() {
        return this.config.enabled;
    }

    isAvailable() {
        return this.metadata.available;
    }

    getDocuments() {
        return this.documents;
    }

    getSnapshot() {
        return Object.freeze({
            enabled: this.isEnabled(),
            available: this.isAvailable(),
            documents: this.documents
        });
    }

    getMetadata() {
        return this.metadata;
    }
}

module.exports = { KnowledgeService };
