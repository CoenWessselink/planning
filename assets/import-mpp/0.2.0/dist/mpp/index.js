// The MPP14 reader: container, identity, protection, then the entity tables
// in assembly order (§17).
import { Diagnostics } from "../diagnostics.js";
import { Failure, malformed, notAContainer, passwordProtected, unsupportedFormat, } from "../error.js";
import { readAssignments } from "./assignment.js";
import { readCalendars } from "./calendar.js";
import { CfbContainer, hasSignature } from "./cfb.js";
import * as compobj from "./compobj.js";
import { documentSummary, summary } from "./document.js";
import { isSharedKey } from "./keys.js";
import { populateProject, Props, resolveProjectCalendar, } from "./props.js";
import { readRelations } from "./relation.js";
import { readResources } from "./resource.js";
import { compact, decodeMask, optionalStream } from "./shared.js";
import { readTasks } from "./task.js";
const COMPOBJ = "\u0001CompObj";
const ROOT_PROPS = "Props14";
const PROJECT_PROPS = "   114/Props";
const PASSWORD_FLAGS = 893_386_752;
const PROTECTION_PASSWORD_HASH = 893_386_756;
const ENCRYPTION_CODE = 893_386_759;
export function detect(bytes) {
    if (!hasSignature(bytes))
        return undefined;
    const container = CfbContainer.open(bytes);
    if (container instanceof Failure)
        return undefined;
    const stream = container.stream(COMPOBJ);
    if (stream === undefined || stream instanceof Failure)
        return undefined;
    return compobj.parse(stream)?.format === undefined ? undefined : "mpp14";
}
export function read(bytes, options) {
    if (!hasSignature(bytes))
        throw notAContainer();
    const container = CfbContainer.open(bytes);
    if (container instanceof Failure)
        throw malformed(container.message);
    return readContainer(container, options);
}
/** Decodes an opened container; separate from `read` so tests can supply one. */
export function readContainer(container, options) {
    const compobjBytes = optionalStream(container, COMPOBJ);
    const identity = compobjBytes && compobj.parse(compobjBytes);
    if (!identity)
        throw unsupportedFormat();
    if (identity.format === undefined)
        throw unsupportedFormat(identity.formatIdentity);
    const producer = compact({
        application: identity.application,
        version: identity.version,
    });
    const rootPropsBytes = optionalStream(container, ROOT_PROPS);
    const rootProps = rootPropsBytes && Props.parse(rootPropsBytes);
    if (rootProps instanceof Failure)
        throw malformed(rootProps.message, ROOT_PROPS);
    const [protection, xorMask] = protectionOf(rootProps);
    const diagnostics = new Diagnostics();
    if (xorMask !== 0) {
        diagnostics.simple("warning", "unverified_layout", "   114", "legacy stream obfuscation has no fixture coverage and is decoded only on established wrapped streams");
    }
    const projectPropsBytes = optionalStream(container, PROJECT_PROPS);
    if (!projectPropsBytes) {
        throw malformed("mandatory project properties stream is absent", PROJECT_PROPS);
    }
    const projectProps = Props.parse(decodeMask(projectPropsBytes, xorMask));
    if (projectProps instanceof Failure)
        throw malformed(projectProps.message, PROJECT_PROPS);
    const properties = populateProject(projectProps, options.preserveUnknownFields, diagnostics);
    if (options.documentMetadata)
        readDocumentMetadata(container, properties, diagnostics);
    // §17 assembly order: a resource resolves its calendar, a relation is
    // validated against the task set, and an assignment against both the
    // task and resource sets, so each depends on an earlier table.
    const calendars = readCalendars(container, projectProps, producer, xorMask, diagnostics);
    resolveProjectCalendar(projectProps, calendars, properties, diagnostics);
    const resources = readResources(container, projectProps, calendars.map((calendar) => ({ id: calendar.id, resource: calendar.resource })), producer, xorMask, options, diagnostics);
    const tasks = readTasks(container, projectProps, producer, xorMask, options, diagnostics);
    const relations = readRelations(container, tasks, producer, xorMask, diagnostics);
    const assignments = readAssignments(container, projectProps, tasks, resources, xorMask, options, diagnostics);
    // The catalog lists every shared slot a task uses, in first-seen order.
    const customKeys = new Set();
    for (const task of tasks) {
        for (const key in task.extended) {
            if (isSharedKey(key))
                customKeys.add(key);
        }
    }
    const definitions = [...customKeys].map((key) => ({ key }));
    return {
        source: { format: "mpp14", producer, protection },
        project: {
            properties: compact(properties),
            calendars,
            resources,
            tasks,
            assignments,
            relations,
            custom_fields: { definitions },
        },
        diagnostics: diagnostics.finish(),
    };
}
/**
 * Overlays the standard OLE document properties on the MPP-native fallback
 * values. A value replaces the fallback only when it is non-empty.
 */
function readDocumentMetadata(container, target, diagnostics) {
    for (const [path, parse] of [
        ["\u0005SummaryInformation", summary],
        ["\u0005DocumentSummaryInformation", documentSummary],
    ]) {
        const bytes = optionalStream(container, path);
        if (!bytes)
            continue;
        const metadata = parse(bytes);
        if (metadata instanceof Failure) {
            diagnostics.simple("warning", "record_truncated", path, `standard document metadata was not decoded: ${metadata.message}`);
            continue;
        }
        for (const name of ["title", "subject", "author", "manager", "company"]) {
            const value = metadata[name];
            if (value)
                target[name] = value;
        }
    }
}
function protectionOf(props) {
    if (!props)
        return ["none", 0];
    const flags = props.getI16(PASSWORD_FLAGS) ?? 0;
    const hash = props.get(PROTECTION_PASSWORD_HASH);
    if ((flags & 1) !== 0 && hash !== undefined && hash.length > 0)
        throw passwordProtected();
    const code = (props.getI16(ENCRYPTION_CODE) ?? 0) & 0xff;
    const mask = code === 0 ? 0 : 0xff - code;
    if ((flags & 1) !== 0)
        return ["read_protected", mask];
    if ((flags & 2) !== 0)
        return ["write_reserved", mask];
    return [mask !== 0 ? "legacy" : "none", mask];
}
