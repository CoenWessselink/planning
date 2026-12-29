const MAX_OCCURRENCES = 0xffff_ffff;
/**
 * Collects diagnostics, aggregating repeats by `(code, stream, field,
 * message)`: the first occurrence supplies `offset` and `entity`, and
 * `occurrences` counts how often the condition was met.
 */
export class Diagnostics {
    items = [];
    index = new Map();
    push(input) {
        const occurrences = input.occurrences ?? 1;
        const part = (value) => (value === undefined ? "-" : `+${value}`);
        const identity = `${input.code}\u0000${part(input.stream)}\u0000${part(input.field)}\u0000${input.message}`;
        const existing = this.index.get(identity);
        if (existing) {
            existing.occurrences = Math.min(existing.occurrences + occurrences, MAX_OCCURRENCES);
            return;
        }
        // Built in the specified key order, with absent fields left out.
        const diagnostic = { severity: input.severity, code: input.code };
        if (input.stream !== undefined)
            diagnostic.stream = input.stream;
        if (input.offset !== undefined)
            diagnostic.offset = input.offset;
        if (input.entity !== undefined)
            diagnostic.entity = input.entity;
        if (input.field !== undefined)
            diagnostic.field = input.field;
        diagnostic.occurrences = occurrences;
        diagnostic.message = input.message;
        this.index.set(identity, diagnostic);
        this.items.push(diagnostic);
    }
    simple(severity, code, stream, message) {
        this.push({ severity, code, stream, message });
    }
    finish() {
        return this.items;
    }
}
