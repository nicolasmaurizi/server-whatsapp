const { MessageDeduplication } = require('./message-deduplication');

describe('MessageDeduplication', () => {
    test('claims once, expires entries, and remains bounded', () => {
        let now = 1000;
        const dedup = new MessageDeduplication({ ttlMs: 100, maxEntries: 2, clock: () => now });

        expect(dedup.claim('one')).toBe(true);
        expect(dedup.claim('one')).toBe(false);
        expect(dedup.claim('two')).toBe(true);
        expect(dedup.claim('three')).toBe(false);
        expect(dedup.size()).toBe(2);
        now = 1101;
        expect(dedup.claim('three')).toBe(true);
        expect(dedup.size()).toBe(1);
    });
});
