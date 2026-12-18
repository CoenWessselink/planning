import '../../js/core/activity-details-model.js';
import '../../js/core/dayplanning_model.js';
import '../../js/core/planboard-work-model.js';
import { calculateProjectSources, ganttWorkdays } from './_gantt_sources.js';

export const MAX_JSON_BODY_BYTES = 64_000;
export const MAX_REVISION_BODY_BYTES = 1_250_000;
export const MAX_AUDIT_METADATA_BYTES = 16_000;
export const MAX_LOGO_DATA_URL_BYTES = 1_600_000;

export function byteLength(value) {
  return new TextEncoder().encode(String(value ?? "")).byteLength;
}

export function httpError(message, status = 400, code = "INVALID_REQUEST", details = null) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  if (details !== null) error.details = details;
  return error;
}

export function cleanString(value, { max = 255, min = 0, field = "waarde", allowEmpty = true, pattern = null } = {}) {
  const text = String(value ?? "").trim();
  if (!allowEmpty && !text) throw httpError(`${field} ontbreekt.`, 400, "FIELD_REQUIRED");
  if (text.length < min || text.length > max) throw httpError(`${field} heeft een ongeldige lengte.`, 400, "FIELD_LENGTH");
  if (pattern && text && !pattern.test(text)) throw httpError(`${field} heeft een ongeldig formaat.`, 400, "FIELD_FORMAT");
  return text;
}

export function normalizeEmail(value, field = "e-mailadres") {
  const email = cleanString(value, { max: 254, field, allowEmpty: false }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(`${field} is ongeldig.`, 400, "EMAIL_INVALID");
  return email;
}

export async function readTextBody(request, maxBytes = MAX_JSON_BODY_BYTES) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared && declared > maxBytes) throw httpError("Request is te groot.", 413, "PAYLOAD_TOO_LARGE");
  const text = await request.text();
  if (byteLength(text) > maxBytes) throw httpError("Request is te groot.", 413, "PAYLOAD_TOO_LARGE");
  return text;
}

export async function readJsonBody(request, maxBytes = MAX_JSON_BODY_BYTES) {
  const text = await readTextBody(request, maxBytes);
  if (!text) return {};
  try { return JSON.parse(text); }
  catch (_) { throw httpError("Ongeldige JSON-body.", 400, "JSON_INVALID"); }
}

function inspectValue(value, limits, depth, counter, seen) {
  if (depth > limits.maxDepth) throw httpError("JSON is te diep genest.", 400, "JSON_TOO_DEEP");
  counter.nodes += 1;
  if (counter.nodes > limits.maxNodes) throw httpError("JSON bevat te veel onderdelen.", 400, "JSON_TOO_COMPLEX");
  if (typeof value === "string" && value.length > limits.maxStringLength) throw httpError("JSON bevat een te lange tekstwaarde.", 400, "JSON_STRING_TOO_LONG");
  if (!value || typeof value !== "object") return;
  if (seen.has(value)) throw httpError("JSON bevat een circulaire structuur.", 400, "JSON_CIRCULAR");
  seen.add(value);
  if (Array.isArray(value) && value.length > limits.maxArrayLength) throw httpError("JSON bevat een te grote lijst.", 400, "JSON_ARRAY_TOO_LARGE");
  for (const child of (Array.isArray(value) ? value : Object.values(value))) inspectValue(child, limits, depth + 1, counter, seen);
  seen.delete(value);
}

export function assertJsonComplexity(value, overrides = {}) {
  const limits = {
    maxDepth: 40,
    maxNodes: 250_000,
    maxStringLength: MAX_LOGO_DATA_URL_BYTES,
    maxArrayLength: 100_000,
    ...overrides
  };
  inspectValue(value, limits, 0, { nodes: 0 }, new Set());
  return value;
}

export function safeMetadata(value) {
  const metadata = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  assertJsonComplexity(metadata, { maxDepth: 12, maxNodes: 2_000, maxStringLength: 4_000, maxArrayLength: 500 });
  const raw = JSON.stringify(metadata);
  if (byteLength(raw) > MAX_AUDIT_METADATA_BYTES) throw httpError("Auditmetadata is te groot.", 413, "AUDIT_METADATA_TOO_LARGE");
  return JSON.parse(raw);
}

