// Field keys: a shared custom slot (`"text3"`), a format-native identifier
// (`"mpp14:0x0B4000A4"`), or a source element (`"mspdi:FreeSlack"`).
// The prefix is the `FormatId` itself.
/** A format-native field identifier, such as `"mpp14:0x0B4000A4"`. */
export function nativeKey(id, format = "mpp14") {
    return `${format}:0x${id.toString(16).toUpperCase().padStart(8, "0")}`;
}
/** A source element with no base property, such as `"mspdi:FreeSlack"`. */
export function elementKey(format, name) {
    return `${format}:${name}`;
}
/**
 * Whether `key` is a shared custom slot (`"text3"`), Rust's
 * `FieldKey::Shared`, rather than a native or element key, which carry a
 * `"<format>:"` prefix.
 */
export function isSharedKey(key) {
    return !key.includes(":");
}
// Longer prefixes first, so `OUTLINE_CODE1` is not read as another kind.
const SHARED_SLOTS = [
    ["OUTLINE_CODE", "outline_code"],
    ["DURATION", "duration"],
    ["FINISH", "finish"],
    ["NUMBER", "number"],
    ["START", "start"],
    ["TEXT", "text"],
    ["COST", "cost"],
    ["DATE", "date"],
    ["FLAG", "flag"],
];
/** The shared custom slot a field name denotes, such as `TEXT3` → `text3`. */
export function sharedSlot(name) {
    for (const [prefix, kind] of SHARED_SLOTS) {
        if (!name.startsWith(prefix))
            continue;
        const digits = name.slice(prefix.length);
        if (!/^\+?[0-9]+$/.test(digits))
            continue;
        const index = Number(digits);
        if (index > 0 && index <= 0xffff)
            return { key: `${kind}${index}`, flag: kind === "flag", kind };
    }
    return undefined;
}
