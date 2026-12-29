// What the three entry points share: the input type, the read options and
// the byte view. It imports neither reader, so each entry bundles only the
// reader it calls.
/**
 * A plain `Uint8Array` over the caller's bytes, whatever view they arrived
 * in. Throws `TypeError` for anything that is not bytes; each entry handles
 * a string before it calls this.
 */
export function view(bytes) {
    if (bytes instanceof ArrayBuffer)
        return new Uint8Array(bytes);
    if (ArrayBuffer.isView(bytes)) {
        // A subclass such as `Buffer` redefines `slice`; re-wrap it.
        return bytes.constructor === Uint8Array
            ? bytes
            : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    throw new TypeError("expected a Uint8Array or an ArrayBuffer");
}
