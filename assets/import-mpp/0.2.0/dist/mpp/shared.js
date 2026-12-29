// Helpers shared by the entity readers.
import { Failure, malformed } from "../error.js";
import { copy } from "./scalars.js";
/**
 * Finishes a draft: a new object with the same key order and every absent
 * (`undefined`) property left out, so absence is a missing key.
 */
export function compact(draft) {
    const result = {};
    for (const [key, value] of Object.entries(draft)) {
        if (value !== undefined)
            result[key] = value;
    }
    return result;
}
/** Reads an optional stream; damage to the container itself fails the read. */
export function optionalStream(container, path) {
    const bytes = container.stream(path);
    if (bytes instanceof Failure)
        throw malformed(bytes.message, path);
    return bytes;
}
/** Undoes the legacy single-byte stream obfuscation, in place. */
export function decodeMask(bytes, mask) {
    if (mask !== 0) {
        for (let index = 0; index < bytes.length; index += 1)
            bytes[index] = bytes[index] ^ mask;
    }
    return bytes;
}
export function notes(raw) {
    return raw && { raw: copy(raw) };
}
/** Narrows a `Result`, handing a failure's message to `recover`. */
export function orElse(result, recover) {
    return result instanceof Failure ? recover(result.message) : result;
}