export function normalizeSafeLogo(value, { rejectInvalid = true } = {}) {
  if (value == null || value === "") return null;
  const fail = message => {
    if (rejectInvalid) throw httpError(message, 400, "LOGO_INVALID");
    return null;
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("Logo heeft een ongeldig formaat.");
  const dataUrl = String(value.dataUrl || "");
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) return fail("Alleen PNG- en JPEG-logo's zijn toegestaan.");
  if (byteLength(dataUrl) > MAX_LOGO_DATA_URL_BYTES) return fail("Logo is te groot.");
  const type = match[1] === "png" ? "image/png" : "image/jpeg";
  const extension = match[1] === "png" ? "png" : "jpg";
  const name = cleanString(value.name || `logo.${extension}`, { max: 120, field: "Logonaam" }).replace(/[<>"'`\\/]/g, "_");
  return {
    dataUrl,
    name,
    type,
    size: Math.max(0, Math.min(Number(value.size || 0) || 0, MAX_LOGO_DATA_URL_BYTES)),
    updatedAt: /^\d{4}-\d{2}-\d{2}T/.test(String(value.updatedAt || value.uploadedAt || "")) ? String(value.updatedAt || value.uploadedAt) : new Date().toISOString()
  };
}

export function sanitizeStateObject(state) {
  if (!state || typeof state !== "object" || Array.isArray(state) || !Number(state.schemaVersion)) {
    throw httpError("State moet een object met schemaVersion zijn.", 400, "STATE_INVALID");
  }
  assertJsonComplexity(state);
  const clean = JSON.parse(JSON.stringify(state));
  if (clean.company && typeof clean.company === "object" && !Array.isArray(clean.company) && Object.prototype.hasOwnProperty.call(clean.company, "logo")) {
    clean.company.logo = normalizeSafeLogo(clean.company.logo, { rejectInvalid: true });
  }
  clean.settings = clean.settings && typeof clean.settings === "object" && !Array.isArray(clean.settings) ? clean.settings : {};
  if (Object.prototype.hasOwnProperty.call(clean.settings, "logo")) clean.settings.logo = normalizeSafeLogo(clean.settings.logo, { rejectInvalid: true });
  if (Object.prototype.hasOwnProperty.call(clean, "logo")) clean.logo = normalizeSafeLogo(clean.logo, { rejectInvalid: true });
  const normalizeAppearance = row => {
    if (!row || typeof row !== "object" || Array.isArray(row) || !Object.hasOwn(row, "barShape")) return;
    row.barShape = row.barShape === "rectangle" || row.barShape === "capsule" ? row.barShape : "rounded";
  };
  // Only current explicitly stored appearance is normalized. Legacy rows keep
  // their absent default and historical revision snapshots remain immutable.
  for (const model of Object.values(clean.ganttV2?.byProject || {})) {
    (Array.isArray(model?.rows) ? model.rows : []).forEach(normalizeAppearance);
  }
  const packs = [...(Array.isArray(clean.templates?.taskSets) ? clean.templates.taskSets : []), ...Object.values(clean.tasks?.byProject || {})];
  for (const pack of packs) for (const phase of (Array.isArray(pack?.phases) ? pack.phases : [])) {
    (Array.isArray(phase?.tasks) ? phase.tasks : []).forEach(normalizeAppearance);
  }
  for (const row of (Array.isArray(clean.planningAssignments) ? clean.planningAssignments : [])) {
    assertDayPlanningShape(row);
    if (isDayPlanningRecord(row) && Array.isArray(row.resourceBookings)) {
      const canonical = globalThis.CWS_DayPlanningModel.materialize(clean, row);
      for (const field of ['equipmentIds', 'toolIds', 'vehicleIds', 'workspaceIds']) row[field] = canonical[field];
    }
  }
  for (const row of Object.values(clean.resources?.byId || {})) assertDayResourceShape(row);
  for(const row of (Array.isArray(clean.settings?.tables?.employees)?clean.settings.tables.employees:[]))assertDayResourceShape(row);
  if(clean.settings?.departmentCalendars!==undefined){
    if(!dayObject(clean.settings.departmentCalendars)||Object.keys(clean.settings.departmentCalendars).length>2000)dayInvalid('Ongeldige afdelingskalenders.');
    for(const [id,calendar]of Object.entries(clean.settings.departmentCalendars)){
      if(!daySafeId(id))dayInvalid('Ongeldige afdeling in de kalender.');assertAvailabilityCalendar(calendar,1e7,true);
    }
  }
  try{globalThis.CWSPlanboardWorkModel.validate(clean);globalThis.CWSPlanboardWorkModel.assertLinks(clean);}catch(error){throw httpError('Werkvoorraad bevat een ongeldige bron, koppeling of velddefinitie.',400,error.message);}
  return clean;
}

const dayObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const dayFields = ['dayPlanningVersion', 'requiredPeople', 'resourceBookings', 'requirements', 'actualHours', 'remainingHours', 'releaseStatus'];
export const isDayPlanningRecord = row => dayFields.some(field => Object.hasOwn(row || {}, field));
const dayInvalid = message => { throw httpError(message, 400, 'DAY_PLANNING_INVALID'); };
const dayText = (value, maximum = 10000) => typeof value === 'string' && value.length <= maximum;
const dayNumber = (value, maximum = 1e9) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= maximum;
export const daySafeId = value => dayText(value, 500) && value.length > 0 && !['__proto__', 'prototype', 'constructor'].includes(value);
export function assertDayPlanningShape(row) {
  if (!isDayPlanningRecord(row)) return;
  if (!dayObject(row) || !daySafeId(row.id)) dayInvalid('Werkpakket heeft een ongeldige identiteit.');
  const detailError=globalThis.CWS_ActivityDetailsModel.shape(row.details);
  if(detailError)dayInvalid(detailError);
  if (row.dayPlanningVersion !== undefined && row.dayPlanningVersion !== 1) dayInvalid('Onbekende dagplanningversie.');
  if(row.staffPlan!==undefined){
    const plan=row.staffPlan;
    if(!dayObject(plan))dayInvalid('Ongeldige personeelsaanvraag.');
    for(const [field,value] of Object.entries(plan)){
      const valid=field==='preferred'?daySafeId(value):field==='staffSource'?['open','internal','hire'].includes(value):
        field==='sequence'?Number.isInteger(value)&&value>=1&&value<=999999:
        field==='percent'?dayNumber(value,100):
        ['jobRole','transportNote'].includes(field)?dayText(value,120):
        ['travelHours','setupHours','overtimeHours'].includes(field)&&dayNumber(value);
      if(!valid)dayInvalid('Ongeldige personeels- of productiegegevens.');
    }
  }
  if (row.requiredPeople !== undefined && (!Number.isInteger(row.requiredPeople) || row.requiredPeople < 0 || row.requiredPeople > 10000)) dayInvalid('Benodigd aantal mensen is ongeldig.');
  if (row.releaseStatus !== undefined && !['concept', 'released'].includes(row.releaseStatus)) dayInvalid('Ongeldige vrijgavestatus.');
  if (row.locked !== undefined && typeof row.locked !== 'boolean') dayInvalid('Ongeldige vergrendeling.');
  for (const field of ['hours', 'actualHours', 'remainingHours']) if (row[field] !== undefined && !(field !== 'hours' && row[field] === null) && !dayNumber(row[field], 1e7)) dayInvalid('Werkpakket bevat ongeldige uren.');
  for (const field of ['employeeIds', 'equipmentIds', 'toolIds', 'vehicleIds', 'workspaceIds', 'teamIds', 'requiredSkills']) if (row[field] !== undefined && (!Array.isArray(row[field]) || row[field].length > 500 || row[field].some(value => !daySafeId(value)) || new Set(row[field]).size !== row[field].length)) dayInvalid('Ongeldige of dubbele resourcekoppeling.');
  if (row.resourceBookings !== undefined) {
    if (!Array.isArray(row.resourceBookings) || row.resourceBookings.length > 500) dayInvalid('Ongeldige middelreserveringen.');
    const seen = new Set();
    for (const booking of row.resourceBookings) {
      if (!dayObject(booking) || !daySafeId(booking.resourceId) || !dayNumber(booking.quantity) || booking.quantity === 0 || seen.has(booking.resourceId) || Object.keys(booking).some(key => !['resourceId', 'quantity'].includes(key))) dayInvalid('Een middel heeft een ongeldige of dubbele reservering.');
      seen.add(booking.resourceId);
    }
  }
  if (row.requirements !== undefined) {
    if (!Array.isArray(row.requirements) || row.requirements.length > 500) dayInvalid('Ongeldige benodigdheden.');
    const seen = new Set();
    for (const requirement of row.requirements) {
      if (!dayObject(requirement) || !daySafeId(requirement.id) || seen.has(requirement.id) || !dayText(requirement.label, 1000) || !dayText(requirement.type, 100) || !['pending', 'ready', 'blocked'].includes(requirement.status)) dayInvalid('Een benodigdheid heeft ongeldige gegevens.');
      if (requirement.critical !== undefined && typeof requirement.critical !== 'boolean') dayInvalid('Ongeldige vrijgavevoorwaarde.');
      if (requirement.quantity !== undefined && requirement.quantity !== null && !dayNumber(requirement.quantity)) dayInvalid('Hoeveelheid van een benodigdheid is ongeldig.');
      for (const key of ['unit', 'expectedAt', 'notes', 'url', 'reference']) if (requirement[key] !== undefined && !dayText(requirement[key], key === 'notes' ? 10000 : 1000)) dayInvalid('Benodigdheid bevat ongeldige tekst.');
      if (requirement.type === 'weld-inspection' && requirement.url && requirement.url !== globalThis.CWS_DayPlanningModel.weldInspectionUrl(requirement.url)) dayInvalid('Vul de link naar de lasinspectie in WeldInspectPro in.');
      if (requirement.url && !/^https?:\/\//i.test(requirement.url)) dayInvalid('Gebruik een https- of http-link voor een document.');
      if (requirement.materialReservation !== undefined) {
        const link = requirement.materialReservation;
        if (!['material', 'machine', 'tool'].includes(requirement.type) || !dayObject(link) ||
            !daySafeId(link.id) || !daySafeId(link.linkId) || !daySafeId(link.planningResourceId) ||
            !Number.isSafeInteger(link.version) || link.version < 1 ||
            Object.keys(link).some(key => !['id', 'linkId', 'planningResourceId', 'version'].includes(key)))
          dayInvalid('Ongeldige verwijzing naar de reservering in CWS Materiaal.');
      }
      if (requirement.weldRevision !== undefined && (requirement.type !== 'weld-inspection' ||
          !requirement.url || !dayText(requirement.weldRevision, 64) || !/^[0-9a-f]{64}$/.test(requirement.weldRevision)))
        dayInvalid('Ongeldige revisie van de lasinspectie.');
      if (Object.keys(requirement).some(key => !['id', 'type', 'label', 'status', 'quantity', 'unit', 'expectedAt', 'notes', 'url', 'reference', 'critical', 'materialReservation', 'weldRevision'].includes(key))) dayInvalid('Benodigdheid bevat niet-ondersteunde velden.');
      seen.add(requirement.id);
    }
  }
}
export function assertAvailabilityCalendar(calendar,maxHours=24,department=false){
  if(!dayObject(calendar))dayInvalid('Ongeldige beschikbaarheidskalender.');
  if(department)for(const [key,type]of [['workweek','boolean'],['hours','number']]){
    if(calendar[key]===undefined)continue;if(!dayObject(calendar[key]))dayInvalid('Ongeldig kalenderpatroon.');
    for(const [day,value]of Object.entries(calendar[key]))if(!/^[1-7]$/.test(day)||(type==='boolean'?typeof value!=='boolean':!dayNumber(value,maxHours)))dayInvalid('Ongeldige dag of uren in het kalenderpatroon.');
  }
  if(calendar.overrides!==undefined){
    if(!dayObject(calendar.overrides)||Object.keys(calendar.overrides).length>10000)dayInvalid('Ongeldige kalenderuitzonderingen.');
    for(const [day,value]of Object.entries(calendar.overrides)){
      if(!globalThis.CWS_DayPlanningModel.validDate(day)||!dayObject(value))dayInvalid('Ongeldige kalenderdatum.');
      if(value.nonWorking!==undefined&&typeof value.nonWorking!=='boolean'||value.hours!=null&&!dayNumber(value.hours,maxHours))dayInvalid('Ongeldige uren of werkdag in de kalender.');
    }
  }
}
export function assertDayResourceShape(row) {
  if (!dayObject(row)) return;
  const model = globalThis.CWS_DayPlanningModel;
  if(row.calendar!=null)assertAvailabilityCalendar(row.calendar);
  if (row.planningCertificates !== undefined) {
    const certificates = row.planningCertificates;
    if (!Array.isArray(certificates) || certificates.length > 500 || certificates.some(cert =>
      !dayObject(cert) || !dayText(cert.name, 160) || !cert.name.trim() || !model.validDate(cert.validUntil))) {
      dayInvalid('Een medewerkerscertificaat vereist een naam en een geldige einddatum.');
    }
  }
  if (row.planningMode === undefined) return;
  if (!['unique', 'pool', 'consumable', 'requirement'].includes(row.planningMode)) dayInvalid('Ongeldige planningswijze voor het middel.');
  if (row.quantity !== undefined && row.quantity !== null && !dayNumber(row.quantity)) dayInvalid('Beschikbare hoeveelheid van het middel is ongeldig.');
  if (row.unit !== undefined && !dayText(row.unit, 100)) dayInvalid('Eenheid van het middel is ongeldig.');
  const checkIntervals = rows => { if (!Array.isArray(rows) || rows.length > 100) dayInvalid('Ongeldige roostertijden.'); for (const span of rows) { const start = model.timeMinutes(span?.start ?? span?.startTime), end = model.timeMinutes(span?.end ?? span?.endTime); if (start === null || end === null || start >= end) dayInvalid('Ongeldige begin- of eindtijd in het rooster.'); } };
  if (row.workIntervals !== undefined) { if (Array.isArray(row.workIntervals)) checkIntervals(row.workIntervals); else if (dayObject(row.workIntervals)) Object.values(row.workIntervals).forEach(checkIntervals); else dayInvalid('Ongeldig rooster.'); }
  if (row.breaks !== undefined) checkIntervals(row.breaks);
  for (const field of ['maintenance', 'absences']) if (row[field] !== undefined) {
    if (!Array.isArray(row[field]) || row[field].length > 5000) dayInvalid('Ongeldige blokkades in beschikbaarheid.');
    for (const block of row[field]) {
      if (!dayObject(block)) dayInvalid('Ongeldige beschikbaarheidsblokkade.');
      const start = block.date || block.startDate, end = block.endDate || start;
      if (!model.validDate(start) || !model.validDate(end) || end < start) dayInvalid('Ongeldige datums in beschikbaarheid.');
      if (block.startTime || block.endTime) checkIntervals([block]);
    }
  }
}
// Revalidate only changed day work, or all day work when its availability
// sources changed. Historical legacy records are never silently migrated.
function reconciledDaySource(current, incoming, assignment, sourcesByProject) {
  if (!assignment.sourceAssignmentId) return null;
  const projectId = String(assignment.sourceProjectId || assignment.projectId || ''), taskId = String(assignment.sourceTaskId || assignment.ganttTaskId || '');
  const before = current.ganttV2?.byProject?.[projectId], after = incoming.ganttV2?.byProject?.[projectId];
  const oldTask = before?.rows?.find(row => String(row.id) === taskId), task = after?.rows?.find(row => String(row.id) === taskId);
  if (!oldTask || !task || ['summary', 'phase'].includes(task.type) || task.milestone) return null;
  const oldSchedule = before.sched?.[taskId] || {}, schedule = after.sched?.[taskId] || {}, model = globalThis.CWS_DayPlanningModel;
  const department = row => String(row.department || row.dept || row.afdeling || '(Geen)').trim() || '(Geen)';
  const sourceFields = ['hoursMode', 'hoursSource', 'allocationMode', 'manualHours', 'hours', 'dailyHoursOverrides', 'dailyHoursBaseWeight', 'allocationWeight', 'weight'];
  const startChanged = schedule.start !== oldSchedule.start, endChanged = schedule.end !== oldSchedule.end;
  if (!startChanged && !endChanged && department(oldTask) === department(task) && !sourceFields.some(key => JSON.stringify(oldTask[key]) !== JSON.stringify(task[key]))) return null;
  if (![oldSchedule.start, oldSchedule.end, schedule.start, schedule.end, assignment.sourceDate].every(model.validDate)) return null;
  // The actual ranges decide whether this is a move. An audit/action label from
  // the browser cannot authorize source rewrites. Execution bookings stay put.
  const moving = startChanged && endChanged && ganttWorkdays(incoming, oldSchedule.start, oldSchedule.end).length === ganttWorkdays(incoming, schedule.start, schedule.end).length;
  const delta = Math.round((Date.parse(schedule.start) - Date.parse(oldSchedule.start)) / 86400000);
  const sourceDate = moving ? model.addDays(assignment.sourceDate, delta) : assignment.sourceDate, sourceDepartmentId = department(task);
  if (!sourcesByProject.has(projectId)) sourcesByProject.set(projectId, calculateProjectSources(incoming, projectId).sources);
  const source = (sourcesByProject.get(projectId)[sourceDate]?.[sourceDepartmentId] || []).find(row => String(row.taskId || row.rowId) === taskId);
  return { ...assignment, sourceDate, sourceDepartmentId, sourceAssignmentId: `gantt_${sourceDate}_${sourceDepartmentId}_${projectId}_${taskId}`, sourceHours: Number(source?.hours || 0) };
}
export function assertDayPlanningChanges(current, incoming) {
  const before = new Map((current.planningAssignments || []).map(row => [String(row.id), row]));
  const after = new Map((incoming.planningAssignments || []).map(row => [String(row.id), row]));
  const model = globalThis.CWS_DayPlanningModel;
  const sourcesByProject = new Map();
  const changedAvailability = JSON.stringify([current.resources, current.resourceAvailability, current.settings?.tables?.employees, current.settings?.calendar, current.settings?.departmentCalendars, current.settings?.employeeWork, current.settings?.dayPlanning]) !== JSON.stringify([incoming.resources, incoming.resourceAvailability, incoming.settings?.tables?.employees, incoming.settings?.calendar, incoming.settings?.departmentCalendars, incoming.settings?.employeeWork, incoming.settings?.dayPlanning]);
  for (const [id, old] of before) {
    if (!isDayPlanningRecord(old)) continue;
    const next = after.get(id);
    if (old.locked) {
      const previous = model.normalize(old), updated = next && model.normalize(next);
      const samePlan = row => updated && model.PLAN_FIELDS.every(key => JSON.stringify(row[key]) === JSON.stringify(updated[key]));
      if (!next || next.status === 'geannuleerd' && old.status !== 'geannuleerd' || !samePlan(previous) && !samePlan(model.normalizeStored(current, old))) throw httpError('Ontgrendel het werkpakket voordat je de planning wijzigt.', 409, 'DAY_PLANNING_LOCKED');
    }
    if (next && String(old.projectId || '') !== String(next.projectId || '')) throw httpError('Het project van een bestaand werkpakket mag niet ongemerkt wijzigen.', 409, 'DAY_PLANNING_SOURCE_CHANGED');
    if (next && String(old.ganttTaskId || '') !== String(next.ganttTaskId || '')) throw httpError('De bronactiviteit van een bestaand werkpakket mag niet ongemerkt wijzigen.', 409, 'DAY_PLANNING_SOURCE_CHANGED');
    if(next&&old.workItemId&&old.workItemId!==next.workItemId)throw httpError('De werkitemkoppeling van een bestaande inzet moet behouden blijven.',409,'DAY_PLANNING_SOURCE_CHANGED');
    if (next && old.sourceAssignmentId) {
      const expected = reconciledDaySource(current, incoming, old, sourcesByProject) || old;
      if (model.ORIGIN_FIELDS.some(field => JSON.stringify(expected[field]) !== JSON.stringify(next[field])) || old.hoursSource !== next.hoursSource) throw httpError('De oorspronkelijke bronkoppeling moet behouden blijven.', 409, 'DAY_PLANNING_SOURCE_CHANGED');
    }
  }
  const changed = [...after.values()].filter(row => isDayPlanningRecord(row) && (changedAvailability || JSON.stringify(before.get(String(row.id))) !== JSON.stringify(row)));
  changed.forEach(assertDayPlanningShape);
  Object.values(incoming.resources?.byId || {}).forEach(assertDayResourceShape);
  const detailErrors=globalThis.CWS_ActivityDetailsModel.validate(incoming,[],model.list(incoming));
  if(detailErrors.length)throw httpError(detailErrors[0].message,409,detailErrors[0].code,{errors:detailErrors});
  if (!changed.length) return incoming;
  // Rechecking availability must validate an unchanged historic reservation as
  // displayed. New and edited assignments still need to submit valid links.
  const reservations = changed.map(row => changedAvailability && row.sourceAssignmentId && JSON.stringify(before.get(String(row.id))) === JSON.stringify(row)
    ? model.normalizeStored(incoming, row) : row);
  const validation = model.validate(incoming, reservations, { replacingIds: changed.map(row => row.id) });
  if (!validation.ok) throw httpError(validation.errors[0].message, 409, 'DAY_PLANNING_CONFLICT', { errors: validation.errors.map(({ code, message, itemId, resourceId }) => ({ code, message, itemId, resourceId })) });
  return incoming;
}

export function parsePositiveInt(value, { min = 0, max = Number.MAX_SAFE_INTEGER, field = "getal" } = {}) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw httpError(`${field} is ongeldig.`, 400, "INTEGER_INVALID");
  return number;
}
