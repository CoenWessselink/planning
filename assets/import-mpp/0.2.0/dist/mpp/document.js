// Standard OLE document metadata: the `\u0005SummaryInformation` and
// `\u0005DocumentSummaryInformation` property sets, [MS-OLEPS].
import { Failure } from "../error.js";
import { u16, u32, utf16All } from "./scalars.js";
const VT_I2 = 2;
const VT_LPSTR = 30;
const VT_LPWSTR = 31;
/** Title, subject and author from `\u0005SummaryInformation`. */
export function summary(bytes) {
    return texts(bytes, { title: 2, subject: 3, author: 4 });
}
/** Manager and company from `\u0005DocumentSummaryInformation`. */
export function documentSummary(bytes) {
    return texts(bytes, { manager: 14, company: 15 });
}
function texts(bytes, ids) {
    const properties = PropertySet.parse(bytes);
    if (properties instanceof Failure)
        return properties;
    const metadata = {};
    for (const [name, id] of Object.entries(ids)) {
        const value = properties.text(id);
        if (value instanceof Failure)
            return value;
        metadata[name] = value;
    }
    return metadata;
}
class PropertySet {
    bytes;
    sectionEnd;
    offsets;
    codePage;
    constructor(bytes, sectionEnd, offsets, codePage) {
        this.bytes = bytes;
        this.sectionEnd = sectionEnd;
        this.offsets = offsets;
        this.codePage = codePage;
    }
    static parse(bytes) {
        if (u16(bytes, 0) !== 0xfffe || bytes.length < 48) {
            return new Failure("property-set header is invalid or truncated");
        }
        const sectionCount = u32(bytes, 24);
        if (sectionCount === 0)
            return new Failure("property set contains no sections");
        const descriptorsEnd = 28 + sectionCount * 20;
        if (descriptorsEnd > bytes.length) {
            return new Failure("property-set section descriptors are truncated");
        }
        const sectionStart = u32(bytes, 44);
        if (sectionStart < descriptorsEnd) {
            return new Failure("property-set section overlaps its descriptors");
        }
        const sectionSize = u32(bytes, sectionStart);
        if (sectionSize === undefined)
            return new Failure("property-set section header is truncated");
        const sectionEnd = sectionStart + sectionSize;
        if (sectionSize < 8 || sectionEnd > bytes.length) {
            return new Failure("property-set section exceeds its stream");
        }
        const count = u32(bytes, sectionStart + 4);
        if (count > Math.floor((sectionSize - 8) / 8)) {
            return new Failure("property-set property table is truncated");
        }
        const offsets = new Map();
        for (let index = 0; index < count; index += 1) {
            const at = sectionStart + 8 + index * 8;
            const absolute = sectionStart + u32(bytes, at + 4);
            if (absolute > sectionEnd - 4) {
                return new Failure("property-set property lies outside its section");
            }
            offsets.set(u32(bytes, at), absolute);
        }
        const codePageOffset = offsets.get(1);
        const codePage = codePageOffset !== undefined && u32(bytes, codePageOffset) === VT_I2
            ? (u16(bytes, codePageOffset + 4) ?? 1252)
            : 1252;
        return new PropertySet(bytes, sectionEnd, offsets, codePage);
    }
    /** A string property; `undefined` when absent or of another type. */
    text(id) {
        const offset = this.offsets.get(id);
        if (offset === undefined)
            return undefined;
        // Every offset was checked to leave room for the type word.
        const type = u32(this.bytes, offset);
        if (type !== VT_LPSTR && type !== VT_LPWSTR)
            return undefined;
        const count = u32(this.bytes, offset + 4);
        if (count === undefined)
            return new Failure(`document property ${id} has no string length`);
        const start = offset + 8;
        const end = start + (type === VT_LPWSTR ? count * 2 : count);
        if (end > this.sectionEnd)
            return new Failure(`document property ${id} exceeds its section`);
        // Trailing NULs are padding; an interior NUL is content.
        let raw = this.bytes.subarray(start, end);
        if (type === VT_LPWSTR) {
            let length = raw.length;
            while (length >= 2 && raw[length - 2] === 0 && raw[length - 1] === 0)
                length -= 2;
            return utf16All(raw.subarray(0, length));
        }
        let length = raw.length;
        while (length > 0 && raw[length - 1] === 0)
            length -= 1;
        raw = raw.subarray(0, length);
        return decodeCodePage(raw, this.codePage);
    }
}
const CODE_PAGES = {
    0: "windows-1252",
    874: "windows-874",
    932: "shift_jis",
    936: "gbk",
    949: "euc-kr",
    950: "big5",
    1250: "windows-1250",
    1251: "windows-1251",
    1252: "windows-1252",
    1253: "windows-1253",
    1254: "windows-1254",
    1255: "windows-1255",
    1256: "windows-1256",
    1257: "windows-1257",
    1258: "windows-1258",
    65001: "utf-8",
};
const startsWith = (bytes, ...prefix) => prefix.every((byte, index) => bytes[index] === byte);
/** Decodes legacy code-page text; an unknown code page is read as UTF-8. */
export function decodeCodePage(bytes, codePage) {
    if (codePage === 1200)
        return utf16All(bytes);
    let label = CODE_PAGES[codePage];
    if (label === undefined)
        return lossyUtf8(bytes);
    // A byte-order mark overrides the declared code page and is not content.
    if (startsWith(bytes, 0xef, 0xbb, 0xbf))
        label = "utf-8";
    else if (startsWith(bytes, 0xff, 0xfe))
        label = "utf-16le";
    else if (startsWith(bytes, 0xfe, 0xff))
        label = "utf-16be";
    try {
        return new TextDecoder(label).decode(bytes);
    }
    catch {
        // The runtime does not carry this encoding.
        return lossyUtf8(bytes);
    }
}
function lossyUtf8(bytes) {
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
}
