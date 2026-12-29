// Runtime field maps and their built-in fallback (§5.6).
import { assignmentFields, propertyKey, resourceFields, taskFields, } from "./generated/index.js";
import { nativeKey, sharedSlot } from "./keys.js";
import { u16, u32 } from "./scalars.js";
const PROPS_STREAM = "   114/Props";
const DESCRIPTOR_WIDTH = 28;
export const TASK = {
    label: "task",
    storage: "   114/TBkndTask",
    fieldMapKeys: ["TASK_FIELD_MAP", "TASK_FIELD_MAP2"],
    fieldClass: 0x0b40,
    fallback: taskFields,
    reference: (id) => ({ task: id }),
};
export const RESOURCE = {
    label: "resource",
    storage: "   114/TBkndRsc",
    fieldMapKeys: ["RESOURCE_FIELD_MAP", "RESOURCE_FIELD_MAP2"],
    fieldClass: 0x0c40,
    fallback: resourceFields,
    reference: (id) => ({ resource: id }),
};
export const ASSIGNMENT = {
    label: "assignment",
    storage: "   114/TBkndAssn",
    fieldMapKeys: ["ASSIGNMENT_FIELD_MAP", "ASSIGNMENT_FIELD_MAP2"],
    fieldClass: 0x0f40,
    fallback: assignmentFields,
    reference: (id) => ({ assignment: id }),
};
const KNOWN_CATEGORIES = new Set([0x02, 0x03, 0x05, 0x08, 0x0b, 0x13, 0x1d, 0x48, 0x64, 0x65, 0x66]);
export class FieldMap {
    fields;
    fallback;
    malformed;
    unknown;
    opaqueMetadata;
    names = new Map();
    /**
     * Position of each descriptor in the stored map, by field ID. A field's
     * metadata bit is at its position (§8.3). Empty for the compiled map.
     */
    positions = new Map();
    constructor(fields, fallback, 
    /** `[offset in Props, field id]` of each unusable descriptor. */
    malformed, unknown, 
    /** `[category, occurrences]` of metadata without a placement rule. */
    opaqueMetadata) {
        this.fields = fields;
        this.fallback = fallback;
        this.malformed = malformed;
        this.unknown = unknown;
        this.opaqueMetadata = opaqueMetadata;
        // A repeated name resolves to its last descriptor.
        for (const field of fields)
            this.names.set(field.name, field);
    }
    static forEntity(props, entity) {
        const mapKey = entity.fieldMapKeys.map(propertyKey).find((key) => props.get(key) !== undefined);
        const bytes = mapKey === undefined ? undefined : props.get(mapKey);
        if (mapKey === undefined || !bytes)
            return FieldMap.compiled(entity, [], []);
        const payloadOffset = props.offset(mapKey) ?? 0;
        if (bytes.length < DESCRIPTOR_WIDTH || bytes.length % DESCRIPTOR_WIDTH !== 0) {
            return FieldMap.compiled(entity, [], []);
        }
        const known = entity.fallback().byId;
        const fields = [];
        let block = 0;
        let previousOffset;
        const malformed = [];
        const unknown = [];
        const opaqueMetadata = [];
        const positions = new Map();
        for (let index = 0; index * DESCRIPTOR_WIDTH < bytes.length; index += 1) {
            const at = index * DESCRIPTOR_WIDTH;
            const offset = u16(bytes, at + 4);
            const id = u32(bytes, at + 12);
            if (!positions.has(id))
                positions.set(id, index);
            if (id >>> 16 !== entity.fieldClass)
                continue;
            const category = u16(bytes, at + 20);
            if (!KNOWN_CATEGORIES.has(category)) {
                malformed.push([payloadOffset + at, id]);
                continue;
            }
            if (category === 0x0b || category === 0x64) {
                const existing = opaqueMetadata.find((entry) => entry[0] === category);
                if (existing)
                    existing[1] += 1;
                else
                    opaqueMetadata.push([category, 1]);
                continue;
            }
            const descriptor = known.get(id);
            if (!descriptor)
                unknown.push(id);
            const sizeHint = u16(bytes, at + 22);
            let fieldBlock;
            let fieldAt;
            if (offset === 0xffff) {
                fieldBlock = -1;
                fieldAt = id & 0xffff;
            }
            else {
                // Offsets ascend within a block; a drop starts the secondary block.
                if (previousOffset !== undefined && offset < previousOffset)
                    block = 1;
                previousOffset = offset;
                fieldBlock = block;
                fieldAt = offset;
            }
            const dataType = descriptor?.dataType ?? "BINARY";
            fields.push(field(descriptor?.name ?? `UNKNOWN_${id.toString(16).toUpperCase().padStart(8, "0")}`, dataType, descriptor?.unitsField, id, fieldBlock, fieldAt, sizeHint > 0 ? sizeHint : descriptor ? width(dataType) : 1));
        }
        const map = fields.length === 0
            ? FieldMap.compiled(entity, malformed, opaqueMetadata)
            : new FieldMap(fields, false, malformed, unknown, opaqueMetadata);
        map.positions = positions;
        return map;
    }
    /** The built-in fallback map, used when the file's own map is absent or unusable. */
    static compiled(entity, malformed, opaqueMetadata) {
        const fields = entity
            .fallback()
            .fields.map((entry) => field(entry.name, entry.dataType, entry.unitsField, entry.id, entry.block, entry.at, width(entry.dataType)));
        return new FieldMap(fields, true, malformed, [], opaqueMetadata);
    }
    get(name) {
        return this.names.get(name);
    }
    /**
     * The position of field `id` among the stored descriptors, which is the
     * index of its bit in a metadata row's bitmap.
     */
    position(id) {
        return this.positions.get(id);
    }
    /** The widest extent any field of a fixed block reaches. */
    maximum(block) {
        let maximum = 0;
        for (const field of this.fields) {
            if (field.block === block)
                maximum = Math.max(maximum, field.at + field.width);
        }
        return maximum;
    }
    /**
     * Reports how the map was built: the fallback, malformed descriptors, and,
     * when unknown fields are preserved, the unknown fields and the metadata
     * categories that carry no placement rule.
     */
    report(entity, preserveUnknownFields, diagnostics) {
        const label = entity.label;
        if (this.fallback) {
            diagnostics.simple("warning", "fallback_field_map", PROPS_STREAM, `${label} runtime field map is absent or unusable; the built-in fallback field map is used`);
        }
        for (const [offset, id] of this.malformed) {
            diagnostics.push({
                severity: "error",
                code: "malformed_descriptor",
                stream: PROPS_STREAM,
                offset,
                field: nativeKey(id),
                message: `${label} field-map descriptor has an unknown storage category`,
            });
        }
        if (!preserveUnknownFields)
            return;
        for (const id of this.unknown) {
            diagnostics.push({
                severity: "warning",
                code: "unknown_field",
                stream: PROPS_STREAM,
                field: nativeKey(id),
                message: `unknown ${label} field retained as binary content`,
            });
        }
        for (const [category, occurrences] of this.opaqueMetadata) {
            const code = category.toString(16).toUpperCase().padStart(2, "0");
            diagnostics.push({
                severity: "info",
                code: "opaque_content",
                stream: PROPS_STREAM,
                occurrences,
                message: `${label} field-map metadata category 0x${code} is recognized but its descriptor placement rule is not established`,
            });
        }
    }
}
function field(name, dataType, unitsField, id, block, at, fieldWidth) {
    const slot = sharedSlot(name);
    return {
        name,
        dataType,
        unitsField,
        id,
        block,
        at,
        width: fieldWidth,
        key: slot?.key ?? nativeKey(id),
        native: slot === undefined,
        flag: slot?.flag ?? false,
    };
}
const TWO_BYTE_TYPES = new Set([
    "SHORT",
    "BOOLEAN",
    "CONSTRAINT",
    "PERCENTAGE",
    "PRIORITY",
    "TASK_TYPE",
    "TIME_UNITS",
    "ACCRUE",
    "EARNED_VALUE_METHOD",
    "RATE_UNITS",
    "WORK_UNITS",
    "WORKGROUP",
    "BOOKING_TYPE",
    "RESOURCE_REQUEST_TYPE",
]);
const FOUR_BYTE_TYPES = new Set(["INTEGER", "DATE", "DURATION"]);
const EIGHT_BYTE_TYPES = new Set(["NUMERIC", "WORK", "CURRENCY", "RATE", "UNITS"]);
/** The fixed width a data type occupies when its descriptor gives no size. */
export function width(dataType) {
    if (TWO_BYTE_TYPES.has(dataType))
        return 2;
    if (FOUR_BYTE_TYPES.has(dataType))
        return 4;
    if (EIGHT_BYTE_TYPES.has(dataType))
        return 8;
    return dataType === "GUID" ? 16 : 1;
}
