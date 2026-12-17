class MessageDeduplication {
    constructor({ ttlMs, maxEntries, clock = () => Date.now() }) {
        this.ttlMs = ttlMs;
        this.maxEntries = maxEntries;
        this.clock = clock;
        this.entries = new Map();
    }

    claim(messageId, now = this.clock()) {
        if (typeof messageId !== 'string' || messageId.length === 0) return false;
        this.cleanup(now);
        const existing = this.entries.get(messageId);
        if (existing && existing > now) return false;
        if (this.entries.size >= this.maxEntries) return false;
        this.entries.set(messageId, now + this.ttlMs);
        return true;
    }

    cleanup(now = this.clock()) {
        for (const [messageId, expiresAt] of this.entries) {
            if (expiresAt <= now) this.entries.delete(messageId);
        }
    }

    size() {
        return this.entries.size;
    }
}

module.exports = { MessageDeduplication };
