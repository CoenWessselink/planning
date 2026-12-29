// Fixed and variable table primitives (§5).
import { Failure } from "../error.js";
import { i32, u16, u32 } from "./scalars.js";
const MAGIC = 0xfadf_adba;
const FIXED_HEADER = 16;
const VAR_HEADER = 24;
const VAR_ENTRY = 12;
/** The metadata rows that address the records of a fixed-data stream. */
export class FixedMeta {
    bytes;
    rowWidth;
    declaredCount;
    rowCount;
    constructor(bytes, rowWidth, declaredCount, 
    /** The physical row count, which the declared count does not bound. */
    rowCount) {
        this.bytes = bytes;
        this.rowWidth = rowWidth;
        this.declaredCount = declaredCount;
        this.rowCount = rowCount;
    }
    static parse(bytes, rowWidth) {
        if (bytes.length < FIXED_HEADER || rowWidth === 0) {
            return new Failure("fixed metadata header is truncated");
        }
        if (u32(bytes, 0) !== MAGIC)
            return new Failure("fixed metadata magic is invalid");
        return new FixedMeta(bytes, rowWidth, u32(bytes, 8), Math.floor((bytes.length - FIXED_HEADER) / rowWidth));
    }
    row(index) {
        if (index < 0 || index >= this.rowCount)
            return undefined;
        const start = FIXED_HEADER + index * this.rowWidth;
        return this.bytes.subarray(start, start + this.rowWidth);
    }
    /** The offset of a row's record within the data stream. */
    offset(index) {
        const row = this.row(index);
        return row && u32(row, 4);
    }
}
/** The record a metadata row addresses, cut at the next row or at `maximum`. */
export function fixedRecord(data, meta, index, maximum) {
    const start = meta.offset(index);
    if (start === undefined || start > data.length)
        return undefined;
    const next = meta.offset(index + 1) ?? data.length;
    const extent = next > start ? next - start : maximum;
    const end = Math.min(start + Math.min(extent, maximum), data.length);
    return data.subarray(start, end);
}
/** A variable payload that is addressed but does not fit its data stream. */
export class Truncated {
    offset;
    constructor(offset) {
        this.offset = offset;
    }
}
/** The index of variable payloads by owner and payload type. */
export class VarMeta {
    entries;
    declaredSize;
    declaredCount;
    constructor(entries, declaredSize, declaredCount) {
        this.entries = entries;
        this.declaredSize = declaredSize;
        this.declaredCount = declaredCount;
    }
    static parse(bytes) {
        if (bytes.length < VAR_HEADER)
            return new Failure("variable metadata header is truncated");
        const magic = u32(bytes, 0);
        if (magic !== 0 && magic !== MAGIC)
            return new Failure("variable metadata magic is invalid");
        const declaredCount = u32(bytes, 8);
        const declaredSize = u32(bytes, 20);
        // The declared count cannot drive the loop past the physical stream.
        const count = Math.min(declaredCount, Math.floor((bytes.length - VAR_HEADER) / VAR_ENTRY));
        const entries = new Map();
        for (let index = 0; index < count; index += 1) {
            const at = VAR_HEADER + index * VAR_ENTRY;
            const owner = i32(bytes, at);
            let keys = entries.get(owner);
            if (!keys)
                entries.set(owner, (keys = new Map()));
            // A repeated (owner, key) keeps the last entry.
            keys.set(u16(bytes, at + 8), u32(bytes, at + 4));
        }
        return new VarMeta(entries, declaredSize, declaredCount);
    }
    /** The payload, `undefined` when absent or truncated. */
    payload(data, owner, key) {
        const state = this.payloadState(data, owner, key);
        return state instanceof Truncated ? undefined : state;
    }
    payloadState(data, owner, key) {
        const offset = this.entries.get(owner)?.get(key);
        if (offset === undefined)
            return undefined;
        const length = u32(data, offset);
        if (length === undefined)
            return new Truncated(offset);
        const start = offset + 4;
        if (start + length > data.length)
            return new Truncated(offset);
        return data.subarray(start, start + length);
    }
    /** The distinct payload types stored for one owner, in ascending order. */
    keys(owner) {
        const keys = this.entries.get(owner);
        return keys ? [...keys.keys()].sort((a, b) => a - b) : [];
    }
    containsOwner(owner) {
        return this.entries.has(owner);
    }
}
