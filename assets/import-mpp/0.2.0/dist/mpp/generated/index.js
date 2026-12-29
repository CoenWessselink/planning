import { ASSIGNMENT_ROWS, DATA_TYPES, PROPERTY_KEYS, RESOURCE_ROWS, TASK_ROWS, VARIABLE_SUBSTITUTIONS, } from "./appendices.js";
export { PROPERTY_KEYS, VARIABLE_SUBSTITUTIONS };
function registry(rows) {
    let cached;
    return () => {
        if (!cached) {
            const fields = rows.map(([name, type, id, kind, at, unitsField]) => ({
                name,
                dataType: DATA_TYPES[type],
                unitsField,
                id,
                block: kind === 2 ? -1 : kind,
                at,
            }));
            const byId = new Map();
            for (const field of fields) {
                if (!byId.has(field.id))
                    byId.set(field.id, field);
            }
            cached = { fields, byId };
        }
        return cached;
    };
}
// Expanded on first use: the tables are large and a caller may never read.
export const taskFields = registry(TASK_ROWS);
export const resourceFields = registry(RESOURCE_ROWS);
export const assignmentFields = registry(ASSIGNMENT_ROWS);
/** The decimal `Props` key of a named property. */
export function propertyKey(name) {
    const key = PROPERTY_KEYS[name];
    if (key === undefined)
        throw new Error(`unknown generated property key ${name}`);
    return key;
}
const KNOWN_PROPERTY_KEYS = new Set(Object.values(PROPERTY_KEYS));
export function isKnownPropertyKey(key) {
    return KNOWN_PROPERTY_KEYS.has(key);
}
