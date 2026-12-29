// Property bags and the project properties they carry (§6).
import { Failure } from "../error.js";
import { isKnownPropertyKey, propertyKey } from "./generated/index.js";
import { nativeKey } from "./keys.js";
import { compactTimestamp, copy, guid, i16, i32, u32, utf16 } from "./scalars.js";
const STREAM = "   114/Props";
/** The seven weekdays in the Sunday-first order the source files use. */
export const WEEK = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
];
export class Props {
    values;
    constructor(values) {
        this.values = values;
    }
    static empty() {
        return new Props(new Map());
    }
    static parse(bytes) {
        if (bytes.length < 16)
            return new Failure("property bag header is truncated");
        const values = new Map();
        let offset = 16;
        while (offset < bytes.length) {
            if (bytes.length - offset < 12)
                break;
            const length = u32(bytes, offset);
            const key = u32(bytes, offset + 4);
            if (length === 0)
                break;
            const start = offset + 12;
            const end = start + length;
            if (end > bytes.length)
                break;
            values.set(key, { bytes: bytes.subarray(start, end), offset: start });
            // Values are padded to an even length.
            offset = end + (length & 1);
        }
        return new Props(values);
    }
    get(key) {
        return this.values.get(key)?.bytes;
    }
    offset(key) {
        return this.values.get(key)?.offset;
    }
    getI16(key) {
        const bytes = this.get(key);
        return bytes && i16(bytes);
    }
    getI32(key) {
        const bytes = this.get(key);
        return bytes && i32(bytes);
    }
    /** Every key in ascending numeric order. */
    keys() {
        return [...this.values.keys()].sort((a, b) => a - b);
    }
}
export function populateProject(props, preserveUnknownFields, diagnostics) {
    const date = (name) => {
        const bytes = props.get(propertyKey(name));
        return bytes && compactTimestamp(bytes);
    };
    const guidBytes = props.get(propertyKey("GUID"));
    const weekStartKey = propertyKey("WEEK_START_DAY");
    const weekStartRaw = props.getI16(weekStartKey);
    const weekStart = weekStartRaw === undefined ? undefined : WEEK[weekStartRaw];
    if (weekStartRaw !== undefined && weekStart === undefined) {
        diagnostics.push({
            severity: "warning",
            code: "unknown_value",
            stream: STREAM,
            entity: "project",
            field: nativeKey(weekStartKey),
            message: "week start day is outside Sunday through Saturday",
        });
    }
    // §6: schedule-from is `1 - raw` (raw 1 schedules from the start) and
    // honor-constraints is the inverse of its stored Boolean.
    const scheduleFromKey = propertyKey("SCHEDULE_FROM");
    const scheduleFromRaw = props.getI16(scheduleFromKey);
    let scheduleFrom;
    if (scheduleFromRaw === 1)
        scheduleFrom = "start";
    else if (scheduleFromRaw === 0)
        scheduleFrom = "finish";
    else if (scheduleFromRaw !== undefined) {
        unknownValue(scheduleFromKey, "schedule-from code retained as a raw value", diagnostics);
        scheduleFrom = { unknown: scheduleFromRaw };
    }
    const honorRaw = props.getI16(propertyKey("HONOR_CONSTRAINTS"));
    const taskTypeKey = propertyKey("DEFAULT_TASK_TYPE");
    const taskTypeRaw = props.getI16(taskTypeKey);
    let defaultTaskType;
    if (taskTypeRaw !== undefined) {
        defaultTaskType = TASK_TYPES[taskTypeRaw];
        if (defaultTaskType === undefined) {
            unknownValue(taskTypeKey, "default task type code retained as a raw value", diagnostics);
            defaultTaskType = { unknown: taskTypeRaw };
        }
    }
    // Preserve currently unmodeled project properties in stable numeric order.
    // The project calendar name is consumed only once it resolves to a
    // calendar, in `resolveProjectCalendar`.
    const consumed = new Set([
        "GUID",
        "PROJECT_START_DATE",
        "PROJECT_FINISH_DATE",
        "MINUTES_PER_DAY",
        "MINUTES_PER_WEEK",
        "DAYS_PER_MONTH",
        "TITLE",
        "SUBJECT",
        "AUTHOR",
        "MANAGER",
        "COMPANY",
        "TASK_FIELD_MAP",
        "TASK_FIELD_MAP2",
        "ASSIGNMENT_FIELD_MAP",
        "ASSIGNMENT_FIELD_MAP2",
    ].map(propertyKey));
    if (weekStart !== undefined)
        consumed.add(weekStartKey);
    if (scheduleFrom !== undefined)
        consumed.add(scheduleFromKey);
    if (honorRaw !== undefined)
        consumed.add(propertyKey("HONOR_CONSTRAINTS"));
    if (defaultTaskType !== undefined)
        consumed.add(taskTypeKey);
    const extended = {};
    if (preserveUnknownFields) {
        for (const key of props.keys()) {
            if (consumed.has(key))
                continue;
            const field = nativeKey(key);
            extended[field] = { type: "binary", raw: copy(props.get(key)) };
            if (!isKnownPropertyKey(key)) {
                diagnostics.push({
                    severity: "warning",
                    code: "unknown_field",
                    stream: STREAM,
                    entity: "project",
                    field,
                    message: "unknown project property retained as binary content",
                });
            }
        }
    }
    const minutesPerDay = props.getI32(propertyKey("MINUTES_PER_DAY"));
    const minutesPerWeek = props.getI32(propertyKey("MINUTES_PER_WEEK"));
    const daysPerMonth = props.getI16(propertyKey("DAYS_PER_MONTH"));
    return {
        guid: guidBytes && guid(guidBytes),
        title: text(props, propertyKey("TITLE")),
        subject: text(props, propertyKey("SUBJECT")),
        author: text(props, propertyKey("AUTHOR")),
        manager: text(props, propertyKey("MANAGER")),
        company: text(props, propertyKey("COMPANY")),
        start: date("PROJECT_START_DATE"),
        finish: date("PROJECT_FINISH_DATE"),
        minutes_per_day: minutesPerDay,
        minutes_per_week: minutesPerWeek,
        days_per_month: daysPerMonth,
        calendar: undefined,
        week_start: weekStart,
        schedule_from: scheduleFrom,
        honor_constraints: honorRaw === undefined ? undefined : honorRaw === 0,
        default_task_type: defaultTaskType,
        extended,
    };
}
export const TASK_TYPES = ["fixed_units", "fixed_duration", "fixed_work"];
/**
 * Sets the project calendar from the stored calendar name (§6), which must
 * name exactly one base calendar: no base and no resource. A resolved name
 * leaves `extended`; an unresolved one stays there with a warning.
 */
export function resolveProjectCalendar(props, calendars, target, diagnostics) {
    const key = propertyKey("DEFAULT_CALENDAR_NAME");
    const name = text(props, key);
    if (name === undefined)
        return;
    const matches = calendars.filter((calendar) => calendar.base === undefined && calendar.resource === undefined && calendar.name === name);
    if (matches.length === 1) {
        target.calendar = matches[0].id;
        delete target.extended[nativeKey(key)];
        return;
    }
    diagnostics.push({
        severity: "warning",
        code: "unknown_value",
        stream: STREAM,
        entity: "project",
        field: nativeKey(key),
        message: matches.length === 0
            ? "project calendar name matches no base calendar"
            : "project calendar name matches several base calendars",
    });
}
function unknownValue(key, message, diagnostics) {
    diagnostics.push({
        severity: "warning",
        code: "unknown_value",
        stream: STREAM,
        entity: "project",
        field: nativeKey(key),
        message,
    });
}
function text(props, key) {
    const bytes = props.get(key);
    if (!bytes)
        return undefined;
    const value = utf16(bytes);
    return value === "" ? undefined : value;
}
