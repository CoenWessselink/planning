/* Shared, side-effect-free day-planning domain model. The only persisted work
 * packages are planningAssignments; Gantt day sources are replaced, not copied.
 * Loaded both by the browser and Pages Functions. No UI, storage or clock writes. */
(function (root) {
  "use strict";
  const arr = value => Array.isArray(value) ? value : [];
  const obj = value => !!value && typeof value === "object" && !Array.isArray(value);
  const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
  const str = value => String(value ?? "");
  const norm = value => str(value).trim().toLowerCase();
  const tr = (message, values) => root.CWSLocale?.t ? root.CWSLocale.t(message, values) : str(message).replace(/\{(\d+)\}/g, (all, key) => values?.[key] === undefined ? all : str(values[key]));
  const messageTemplate = (key, values) => ({ key, values });
  const number = value => value === null || value === "" || value === undefined ? null : Number.isFinite(Number(value)) ? Number(value) : null;
  const round = value => Math.round((Number(value) || 0) * 1e6) / 1e6;
  const unique = values => [...new Set(arr(values).map(str).filter(Boolean))];
  const DAY_KEYS = ["zo", "ma", "di", "wo", "do", "vr", "za"];
  const RESOURCE_FIELDS = ["equipmentIds", "toolIds", "vehicleIds", "workspaceIds"];
  const PLAN_FIELDS = ["projectId", "ganttTaskId", "departmentId", "date", "startTime", "endTime", "hours", "bookingMode", "breakOffsetMinutes", "breakDurationMinutes", "requiredPeople", "employeeIds", "resourceBookings", "resourceRequirements", "staffPlan", "requiredSkills"];
  const ORIGIN_FIELDS = ["sourceAssignmentId", "sourceDate", "sourceDepartmentId", "sourceProjectId", "sourceTaskId", "sourceHours"];
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(str(value)) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  // The native Weld route identifies both the project and the weld. Only the
  // canonical path belongs in Planning, never list filters or session parameters.
  const weldApp = 'https://app.weldinspectpro.com';
  const planningPreview = 'https://r05-staging.planning-cop.pages.dev';
  const weldPreview = 'https://qa-910-1312.nen-1090-app.pages.dev';
  // Save only canonical references. Resolve the visible link in the current environment.
  function weldInspectionUrl(value, planningOrigin) {
    if (typeof value !== "string" || !value.trim()) return "";
    let url;
    try { url = new URL(value); } catch { return ""; }
    if (url.username || url.password) return "";
    if (url.origin !== weldApp && !(planningOrigin === planningPreview && url.origin === weldPreview)) return "";
    const parts = url.pathname.replace(/\/$/, "").split("/");
    const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
    if (parts.length !== 6 || parts[1] !== "projecten" || parts[3] !== "lassen" ||
        parts[5] !== "inspectie" || !uuid.test(parts[2]) || !uuid.test(parts[4])) return "";
    return weldApp + parts.join("/");
  }
  function weldInspectionTarget(value, planningOrigin) {
    const canonical = weldInspectionUrl(value, planningOrigin);
    if (!canonical || planningOrigin !== planningPreview) return canonical;
    return weldPreview + new URL(canonical).pathname;
  }
  const iso = date => Number.isFinite(date?.getTime?.()) ? date.toISOString().slice(0, 10) : "";
  function addDays(value, days) { const date = value instanceof Date ? new Date(value) : validDate(value) ? new Date(`${value}T00:00:00Z`) : null; if (!date) return ""; date.setUTCDate(date.getUTCDate() + Number(days || 0)); return value instanceof Date ? date : iso(date); }
  function isoWeekStart(year, week) { const date = new Date(Date.UTC(Number(year), 0, 4)); date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7) + (Number(week) - 1) * 7); return iso(date); }
  function isoWeekMeta(value) { if (!validDate(value)) return null; const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + 3 - ((date.getUTCDay() + 6) % 7)); const year = date.getUTCFullYear(), first = new Date(Date.UTC(year, 0, 4)); return { year, week: 1 + Math.round(((date - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7) }; }
  function timeMinutes(value) { if (!/^\d{2}:\d{2}$/.test(str(value))) return null; const [h, m] = str(value).split(":").map(Number); return h < 24 && m < 60 ? h * 60 + m : h === 24 && m === 0 ? 1440 : null; }
  function timeString(value) { const n = Number(value); return Number.isInteger(n) && n >= 0 && n <= 1440 ? `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}` : ""; }
  function interval(row) { const start = timeMinutes(row?.startTime ?? row?.start), end = timeMinutes(row?.endTime ?? row?.end); return start !== null && end !== null && start < end ? { start, end } : null; }
  function intervals(rows) { return arr(rows).map(interval).filter(Boolean).sort((a, b) => a.start - b.start); }
  // Relative to the local start so a moved or repeated booking keeps its break.
  // Empty fields preserve legacy records. A zero pair explicitly clears a break.
  const invalidBreak = "Kies een begin en einde voor de pauze binnen de boeking.";
  function validBookingBreak(row,span=interval(row)){
    const {breakOffsetMinutes:offset,breakDurationMinutes:minutes}=row;
    if(offset===undefined&&minutes===undefined || offset===0&&minutes===0)return true;
    return !!span && Number.isInteger(offset) && offset>=0 && Number.isInteger(minutes) && minutes>0 &&
      offset+minutes<=span.end-span.start;
  }
  function bookingBreak(row,span=interval(row)){
    if(!row.breakDurationMinutes||!validBookingBreak(row,span))return null;
    const start=span.start+row.breakOffsetMinutes;
    return {start,end:start+row.breakDurationMinutes};
  }
  const overlaps = (a, b) => !!a && !!b && a.start < b.end && b.start < a.end;
  const duration = spans => round(arr(spans).reduce((sum, span) => sum + span.end - span.start, 0) / 60);
  function union(spans) { const out = []; for (const span of arr(spans).map(x => ({ ...x })).sort((a, b) => a.start - b.start)) { const last = out.at(-1); if (last && span.start <= last.end) last.end = Math.max(last.end, span.end); else out.push(span); } return out; }
  function subtract(spans, blocked) { let out = arr(spans).map(x => ({ ...x })); for (const block of blocked) out = out.flatMap(span => !overlaps(span, block) ? [span] : [{ start: span.start, end: Math.min(span.end, block.start) }, { start: Math.max(span.start, block.end), end: span.end }].filter(x => x.end > x.start)); return out; }
  function department(st, value) { const text = str(value), rows = arr(st.settings?.tables?.departments).concat(Object.entries(st.departments?.byId || {}).map(([id, row]) => ({ id, ...row }))); return str(rows.find(row => [row.id, row.name, row.code].some(x => x && norm(x) === norm(text)))?.id || text); }
  function globalNonWorking(st, date) { if (!validDate(date)) return true; if (root.CWS_CapacityModel?.globalNonWorking) return root.CWS_CapacityModel.globalNonWorking(st, date); const wd = new Date(`${date}T00:00:00Z`).getUTCDay() || 7, cal = st.settings?.calendar || {}, legacy = st.settings?.nonWorking || {}; if (typeof cal.overrides?.[date] === "boolean") return cal.overrides[date]; if (typeof legacy.overrides?.[date] === "boolean") return !legacy.overrides[date]; const special = arr(st.settings?.tables?.calendar).find(row => row.date === date); if (typeof special?.isWorking === "boolean") return !special.isWorking; if (typeof cal.workweek?.[wd] === "boolean") return !cal.workweek[wd]; return wd > 5; }

  // An empty employee department is an explicit choice. Only a missing or
  // null field falls back to another alias, then to the resource copy.
  const employeeDepartment = row => row.dept ?? row.departmentId ?? row.department;
  function resources(st) {
    const map = new Map();
    for (const [table, type] of [["employees", "employee"], ["equipment", "equipment"], ["tools", "tool"]]) arr(st.settings?.tables?.[table]).forEach((row, i) => { const id = str(row?.id || row?.email || row?.name || `${table}_${i + 1}`); if (id) map.set(id, { ...row, id, type }); });
    for (const [id, row] of Object.entries(st.resources?.byId || {})) {
      const master = map.get(str(id)), employee = master?.type === "employee";
      map.set(str(id), employee ? { ...clone(row), ...master, id: str(id), type: "employee",
        dept: employeeDepartment(master) ?? employeeDepartment(row)
      } : { ...(master || {}), ...clone(row), id: str(id), type: row.type || master?.type || "employee" });
    }
    return [...map.values()].map(row => ({ ...row, name: row.name || row.id, departmentId: department(st, row.type === "employee" ? employeeDepartment(row) : row.departmentId || row.dept || row.department), planningMode: row.planningMode || (row.type === "employee" ? "unique" : "unique"), quantity: row.planningMode === "unique" || !row.planningMode ? 1 : number(row.quantity ?? row.availableQuantity ?? row.stock), active: row.active !== false }));
  }
  function crews(st) {
    const teams = st.settings?.datasets?.teams;
    return arr(teams?.order).map(id => ({ ...teams.byId?.[id], id, employeeIds: unique(teams.byId?.[id]?.employeeIds) }))
      .filter(team => team.name && team.active !== false && !team.archived && !team.deleted && !team.deletedAt && (team.employeeIds.length || arr(team.resourceBookings).length));
  }
  function normalize(value = {}) {
    const row = clone(value) || {}, employees = unique(row.employeeIds), bookings = [], booked = new Set();
    for (const booking of arr(row.resourceBookings)) { const resourceId = str(booking?.resourceId); if (!resourceId || booked.has(resourceId)) continue; booked.add(resourceId); bookings.push({ ...booking, resourceId, quantity: booking.quantity == null ? 1 : Number(booking.quantity) }); }
    if (!Object.hasOwn(row, "resourceBookings")) for (const field of RESOURCE_FIELDS) for (const id of unique(row[field])) if (!booked.has(id)) { booked.add(id); bookings.push({ resourceId: id, quantity: 1 }); }
    const requiredPeople = value.requiredPeople == null ? employees.length : Number.isFinite(Number(value.requiredPeople)) ? Number(value.requiredPeople) : "invalid";
    const numeric = (field, fallback) => value[field] == null || value[field] === "" ? fallback : number(value[field]) === null ? "invalid" : Number(value[field]);
    return { ...row, id: str(row.id), projectId: str(row.projectId), ganttTaskId: str(row.ganttTaskId || row.sourceTaskId || ""), departmentId: str(row.departmentId || row.dept), title: str(row.title || row.name), date: str(row.date), startTime: str(row.startTime), endTime: str(row.endTime), hours: numeric("hours", null), employeeIds: employees, resourceBookings: bookings, requiredPeople, requirements: arr(row.requirements).map((r, i) => ({ ...r, id: str(r.id || `requirement_${i + 1}`), type: str(r.type || "material"), label: str(r.label || r.name), status: str(r.status || "pending") })), actualHours: numeric("actualHours", null), remainingHours: numeric("remainingHours", null), releaseStatus: row.releaseStatus === "released" ? "released" : "concept", locked: row.locked === true, ...Object.fromEntries(RESOURCE_FIELDS.map(field => [field, unique(row[field])])) };
  }
  function originKey(row) { return JSON.stringify([row.sourceDate || row.date, row.sourceProjectId || row.projectId, row.sourceTaskId || row.ganttTaskId, row.sourceDepartmentId || row.departmentId]); }
  // The Gantt Resource column accepts free text as well as catalogue IDs. Only
  // an unambiguous active catalogue entry supplies a day-planning reservation.
  function ganttResourceLookup(st) {
    const catalogue = resources(st), ids = new Map(catalogue.map(row => [row.id, row])), names = new Map();
    for (const row of catalogue) {
      const key = norm(row.name);
      if (row.active && key) names.set(key, names.has(key) ? null : row);
    }
    return value => ids.get(str(value).trim()) || names.get(norm(value));
  }
  function derived(st, resolveResource) {
    const out = [], seen = new Set();
    function sourceLinks(source, task = {}) {
      const explicitPeople = source.employeeIds ?? task.employeeIds;
      const hint = resolveResource(source.resourceId || task.resourceId);
      const employeeIds = explicitPeople ?? (hint?.active && hint.type === "employee" ? [hint.id] : []);
      const resourceBookings = source.resourceBookings ?? task.resourceBookings ??
        (hint?.active && hint.type !== "employee" ? [{ resourceId: hint.id, quantity: 1 }] : []);
      // Imported teams stay on the original dated Gantt demand. Manual
      // bookings still override it by source identity in list().
      const teams = source.teamSnapshots ? source : task;
      // Fictitious examples already assign each allocated Gantt day to one
      // employee, without a clock interval. Use the daily share of the work,
      // never the task total. Keep customer demand and saved overrides intact.
      const row = task.id ? task : source;
      const example = (st.meta?.fictitious === true && st.meta.demoFixtureVersion && st.meta.demoSector) ||
        (st.meta?.starterDemo?.fictitious === true && row.isDemo === true && hint?.isDemo === true);
      const daily = example && row.type === "task" && !row.milestone && hint?.active && hint.type === "employee" &&
        !explicitPeople && !resourceBookings.length && !teams.teamSnapshots?.length &&
        !source.startTime && !source.endTime && !task.startTime && !task.endTime &&
        (source.requiredPeople ?? task.requiredPeople ?? 1) === 1 && Number.isFinite(source.hours) && source.hours >= 0;
      return { employeeIds, resourceBookings, ...(daily ? {bookingMode:"daily-hours"} : {}), ...(teams.teamSnapshots?.length ?
        {teamIds: teams.teamIds, teamSnapshots: teams.teamSnapshots} : {}) };
    }
    for (const [date, byDept] of Object.entries(st.gantt?.sourcesByDay || {})) for (const [dept, sources] of Object.entries(byDept || {})) arr(sources).forEach((source, i) => {
      const taskId = str(source.taskId || source.rowId), projectId = str(source.projectId), id = `gantt_${date}_${dept}_${projectId || "project"}_${taskId || i}`, key = JSON.stringify([date, department(st, dept), projectId, taskId || i]); if (seen.has(key)) return; seen.add(key);
      const row = arr(st.ganttV2?.byProject?.[projectId]?.rows).find(row => str(row.id) === taskId) || {};
      out.push(normalize({ id, projectId, ganttTaskId: taskId, title: source.taskName || row.name || taskId, departmentId: dept, date, startTime: source.startTime || row.startTime || "", endTime: source.endTime || row.endTime || "", hours: number(source.hours), ...sourceLinks(source, row), requiredPeople: source.requiredPeople ?? row.requiredPeople, source: "gantt", hoursSource: source.hoursSource || "gantt", sourceDate: date, sourceProjectId: projectId, sourceDepartmentId: dept, sourceTaskId: taskId, sourceHours: number(source.hours), locked: row.locked === true }));
    });
    // The existing browser allocator is the authoritative fallback when its
    // derived day cache has not been built yet. It clones before rebuilding.
    if (!out.length && root.CWS_InteractivePlanning?.assignmentsFromGantt) {
      return root.CWS_InteractivePlanning.assignmentsFromGantt(st, sourceLinks)
        .filter(row => row.source === "gantt" || row.source === "ganttV2")
        .map(row => normalize({ ...row, sourceDate: row.date, sourceDepartmentId: row.departmentId,
          sourceProjectId: row.projectId, sourceTaskId: row.ganttTaskId, sourceHours: row.hours }));
    }
    return out;
  }
  function normalizeStored(st, value, resolveResource) {
    const row = normalize(value);
    if (!row.sourceAssignmentId || !row.employeeIds.length) return row;
    const projectId = row.sourceProjectId || row.projectId, taskId = row.sourceTaskId || row.ganttTaskId;
    const task = arr(st.ganttV2?.byProject?.[projectId]?.rows).find(t => str(t.id) === taskId);
    const sources = st.gantt?.sourcesByDay?.[row.sourceDate]?.[row.sourceDepartmentId];
    const source = arr(sources).find(s => str(s.projectId) === projectId && str(s.taskId || s.rowId) === taskId);
    const hint = str(source?.resourceId || task?.resourceId);
    // Older versions copied the raw Gantt hint into employeeIds. Correct only
    // that inherited value, preserving explicitly assigned and historical staff.
    if (!hint || !row.employeeIds.includes(hint) || Array.isArray(source?.employeeIds ?? task?.employeeIds)) return row;
    const resource = (resolveResource || ganttResourceLookup(st))(hint);
    if (resource?.type === "employee" && resource.id === hint) return row;
    row.employeeIds = unique(row.employeeIds.filter(id => id !== hint).concat(resource?.active && resource.type === "employee" ? [resource.id] : []));
    if (resource?.active && resource.type !== "employee" && !row.resourceBookings.some(b => b.resourceId === resource.id)) row.resourceBookings.push({ resourceId: resource.id, quantity: 1 });
    return row;
  }
  function list(st) {
    const resolveResource = ganttResourceLookup(st);
    const manual = arr(st.planningAssignments).filter(row => row && row.status !== "geannuleerd").map(row => normalizeStored(st, row, resolveResource));
    const replacements = new Set(manual.map(row => row.sourceAssignmentId).filter(Boolean)), origins = new Set(manual.filter(row => row.sourceAssignmentId).map(row => originKey({ ...row, sourceDepartmentId: department(st, row.sourceDepartmentId) })));
    return manual.concat(derived(st, resolveResource).filter(row => !replacements.has(row.id) && !origins.has(originKey({ ...row, sourceDepartmentId: department(st, row.sourceDepartmentId || row.departmentId) }))));
  }
  function sourceTasks(st) {
    const items = list(st), out = [], seen = new Set(), ctx = calculationContext(st), grouped = new Map();
    for (const item of items) { const key = JSON.stringify([item.projectId, item.ganttTaskId || item.id]); if (!grouped.has(key)) grouped.set(key, []); grouped.get(key).push(item); }
    for (const [projectId, model] of Object.entries(st.ganttV2?.byProject || {})) for (const row of arr(model?.rows)) {
      if (["summary", "phase", "milestone"].includes(row.type) || row.milestone) continue;
      const id = str(row.id), key = JSON.stringify([projectId, id]), matching = grouped.get(key) || [], schedule = model.sched?.[id] || {}; seen.add(key);
      const knownRequiredHours = matching.some(item => item.demandMode !== "reservation") ? round(matching.filter(item => item.demandMode !== "reservation").reduce((n, item) => n + (number(item.hours) || 0), 0)) : (number(row.manualHours) ?? number(row.hours) ?? number(row.durationHours)), unknownHoursCount = matching.filter(item => item.demandMode !== "reservation" && number(item.hours) === null).length, demand = matching.some(item => item.demandMode !== "reservation") ? unknownHoursCount ? null : knownRequiredHours : knownRequiredHours;
      out.push({ id, projectId, ganttTaskId: id, title: row.name || row.title || id, name: row.name || row.title || id, departmentId: department(st, row.departmentId || row.department || row.dept), start: str(schedule.start || row.start), end: str(schedule.end || row.end), hours: demand, requiredHours: demand, knownRequiredHours, unknownHoursCount, assignedHours: matching.some(item=>!effortKnown(st,item,ctx)) ? null : round(matching.reduce((n, item) => n + assignedHours(st, item, ctx), 0)), knownAssignedHours: round(matching.reduce((n, item) => n + assignedHours(st, item, ctx), 0)), sourceAssignmentIds: matching.map(item => item.id), row: clone(row) });
    }
    for (const item of items) { const key = JSON.stringify([item.projectId, item.ganttTaskId || item.id]); if (item.demandMode === "reservation" || seen.has(key)) continue; seen.add(key); const matching = grouped.get(key).filter(row => row.demandMode !== "reservation"); out.push({ id: item.ganttTaskId || item.id, ganttTaskId: item.ganttTaskId, projectId: item.projectId, title: item.title, name: item.title, departmentId: item.departmentId, start: matching.map(x => x.date).sort()[0] || "", end: matching.map(x => x.date).sort().at(-1) || "", hours: matching.some(x => number(x.hours) === null) ? null : round(matching.reduce((n, x) => n + x.hours, 0)), requiredHours: matching.some(x => number(x.hours) === null) ? null : round(matching.reduce((n, x) => n + x.hours, 0)), knownRequiredHours: round(matching.reduce((n, x) => n + (number(x.hours) || 0), 0)), unknownHoursCount: matching.filter(x => number(x.hours) === null).length, sourceAssignmentIds: matching.map(x => x.id), row: null }); }
    return out;
  }
  function onDate(row, date) { const start = str(row.date || row.startDate || row.from || "").slice(0, 10), end = str(row.endDate || row.to || start).slice(0, 10); return validDate(start) && validDate(end) && date >= start && date <= end; }
  function availability(st, resourceOrId, date) {
    let resource = typeof resourceOrId === "string" ? resources(st).find(row => row.id === resourceOrId) : resourceOrId;
    if (!resource || !validDate(date)) return { hours: null, intervals: [], breaks: [], blocked: [], known: false, hoursKnown: false, nonWorking: false };
    const calendars=root.CWSPlanningCalendarModel||root.parent?.CWSPlanningCalendarModel;
    if(calendars)resource=calendars.prepareResource(st,resource,date);
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay(), dayKey = DAY_KEYS[wd], personal = st.settings?.employeeWork?.[resource.id] || {}, company = st.settings?.dayPlanning || {}, overrides = resource.calendar?.overrides?.[date] || {}, specific = arr(st.resourceAvailability).find(row => str(row.resourceId) === str(resource.id) && row.date === date);
    let nonWorking = resource.active === false || globalNonWorking(st, date);
    // Evaluate the employee calendar once. A date-specific choice wins over a
    // legacy override or weekly pattern but never reopens a company closure.
    if (resource.type === "employee" && root.CWS_CapacityModel?.employeeNonWorking) {
      nonWorking ||= root.CWS_CapacityModel.employeeNonWorking(st, resource, date);
    } else if (typeof resource.overrides?.[date] === "boolean") nonWorking ||= resource.overrides[date];
    else if (typeof personal.overrides?.[date] === "boolean") nonWorking ||= !personal.overrides[date];
    else if (typeof resource.workweek?.[wd || 7] === "boolean") nonWorking ||= !resource.workweek[wd || 7];
    else if (resource.type === "employee") {
      const legacy = personal.weekPattern?.[["sun","mon","tue","wed","thu","fri","sat"][wd]];
      if (typeof legacy === "boolean") nonWorking ||= !legacy;
    }
    const rawIntervals = overrides.workIntervals ?? resource.calendar?.byDate?.[date] ?? resource.calendar?.workIntervals?.[dayKey] ?? (obj(resource.workIntervals) ? resource.workIntervals[dayKey] ?? resource.workIntervals[wd || 7] : resource.workIntervals) ?? company.workIntervals;
    const work = union(intervals(rawIntervals)), explicit = Array.isArray(rawIntervals), breaks = union(intervals(overrides.breaks ?? resource.breaks ?? company.breaks));
    const gaps = []; for (let i = 1; i < work.length; i++) if (work[i - 1].end < work[i].start) gaps.push({ start: work[i - 1].end, end: work[i].start });
    const allBreaks = union(breaks.concat(gaps)), blockedRows = arr(resource.maintenance).concat(arr(resource.absences), arr(st.resourceAvailability).filter(row => str(row.resourceId) === str(resource.id) && (row.available === false || row.status === "absent"))).filter(row => onDate(row, date)), blocked = blockedRows.map(row => ({ ...(interval(row) || { start: 0, end: 1440 }), label: row.label || row.reason || "Niet beschikbaar", kind: arr(resource.maintenance).includes(row) ? "maintenance" : "absence" }));
    const dailyHours = number(specific?.hours ?? overrides.hours ?? resource[dayKey] ?? resource.daily);
    if (dailyHours === 0) nonWorking = true;
    let hours = explicit ? Math.min(duration(subtract(work, breaks.concat(blocked))), dailyHours ?? Infinity) : dailyHours;
    if (!explicit && blocked.some(row => row.start === 0 && row.end === 1440)) hours = 0;
    if (!explicit && hours !== null && blocked.length) hours = Math.max(0, hours - duration(union(blocked)));
    if (nonWorking) hours = 0;
    const reservationIntervals = work.length && !nonWorking ? subtract([{ start: work[0].start, end: work.at(-1).end }], blocked) : [];
    const result={ hours: hours === null ? null : round(hours), intervals: nonWorking ? [] : subtract(work, breaks.concat(blocked)).map(row => ({ start: timeString(row.start), end: timeString(row.end) })), reservationIntervals: reservationIntervals.map(row => ({ start: timeString(row.start), end: timeString(row.end) })), breaks: allBreaks.map(row => ({ start: timeString(row.start), end: timeString(row.end) })), blocked: blocked.map(row => ({ start: timeString(row.start), end: timeString(row.end), label: row.label, kind: row.kind })), known: explicit || nonWorking || blocked.some(row => row.start === 0 && row.end === 1440), hoursKnown: hours !== null, nonWorking };
    return calendars?calendars.restrict(st,resource,date,result,dailyHours):result;
  }
  function calculationContext(st, catalogue = resources(st), items) {
    const context={ resources: catalogue, byId: new Map(catalogue.map(row => [row.id, row])), supply: new Map() };
    if(Array.isArray(items)){
      const byResource=new Map(),byDay=new Map();
      const add=(kind,id,row)=>{ const key=JSON.stringify([kind,id]),dayKey=JSON.stringify([kind,id,row.date]); if(!byResource.has(key))byResource.set(key,[]);byResource.get(key).push(row);if(!byDay.has(dayKey))byDay.set(dayKey,[]);byDay.get(dayKey).push(row); };
      for(const row of items){for(const id of unique(row.employeeIds))add("employee",id,row);for(const id of unique(arr(row.resourceBookings).map(b=>b.resourceId)))add("resource",id,row);}
      context.bookings={items,byResource,byDay};
    }
    return context;
  }
  function indexedBookings(context,items,resource,date){ const index=context?.bookings; if(index?.items!==items)return items;const kind=resource.type==="employee"?"employee":"resource"; return (date===undefined?index.byResource.get(JSON.stringify([kind,resource.id])):index.byDay.get(JSON.stringify([kind,resource.id,date])))||[]; }
  function calendarProviders() {
    const capacity = root.CWS_CapacityModel, planning = root.CWSPlanningCalendarModel || root.parent?.CWSPlanningCalendarModel;
    const refs = [planning,planning?.prepareResource,planning?.restrict,capacity,capacity?.globalNonWorking,capacity?.employeeNonWorking];
    for (const calendar of [root.CWS?.calendar,capacity?.globalNonWorking?.calendarSource,capacity?.employeeNonWorking?.calendarSource])
      refs.push(calendar,calendar?.isNonWorkingDate,calendar?.isEmployeeNonWorkingDate);
    return refs;
  }
  // Reuse derived values only for exactly the same business snapshot and access
  // context. UI-only date/filter changes do not alter supply or hidden bookings.
  function renderContext(st,scope,cached){
    const fingerprint=JSON.stringify([Object.fromEntries(Object.entries(st).filter(([key])=>key!=="ui")),scope]);
    const providers=calendarProviders();
    if(cached?.fingerprint===fingerprint && providers.every((fn,i)=>cached.providers?.[i]===fn))return cached;
    const catalogue=resources(st),all=list(st);
    return {fingerprint,providers,resources:catalogue,all,context:calculationContext(st,catalogue,all)};
  }
  function supplyFor(st, context, resource, date) {
    const key = JSON.stringify([resource?.id, date]), supply = context.supply;
    if (!supply.has(key)) {
      // A large month must not flush all previously calculated conflict days.
      // Keep the FIFO cursor: repeatedly scanning deleted keys is expensive.
      if (supply.size >= 50000) {
        if (context.supplyQueue?.map !== supply) context.supplyQueue = {map:supply, keys:supply.keys()};
        supply.delete(context.supplyQueue.keys.next().value);
      }
      supply.set(key, availability(st, resource, date));
    }
    return supply.get(key);
  }
  function productiveHours(st, item, resourceOrId, context) { const span = interval(item); if (!span) return ["daily-hours","total-hours"].includes(item.bookingMode) && number(item.hours) !== null && arr(item.employeeIds).length ? round(number(item.hours) / unique(item.employeeIds).length) : 0; const ctx = context || calculationContext(st), resource = typeof resourceOrId === "string" ? ctx.byId.get(resourceOrId) : resourceOrId, supply = supplyFor(st, ctx, resource, item.date); const breaks=intervals(supply.breaks),extra=bookingBreak(item,span);
    if(extra)breaks.push(extra);
    return duration(subtract([span],breaks));
  }
  function effortKnown(st,item,context){const ctx=context||calculationContext(st);return !arr(item.employeeIds).some(id=>ctx.byId.get(id)?.type==="employee") || !!interval(item) || ["daily-hours","total-hours"].includes(item.bookingMode) && number(item.hours)!==null;}
  function assignedHours(st, item, context) {
    const ctx = context || calculationContext(st);
    return round(unique(item.employeeIds).reduce((sum, id) => {
      const person = ctx.byId.get(id);
      return person && person.type === "employee" ? sum + productiveHours(st, item, person, ctx) : sum;
    }, 0));
  }
  // Half-open time slots. Respect both reservations that started earlier
  // and a different quantity at each boundary, including the lunch break.
  function resourceOpenings(st, resource, date, items, {startTime,endTime,excludeId,context}={}) {
    const supply=supplyFor(st,context||calculationContext(st),resource,date);
    const person=resource.type==="employee", stock=resource.planningMode==="consumable";
    const limit=resource.planningMode==="pool"||stock?number(resource.quantity):1;
    const empty={known:false,slots:[],free:null,quantity:null};
    if(resource.planningMode==="requirement"||limit===null||!validDate(date))return empty;
    let used=0,unknown=false;
    const busy=[];
    for(const row of indexedBookings(context,items,resource,stock?undefined:date)){
      if(row.id===excludeId||row.status==="geannuleerd"||(!stock&&row.date!==date))continue;
      const qty=person?(arr(row.employeeIds).includes(resource.id)?1:0):number(arr(row.resourceBookings).find(b=>b.resourceId===resource.id)?.quantity);
      if(!qty)continue;
      if(stock){used+=qty;continue;}
      const span=interval(row);if(!span){if(person&&["daily-hours","total-hours"].includes(row.bookingMode)&&number(row.hours)!==null)used+=productiveHours(st,row,resource,context);else unknown=true;continue;}
      const spans=person?subtract([span],intervals(supply.breaks)):[span];
      // A booked break reduces labour, not the reserved slot or machine duration.
      used+=qty*(person&&row.breakDurationMinutes?productiveHours(st,row,resource,context):duration(spans));
      for(const part of spans)busy.push({...part,qty});
    }
    if(unknown)return empty;
    if(stock)return {known:true,slots:[],free:null,quantity:resource.active===false?0:Math.max(0,round(limit-used))};
    const free=supply.hours===null?null:Math.max(0,round(limit*supply.hours-used));
    if(!supply.known)return {...empty,free};
    const requested=interval({startTime,endTime}), freeIntervals=intervals(supply.intervals);
    const required= requested?(person?subtract([requested],intervals(supply.breaks)):[requested]):freeIntervals;
    const capacity=person?freeIntervals:intervals(supply.reservationIntervals);
    const slots=[];
    for(const work of capacity){
      const cuts=[...new Set([work.start,work.end,...busy.flatMap(b=>[b.start,b.end]).filter(t=>t>work.start&&t<work.end)])].sort((a,b)=>a-b);
      for(let i=1;i<cuts.length;i++){
        const start=cuts[i-1],end=cuts[i];
        const quantity=round(limit-busy.reduce((n,b)=>n+(b.start<=start&&b.end>start?b.qty:0),0));
        if(quantity<=0)continue;
        if(slots.at(-1)?.end===start&&slots.at(-1).quantity===quantity)slots.at(-1).end=end;
        else slots.push({start,end,quantity});
      }
    }
    let quantity=slots.reduce((max,s)=>Math.max(max,s.quantity),0);
    if(requested){
      quantity=!required.length||subtract(required,slots).length?0:slots.reduce((min,s)=>required.some(p=>overlaps(p,s))?Math.min(min,s.quantity):min,limit);
      if(free!==null&&duration(required)>0)quantity=Math.min(quantity,Math.floor((free+1e-6)/duration(required)));
    }
    if(free===0||(!requested&&(startTime||endTime)))quantity=0;
    return {known:true,free,quantity,slots:free===0?[]:slots.map(s=>({start:timeString(s.start),end:timeString(s.end),quantity:s.quantity}))};
  }
  // Weekly reuse is valid only for the native calendars and plain recurring
  // patterns. Keep exact dates for all overrides. Leave, maintenance, period
  // rules and extensions always use the full daily calculation.
  const weeklyProvider = provider => typeof provider.supportsWeeklySupply === "function" && provider.supportsWeeklySupply(provider) === true;
  function weeklyExceptions(st,r) {
    const capacity = root.CWS_CapacityModel, planning = root.CWSPlanningCalendarModel || root.parent?.CWSPlanningCalendarModel;
    if (planning && !weeklyProvider(planning)) return null;
    if (capacity) {
      if (!weeklyProvider(capacity)) return null;
      const calendar = capacity.globalNonWorking.calendarSource;
      if (calendar && !weeklyProvider(calendar)) return null;
    }
    const settings = st.settings || {}, config = settings.planningCalendars, dept = r.departmentId ?? r.dept ?? r.department ?? "";
    if (arr(r.maintenance).length || arr(r.absences).length || config?.resources?.[r.id]?.rules?.length || config?.departments?.[dept]?.rules?.length) return null;
    const exceptions = new Set();
    for (const map of [settings.calendar?.overrides,settings.nonWorking?.overrides,settings.employeeWork?.[r.id]?.overrides,r.overrides,r.calendar?.overrides,r.calendar?.byDate])
      if (map) for (const day of Object.keys(map)) exceptions.add(day);
    for (const row of arr(settings.tables?.calendar)) exceptions.add(str(row?.date));
    for (const row of arr(st.resourceAvailability)) if (str(row.resourceId) === str(r.id)) {
      if (row.available === false || row.status === "absent") return null;
      exceptions.add(row.date);
    }
    return exceptions;
  }
  // Only the supply belongs to a range. Planned hours (including filtered
  // selections) always come from the supplied bookings. Keep the unrounded
  // sum for free hours and keep day conflicts in their own daily cache.
  function rangeSupply(st,ctx,resource,start,end,skipWeekend,units) {
    if (start === end) {
      if (skipWeekend && [0,6].includes(new Date(start+"T12:00:00Z").getUTCDay())) return 0;
      const hours = supplyFor(st,ctx,resource,start).hours;
      return hours === null ? null : hours * units;
    }
    const ranges = ctx.supplyRanges ||= new WeakMap(), key = JSON.stringify([start,end,skipWeekend]);
    const totals = ranges.get(resource) || new Map();
    if (totals.has(key)) return totals.get(key);
    // Share date lists across resource rows even on 31-column heatmaps.
    const lists = ctx.supplyDays ||= new Map();
    if (!lists.has(key)) {
      const days = [];
      for (let time = Date.parse(start), last = Date.parse(end); time <= last; time += 86400000) {
        const date = new Date(time), weekday = date.getUTCDay();
        if (!skipWeekend || (weekday !== 0 && weekday !== 6)) days.push({date:iso(date),weekday});
      }
      if (lists.size >= 32) lists.delete(lists.keys().next().value);
      lists.set(key,days);
    }
    const days = lists.get(key);
    const exceptions = days.length >= 14 && obj(resource) ? weeklyExceptions(st,resource) : null, week = [];
    let total = 0, known = true;
    // Preserve addition order, including pool multiplication and fractions.
    // Representative values must never populate another day's detail cache.
    for (const day of days) {
      const ordinary = exceptions && !exceptions.has(day.date);
      let hours = ordinary ? week[day.weekday] : undefined;
      if (hours === undefined) {
        hours = supplyFor(st,ctx,resource,day.date).hours;
        if (ordinary) week[day.weekday] = hours;
      }
      if (hours === null) known = false;
      else total += hours * units;
    }
    if (obj(resource)) {
      if (totals.size >= 6) totals.delete(totals.keys().next().value);
      totals.set(key,known ? total : null);
      ranges.set(resource,totals);
    }
    return known ? total : null;
  }
  // Count each person's own work, and each booked unit of a pool. Other
  // projects remain occupied even when a search has hidden their cards.
  function resourceLoad(st, resource, items, start, end, {skipWeekend=false, context, includeAvailability=true} = {}) {
    if (!resource || !validDate(start) || !validDate(end) || end < start || (Date.parse(end)-Date.parse(start))/86400000 >= 3660) return null;
    const person = resource.type === "employee", pooled = resource.planningMode === "pool";
    if (["consumable","requirement"].includes(resource.planningMode)) return null;
    const units = pooled ? number(resource.quantity) : 1, ctx = context || calculationContext(st);
    const include = day => !skipWeekend || ![0,6].includes(new Date(day+"T12:00:00Z").getUTCDay());
    const available = includeAvailability && units !== null ? rangeSupply(st,ctx,resource,start,end,skipWeekend,units) : null;
    const known = available !== null;
    let planned = 0, plannedKnown = true;
    for (const item of indexedBookings(ctx,items,resource)) {
      if (!item.date || item.date < start || item.date > end || item.status === "geannuleerd" || !include(item.date)) continue;
      if (person) {
        if (arr(item.employeeIds).includes(resource.id)) { planned += productiveHours(st,item,resource,ctx); if(!effortKnown(st,item,ctx))plannedKnown=false; }
      } else {
        const booking = arr(item.resourceBookings).find(b=>b.resourceId===resource.id), span=interval(item);
        if (booking && span) planned += duration([span]) * (number(booking.quantity) ?? 1);else if(booking)plannedKnown=false;
      }
    }
    return { available:known ? round(available) : null, planned:plannedKnown?round(planned):null, ...(!plannedKnown?{knownPlanned:round(planned),plannedKnown:false}:{}), free:known&&plannedKnown ? round(available - planned) : null, pooled };
  }
  function metrics(st, selected = list(st), date = "", options = {}) {
    const items = arr(selected).filter(row => !date || row.date === date), res = options.context?.resources || resources(st);
    const ctx = options.context || calculationContext(st, res), assigned = new Map(items.map(row => [row, assignedHours(st, row, ctx)]));
    const demandItems = items.filter(row => row.demandMode !== "reservation"), knownItems = demandItems.filter(row => number(row.hours) !== null), unknownHoursCount = demandItems.length - knownItems.length, knownRequiredHours = round(knownItems.reduce((sum, row) => sum + Math.max(0, Number(row.hours)), 0)), requiredHours = unknownHoursCount ? null : knownRequiredHours, planned = round(items.reduce((sum, row) => sum + assigned.get(row), 0));
    const unknownAssignedCount = items.filter(row=>!effortKnown(st,row,ctx)).length;
    const demandGroups = new Map(), demandKey = row => JSON.stringify([row.projectId,row.date,row.workItemId || row.ganttTaskId || (row.demandMode === "reservation" ? "project" : row.id)]);
    for (const row of items) { const key = demandKey(row); if (!demandGroups.has(key)) demandGroups.set(key,{required:0,assigned:0,count:0,known:true}); const group = demandGroups.get(key); group.assigned += assigned.get(row); if (row.demandMode !== "reservation") { group.count++; if (number(row.hours) === null) group.known = false; else group.required += Math.max(0,Number(row.hours)); } }
    let unassigned = 0, overassigned = 0, unmappedAssignedHours = 0;
    for (const group of demandGroups.values()) { if (!group.count) unmappedAssignedHours += group.assigned; else if (group.known) { unassigned += Math.max(0,group.required-group.assigned); overassigned += Math.max(0,group.assigned-group.required); } }
    let roster = 0, rosterKnown = true, rosterTimesKnown = true, machineHours = 0, resourceHours = 0, unknownResourceCount = 0, unknownMachineCount = 0; const byResource = Object.create(null);
    // Availability belongs to the exact immutable render context, people and
    // days. Work selections are deliberately recalculated above and below.
    if (options.roster === false) {
      rosterKnown = rosterTimesKnown = false;
    } else {
      const departments = new Set(options.departmentId ? [department(st, options.departmentId)] : items.map(row => department(st, row.departmentId)).filter(Boolean)), people = res.filter(row => row.type === "employee" && row.active !== false && (!departments.size || departments.has(row.departmentId)));
      let days = date ? [date] : unique(items.map(row => row.date)).filter(validDate);
      if (!date && validDate(options.start) && validDate(options.end) && options.end >= options.start && (Date.parse(options.end) - Date.parse(options.start)) / 86400000 < 3660) { days = []; for (let day = options.start; day <= options.end; day = addDays(day, 1)) days.push(day); }
      if(options.skipWeekend)days=days.filter(day=>![0,6].includes(new Date(day+"T12:00:00Z").getUTCDay()));
      const rosterKey=JSON.stringify([people.map(resource=>resource.id),days]);
      const rosterAggregates=ctx.rosterAggregates||(ctx.rosterAggregates=new Map()), cachedRoster=rosterAggregates.get(rosterKey);
      if(cachedRoster){roster=cachedRoster.roster;rosterKnown=cachedRoster.rosterKnown;rosterTimesKnown=cachedRoster.rosterTimesKnown;}
      else{
        for (const day of days) for (const resource of people) { const supply = supplyFor(st, ctx, resource, day); if (supply.hours === null) rosterKnown = false; else roster += supply.hours; if (!supply.known) rosterTimesKnown = false; }
        if(rosterAggregates.size>=32)rosterAggregates.delete(rosterAggregates.keys().next().value);
        rosterAggregates.set(rosterKey,{roster,rosterKnown,rosterTimesKnown});
      }
    }
    for (const item of items) for (const booking of (Array.isArray(item.resourceBookings) ? item.resourceBookings : normalize(item).resourceBookings)) { const resource = ctx.byId.get(booking.resourceId), span = interval(item); if (!resource || ["consumable", "requirement"].includes(resource.planningMode)) continue; if(!span){unknownResourceCount++;if(resource.type === "machine")unknownMachineCount++;continue;} const hours = duration([span]); resourceHours += hours; if (resource.type === "machine") machineHours += hours; byResource[resource.id] ||= { hours: 0, quantityHours: 0 }; byResource[resource.id].hours = round(byResource[resource.id].hours + hours); byResource[resource.id].quantityHours = round(byResource[resource.id].quantityHours + hours * booking.quantity); }
    return { requiredHours, knownRequiredHours, requiredKnownCount: knownItems.length, unknownHoursCount, assignedHours: unknownAssignedCount ? null : planned, knownAssignedHours: planned, unknownAssignedCount, unassignedHours: unknownHoursCount || unknownAssignedCount ? null : round(unassigned), overassignedHours: unknownHoursCount || unknownAssignedCount ? null : round(overassigned), unmappedAssignedHours: round(unmappedAssignedHours), rosterHours: rosterKnown ? round(roster) : null, knownRosterHours: round(roster), rosterKnown, rosterTimesKnown, freeRosterHours: rosterKnown && !unknownAssignedCount ? round(roster - planned) : null, machineHours: unknownMachineCount ? null : round(machineHours), knownMachineHours: round(machineHours), resourceHours: unknownResourceCount ? null : round(resourceHours), knownResourceHours: round(resourceHours), unknownResourceCount, actualHours: round(items.reduce((sum, row) => sum + (number(row.actualHours) || 0), 0)), remainingHours: round(items.reduce((sum, row) => sum + (number(row.remainingHours) || 0), 0)), actualKnownCount: items.filter(row => number(row.actualHours) !== null).length, remainingKnownCount: items.filter(row => number(row.remainingHours) !== null).length, byResource, count: new Set(items.map(item=>item.nightShift?.id||item)).size };
  }
  function materialize(st, sourceIdOrItem, overrides = {}, context) {
    const passed = typeof sourceIdOrItem === "string" ? (context?.all || list(st)).find(row => row.id === sourceIdOrItem) : sourceIdOrItem, source = passed || {}, stored = context?.stored ? context.stored.get(source.id) : arr(st.planningAssignments).find(row => row.id === source.id);
    if (typeof sourceIdOrItem === "string" && !passed) throw new Error(tr("De bronregel bestaat niet meer. Vernieuw de planning."));
    const value = { ...clone(source), ...clone(overrides), dayPlanningVersion: 1 };
    if (!stored && ["gantt", "ganttV2"].includes(source.source)) {
      Object.assign(value, { id: `dp_${source.id}`, source: "manual", sourceAssignmentId: source.sourceAssignmentId || source.id, sourceDate: source.sourceDate || source.date, sourceDepartmentId: source.sourceDepartmentId || source.departmentId, sourceProjectId: source.sourceProjectId || source.projectId, sourceTaskId: source.sourceTaskId || source.ganttTaskId, sourceHours: number(source.sourceHours) ?? source.hours, hoursSource: "gantt-override" });
    } else { value.source ||= "manual"; value.hoursSource ||= value.sourceAssignmentId ? "gantt-override" : "manual-assignment"; }
    if (stored?.seriesId && Number(value.seriesRevision || 0) <= Number(stored.seriesRevision || 0)) { const previous=normalize(stored),updated=normalize(value); if([...PLAN_FIELDS,"title","notes"].some(key => JSON.stringify(previous[key]) !== JSON.stringify(updated[key]))) value.seriesException = true; }
    const result = normalize(value), resourceMap = context?.byId || new Map(resources(st).map(row => [row.id, row]));
    // Keep established reports and conflict helpers connected to the same data.
    for (const [field, types] of [["equipmentIds", ["machine", "equipment", "external"]], ["toolIds", ["tool"]], ["vehicleIds", ["vehicle"]], ["workspaceIds", ["workspace", "space"]]]) result[field] = unique(result.resourceBookings.filter(b => types.includes(resourceMap.get(b.resourceId)?.type)).map(b => b.resourceId));
    return result;
  }
  function reservation(st, fields) {
    const item = materialize(st, { ...clone(fields), source: "manual", hoursSource: "manual-assignment", demandMode: "reservation", dayPlanningVersion: 1 });
    for (const key of ORIGIN_FIELDS) delete item[key];
    return item;
  }
  function transfer(st, ids, targetProjectId, options = {}) {
    const operationId = str(options.operationId);
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(operationId) || !unique(ids).length || unique(ids).length !== ids.length || !st.projects?.byId?.[targetProjectId]) throw new Error(tr("Kies een geldige projectverplaatsing."));
    const items = [], demandPreservedIds = [], all = list(st);
    for (const id of ids) {
      const source = all.find(row => row.id === id);
      if (!source || source.projectId === targetProjectId || source.locked || source.releaseStatus === "released" || ["bezig", "gereed"].includes(source.status) || number(source.actualHours) > 0) throw new Error(tr("Begonnen, vastgezet of vrijgegeven werk kan niet naar een ander project worden verplaatst."));
      const current = materialize(st, source), occurrence = options.occurrence;
      const team = occurrence?.kind === "team" && arr(current.teamIds).includes(occurrence.resourceId) ? arr(current.teamSnapshots).find(s=>s.teamId===occurrence.resourceId) : null;
      if(occurrence && (ids.length !== 1 || !["employee","resource","team"].includes(occurrence.kind) || !(occurrence.kind === "employee" ? current.employeeIds.includes(occurrence.resourceId) : occurrence.kind === "team" ? team : current.resourceBookings.some(b => b.resourceId === occurrence.resourceId)))) throw new Error(tr("De gekozen toewijzing bestaat niet meer."));
      if(team && arr(current.teamSnapshots).some(s=>s.teamId!==team.teamId&&arr(current.teamIds).includes(s.teamId)&&(s.employeeIds.some(id=>team.employeeIds.includes(id))||s.resourceBookings.some(b=>team.resourceBookings.some(t=>t.resourceId===b.resourceId)))))throw new Error(tr("De ploeg deelt een toewijzing met een andere ploeg. Kies de afzonderlijke inzet of het hele werkpakket."));
      const movingPeople = team ? team.employeeIds : occurrence?.kind === "employee" ? [occurrence.resourceId] : [];
      const movingResources = team ? team.resourceBookings.map(b=>b.resourceId) : occurrence?.kind === "resource" ? [occurrence.resourceId] : [];
      const remainingPeople = occurrence ? current.employeeIds.filter(id=>!movingPeople.includes(id)) : current.employeeIds;
      const remainingResources = occurrence ? current.resourceBookings.filter(b=>!movingResources.includes(b.resourceId)) : current.resourceBookings;
      const partial = !!occurrence && (remainingPeople.length > 0 || remainingResources.length > 0);
      let moving = clone(current), movedId = current.id;
      if(partial){
        const remainder = clone(current);remainder.employeeIds = remainingPeople;remainder.resourceBookings = remainingResources;
        moving.employeeIds = movingPeople;moving.resourceBookings = current.resourceBookings.filter(b=>movingResources.includes(b.resourceId));moving.requiredPeople = moving.employeeIds.length;
        if(current.demandMode === "reservation" && moving.employeeIds.length && current.hours !== null){moving.hours = round(current.hours * moving.employeeIds.length / current.employeeIds.length);remainder.hours = round(current.hours-moving.hours);}
        else moving.hours = moving.employeeIds.length ? interval(current) ? assignedHours(st,moving) : null : 0;
        if(arr(remainder.teamSnapshots).length){remainder.teamIds=arr(remainder.teamIds).filter(teamId=>{const snap=remainder.teamSnapshots.find(s=>s.teamId===teamId);return snap&&snap.employeeIds.every(id=>remainingPeople.includes(id))&&snap.resourceBookings.every(b=>remainingResources.some(r=>r.resourceId===b.resourceId&&r.quantity>=b.quantity));});if(team){moving.teamSnapshots=[clone(team)];moving.teamIds=[team.teamId];}else{delete moving.teamSnapshots;moving.teamIds=[];}}
        items.push(materialize(st,remainder));if(current.demandMode !== "reservation")demandPreservedIds.push(current.id);movedId = `move_${operationId}_${items.length}`;
      }
      if (!partial && current.demandMode !== "reservation") {
        const demandId = `need_${operationId}_${current.id}`;
        if (all.some(row => row.id === demandId)) throw new Error(tr("Deze verplaatsing is al uitgevoerd. Vernieuw de planning."));
        const demand = normalize({ ...clone(current), id: demandId, startTime: "", endTime: "", employeeIds: [], resourceBookings: [], teamIds: [], equipmentIds: [], toolIds: [], vehicleIds: [], workspaceIds: [], requiredPeople: current.requiredPeople, demandMode: "demand", actualHours: null, remainingHours: current.remainingHours, releaseStatus: "concept", status: "gepland", locked: false });
        items.push(demand); demandPreservedIds.push(demandId);
      }
      const effort = partial ? moving.hours : interval(current) ? assignedHours(st,current) : ["daily-hours","total-hours"].includes(current.bookingMode) ? current.hours : current.employeeIds.length ? null : 0;
      const moved = reservation(st, { ...moving, id: movedId, projectId: targetProjectId, ganttTaskId: "", sourceTaskId: "", hours: effort, transferOperationId: operationId, transferFromAssignmentId: current.id, transferFromProjectId: source.projectId, transferFromTaskId: source.ganttTaskId || "" });
      delete moved.workItemId; delete moved.sourceTaskId;
      moved.requirements = [];
      if (moved.details) { moved.details.dependencyIds = []; moved.details.checklist = (moved.details.checklist || []).map(row => ({ ...row, done: false })); }
      items.push(options.shift ? shift(moved,options.shift) : moved);
    }
    return { items, replacingIds: ids, transferredIds: items.filter(row => row.projectId === targetProjectId && row.demandMode === "reservation").map(row => row.id), demandPreservedIds };
  }
  const SERIES_FIELDS = ["seriesId","seriesOccurrenceId","seriesIndex","seriesOriginalDate","seriesSourceId"];
  function createSeries(st, ids, options = {}) {
    const operationId = str(options.operationId), count = Number(options.count), every = str(options.interval || "7"), all = list(st);
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(operationId) || !Array.isArray(ids) || !ids.length || unique(ids).length !== ids.length || !Number.isInteger(count) || count < 1 || count > 52 || count * ids.length > 500 || !["1","7","14","month"].includes(every)) throw new Error(tr("Kies een geldige herhaling."));
    const items = [];
    for (const [sourceIndex,id] of ids.entries()) {
      const source = all.find(row => row.id === id);
      if (!source || source.locked || !validDate(source.date)) throw new Error(tr("De bronregel bestaat niet meer of is vastgezet."));
      const seriesId = `${operationId}_${sourceIndex}`;
      for (let index = 1; index <= count; index++) {
        let date = addDays(source.date,index * Number(every));
        if (every === "month") { const [year,month,day] = source.date.split("-").map(Number), last = new Date(Date.UTC(year,month+index,0)); last.setUTCDate(Math.min(day,last.getUTCDate())); date = iso(last); }
        const assignmentId = `repeat_${seriesId}_${index}`;
        if (all.some(row => row.id === assignmentId)) throw new Error(tr("Deze reeks bestaat al. Vernieuw de planning."));
        const item = reservation(st,{...clone(source),id:assignmentId,date,actualHours:null,remainingHours:null,releaseStatus:"concept",status:"gepland",locked:false,seriesId,seriesOccurrenceId:assignmentId,seriesIndex:index,seriesOriginalDate:date,seriesSourceId:source.id,seriesRevision:0,seriesException:false});
        delete item.overbooking; delete item.transferOperationId; delete item.transferFromAssignmentId; delete item.transferFromProjectId; delete item.transferFromTaskId;
        item.requirements = arr(source.requirements).map((r,i) => ({id:`${assignmentId}_r${i}`,type:r.type,label:r.label,status:"pending",critical:r.critical !== false}));
        if (item.details) { item.details.dependencyIds = []; item.details.checklist = arr(item.details.checklist).map(row => ({...row,done:false})); }
        items.push(item);
      }
    }
    return {items,removeIds:[],skipped:[]};
  }
  function editSeries(st, assignmentId, options = {}) {
    const all = list(st), source = all.find(row => row.id === assignmentId), scope = options.scope, patch = options.patch || {}, days = Number(options.days || 0), minutes = Number(options.minutes || 0), today = options.today || iso(new Date());
    const fields = ["title","notes","departmentId","startTime","endTime","hours","requiredPeople","employeeIds","resourceBookings","resourceRequirements","requirements","requiredSkills","location","bookingMode","breakOffsetMinutes","breakDurationMinutes"];
    if (!source?.seriesId || !["this","future"].includes(scope) || !obj(patch) || Object.keys(patch).some(key => !fields.includes(key)) || !Number.isInteger(days) || Math.abs(days) > 3650 || !Number.isInteger(minutes) || Math.abs(minutes) > 1440 || !validDate(today)) throw new Error(tr("Kies een geldige reeks en wijzigingsomvang."));
    const items = [], removeIds = [], skipped = [];
    const selected = scope === "this" ? [source] : all.filter(row => row.seriesId === source.seriesId && row.seriesIndex >= source.seriesIndex).sort((a,b) => a.seriesIndex-b.seriesIndex);
    for (const row of selected) {
      const protectedWork = row.locked || row.releaseStatus === "released" || ["bezig","gereed"].includes(row.status) || number(row.actualHours) > 0;
      const reason = protectedWork ? "protected" : scope === "future" && row.date < today ? "history" : scope === "future" && row.seriesException && row.id !== source.id ? "exception" : "";
      if (reason) { if (scope === "this") throw new Error(tr("Begonnen, vastgezet of vrijgegeven werk blijft behouden.")); skipped.push({id:row.id,reason}); continue; }
      if (options.remove === true) { removeIds.push(row.id); continue; }
      const item = normalize({...shift(row,{days,minutes}),...clone(patch),seriesRevision:(Number(row.seriesRevision)||0)+1,seriesException:scope === "this" || row.seriesException === true});
      items.push(item);
    }
    return {items,removeIds,skipped};
  }
  function shift(item, amount = {}, daysArg) { const options = typeof amount === "number" ? { minutes: amount, days: daysArg || 0 } : amount || {}, next = clone(item), days = Number(options.days || 0), minutes = Number(options.minutes || 0); if (item.seriesId && (days || minutes)) next.seriesException = true; if (days) next.date = addDays(item.date, days); if (minutes) { const span = interval(item); if (!span || span.start + minutes < 0 || span.end + minutes > 1440) return { ...next, startTime: "", endTime: "", shiftError: "Verplaatsing valt buiten de gekozen dag." }; next.startTime = timeString(span.start + minutes); next.endTime = timeString(span.end + minutes); } return next; }
  function bindNightTeams(st, after, reliefTeamId) {
    // Keep the original snapshots as provenance. A new binding also needs
    // an active master and every actual employee and resource in this shift.
    const history = arr(after.teamSnapshots), people = new Set(after.employeeIds);
    const amounts = new Map(after.resourceBookings.map(row => [row.resourceId, row.quantity]));
    const covered = team => team && team.employeeIds.every(id => people.has(id)) &&
      team.resourceBookings.every(row => amounts.get(row.resourceId) >= row.quantity);
    const active = new Set(crews(st).map(team => team.id));
    after.teamIds = arr(after.teamIds).filter(id => id !== reliefTeamId && active.has(id) &&
      covered(history.find(team => team.teamId === id)));
    if (!reliefTeamId || !active.has(reliefTeamId)) return;

    // Selecting a relief crew replaces people only. Never reserve another
    // machine or charge consumables again just to make a team label fit.
    const teams = root.CWSPlanboardTeams || root.parent?.CWSPlanboardTeams;
    let relief;
    try { relief = teams?.capture(st, reliefTeamId); }
    catch (error) { if (error.message === "TEAM_SNAPSHOT_INVALID") return; throw error; }
    if (!covered(relief) || relief.employeeIds.length !== people.size) return;
    const prior = history.find(team => team.teamId === reliefTeamId);
    if (prior) {
      if (prior.name !== relief.name || prior.employeeIds.length !== people.size || !covered(prior) ||
          prior.resourceBookings.length !== relief.resourceBookings.length ||
          prior.resourceBookings.some(a => !relief.resourceBookings.some(b => a.resourceId === b.resourceId && a.quantity === b.quantity))) return;
    } else {
      if (history.length >= 100) return;
      after.teamSnapshots = history.concat(relief);
    }
    after.teamIds.push(reliefTeamId);
  }
  // One logical shift with one or two day assignments. The shared interval
  // is explicit so legacy split rows never get joined by a guessed suffix.
  const shiftFields = ["id","startDate","endDate","startTime","endTime"];
  const invalidNight = "Controleer beide dagen van de nachtdienst. Wijzig de periode via de hele nachtdienst.";
  const nightStaffHours = ["travelHours","setupHours","overtimeHours"];
  const protectedNight = row => row.locked || row.actualHours>0 || ["bezig","gereed","geannuleerd"].includes(row.status);
  function nightBudget(first,second){
    const total={};
    for(const key of ["hours","remainingHours"]){
      if(second && (first[key]==null)!==(second[key]==null))return null;
      total[key]=first[key]==null?null:round(first[key]+(second?.[key]??0));
    }
    for(const key of nightStaffHours){
      if(first.staffPlan?.[key]==null&&second?.staffPlan?.[key]==null)continue;
      (total.staffPlan??={})[key]=round((first.staffPlan?.[key]??0)+(second?.staffPlan?.[key]??0));
    }
    return total;
  }
  function nightProblem(previous, proposed) {
    const rows = new Map(arr(proposed).map(row=>[row.id,row]));
    let before;
    for(const old of arr(previous)){
      if(!old?.nightShift)continue;
      const row=rows.get(old.id),key=old.nightShift.id;
      if(!row){
        // Only a whole-shift edit ending exactly at midnight may remove just
        // the continuation. Its root and totals are checked below as well.
        const root=rows.get(key);
        if(old.id===key+"_nacht" && old.nightShift.endTime!=="00:00" &&
            root?.nightShift?.id===key && root.nightShift.endTime==="00:00" && !protectedNight(old))continue;
        if(rows.has(old.nightShift.id)||rows.has(old.nightShift.id+"_nacht")||old.actualHours>0||old.locked||["bezig","gereed"].includes(old.status))return old.id;
        continue;
      }
      if(row.nightShift?.id!==old.nightShift.id)return old.id;
      if(protectedNight(old)&&
          shiftFields.some(key=>old.nightShift[key]!==row.nightShift[key]))return old.id;
      if(old.id===key && (old.nightShift.endTime==="00:00")!==(row.nightShift.endTime==="00:00")){
        before??=new Map(previous.map(item=>[item.id,item]));
        const was=before.get(key+"_nacht"),now=rows.get(key+"_nacht");
        if(old.nightShift.endTime==="00:00"){
          if(was||!now)return old.id;
        }else if(was?.nightShift?.id!==key||now)return old.id;
        const budget=nightBudget(old,was);
        if(!budget||JSON.stringify(budget)!==JSON.stringify(nightBudget(row,now)))return old.id;
      }
    }
    for(const row of rows.values()){
      const shift=row.nightShift;
      if(shift===undefined)continue;
      if(!obj(shift)||Object.keys(shift).length!==shiftFields.length||shiftFields.some(k=>typeof shift[k]!=="string"))return row.id;
      const start=timeMinutes(shift.startTime),end=timeMinutes(shift.endTime);
      if(!shift.id||!validDate(shift.startDate)||!validDate(shift.endDate)||addDays(shift.startDate,1)!==shift.endDate||
         start===null||end===null||start>=1440||end>=start)return row.id;
      const first=rows.get(shift.id),second=rows.get(shift.id+"_nacht");
      if(!first||!first.nightShift||first.date!==shift.startDate||first.startTime!==shift.startTime||first.endTime!=="24:00"||
         row!==first&&row!==second||shiftFields.some(k=>shift[k]!==first.nightShift[k]))return row.id;
      if(!end){ if(row!==first||second?.nightShift?.id===shift.id)return row.id;continue; }
      if(!second?.nightShift||shiftFields.some(k=>shift[k]!==second.nightShift[k])||
          second.carriedFromId!==first.id||second.date!==shift.endDate||second.startTime!=="00:00"||
          second.endTime!==shift.endTime||second.projectId!==first.projectId||second.departmentId!==first.departmentId||
          second.ganttTaskId!==first.ganttTaskId||second.sourceAssignmentId||
          (first.status==="geannuleerd")!==(second.status==="geannuleerd"))return row.id;
    }
    return "";
  }
  function nightParts(st,id){
    const row=arr(st.planningAssignments).find(row=>row.id===id);
    if(!row?.nightShift)return [];
    const key=row.nightShift.id,parts=arr(st.planningAssignments).filter(r=>r.nightShift?.id===key);
    if(nightProblem([],parts))return [];
    return parts.sort((a,b)=>a.date.localeCompare(b.date)).map(row=>normalizeStored(st,clone(row)));
  }
  function allocateNight(st,item,before,after){
    const start = timeMinutes(before.startTime), end = timeMinutes(after.endTime);
    // Allocate demand exactly once. Weight by crew working time so roster breaks count on the right day.
    const ctx = calculationContext(st), first = assignedHours(st, before, ctx), second = assignedHours(st, after, ctx);
    const share = first + second > 0 ? first / (first + second) : (1440 - start) / (1440 - start + end);
    for (const field of ["hours", "remainingHours"]) {
      if (before[field] === null) continue;
      before[field] = round(item[field] * share);
      after[field] = round(item[field] - before[field]);
    }
    if(item.staffPlan){
      before.staffPlan={...before.staffPlan};after.staffPlan={...after.staffPlan};
      for(const key of nightStaffHours)if(Number.isFinite(item.staffPlan[key])){
        before.staffPlan[key]=round(item.staffPlan[key]*share);
        after.staffPlan[key]=round(item.staffPlan[key]-before.staffPlan[key]);
      }
    }
    return [before, after];
  }
  function changeNightShift(st,id,changes={}){
    const parts=nightParts(st,id);
    if(!parts.length||parts.some(protectedNight)||!obj(changes)||
      Object.keys(changes).some(key=>!shiftFields.includes(key)||typeof changes[key]!=="string"))throw Error(tr(invalidNight));
    const [first,second]=parts,original=first.nightShift,shift={...original,...changes,id:first.id};
    if(shiftFields.every(key=>shift[key]===original[key]))return parts;
    first.date=shift.startDate;first.startTime=shift.startTime;first.nightShift=shift;
    if(!second && shift.endTime!=="00:00"){
      // Reuse the normal split including roster breaks, crew snapshots, source
      // identity, consumables, and collision checks for the continuation ID.
      delete first.nightShift;
      return splitNightShift(st,{...first,endTime:shift.endTime},null,{endDate:shift.endDate});
    }
    const total=nightBudget(first,second);
    if(!total)throw Error(tr(invalidNight));
    if(second && shift.endTime==="00:00"){
      if(nightProblem([],[first]))throw Error(tr(invalidNight));
      first.hours=total.hours;
      first.remainingHours=total.remainingHours;
      if(total.staffPlan)first.staffPlan={...first.staffPlan,...total.staffPlan};
      return [first];
    }
    if(second){second.date=shift.endDate;second.endTime=shift.endTime;second.nightShift={...shift};}
    if(nightProblem([],parts))throw Error(tr(invalidNight));
    return second?allocateNight(st,total,first,second):parts;
  }
  function splitNightShift(st, item, reliefIds=null, { reliefTeamId, endDate = addDays(item.date,1) } = {}) {
    const start = timeMinutes(item.startTime), end = timeMinutes(item.endTime);
    if (!validDate(item.date) || start === null || end === null || start >= 1440 || end >= start)
      throw new Error(tr("Kies een begintijd in de avond en een eerdere eindtijd op de volgende dag."));
    const nightSpan={start,end:1440+end};
    if(!validBookingBreak(item,nightSpan))throw Error(tr(invalidBreak));
    if (item.actualHours > 0) throw new Error(tr("Verdeel een dienst vóór het registreren van gewerkte uren."));
    if (arr(st.planningAssignments).some(existing=>existing.id === item.id + "_nacht"))
      throw new Error(tr("Voor dit werk bestaat al een boeking na middernacht. Open die dagboeking om deze aan te passen."));
    if (item.nightShift||!validDate(endDate)||endDate!==addDays(item.date,1)||item.seriesId)throw Error(tr(invalidNight));
    const nightShift={id:item.id,startDate:item.date,endDate,startTime:item.startTime,endTime:item.endTime};
    const before = normalize({ ...item, nightShift, endTime: "24:00" });
    if (end === 0) return [before];
    const resourcesById = new Map(resources(st).map(row => [row.id, row]));
    const after = normalize({ ...item, id: item.id + "_nacht", nightShift:{...nightShift}, date: endDate, actualHours:null, startTime: "00:00",
      carriedFromId: item.id, source: "manual", hoursSource: "manual-assignment",
      employeeIds: reliefIds ?? item.employeeIds,
      resourceBookings: item.resourceBookings.filter(b => resourcesById.get(b.resourceId)?.planningMode !== "consumable"),
      equipmentIds: [], toolIds: [], vehicleIds: [], workspaceIds: []
    });
    for (const key of [...ORIGIN_FIELDS,"overbooking","transferOperationId","transferFromAssignmentId","transferFromProjectId","transferFromTaskId"]) delete after[key];
    const pause=bookingBreak(item,nightSpan);
    if(pause){
      // A single overnight break may span the boundary. Each daily segment
      // carries only its own minutes, never a second copy of the full break.
      for(const [row,from,to] of [[before,start,1440],[after,1440,1440+end]]){
        const left=Math.max(from,pause.start),right=Math.min(to,pause.end);
        row.breakDurationMinutes=Math.max(0,right-left);
        row.breakOffsetMinutes=right>left?left-from:0;
      }
    }
    if (reliefTeamId || arr(after.teamIds).length) bindNightTeams(st, after, reliefTeamId);
    return allocateNight(st,item,before,after);
  }
  function splitWork(st, source, options) {
    const parent = materialize(st, source), hours = number(options.hours);
    if (parent.locked) throw new Error(tr("Ontgrendel het werkpakket voordat je het restwerk verdeelt."));
    if (hours === null || hours <= 0 || hours >= parent.hours) throw new Error(tr("Vul voor het nieuwe deel meer dan nul en minder dan het totaal aantal mensuren in."));
    if (!options.id || options.id === parent.id || list(st).some(row => row.id === options.id)) throw new Error(tr("Een werkpakket moet een unieke identiteit hebben."));
    const kept = normalize({ ...parent, hours: round(parent.hours - hours) });
    const part = normalize({
      id: options.id, carriedFromId: parent.id, projectId: parent.projectId, ganttTaskId: parent.ganttTaskId,
      title: parent.title, departmentId: parent.departmentId, date: options.date || parent.date,
      startTime: options.startTime || "", endTime: options.endTime || "", employeeIds: options.employeeIds || [],
      requiredPeople: Math.max(parent.requiredPeople || 0, (options.employeeIds || []).length),
      requiredSkills: clone(parent.requiredSkills || []), requirements: clone(parent.requirements),
      hours, dayPlanningVersion: 1, source: "manual", hoursSource: "manual-assignment",
      status: "gepland", releaseStatus: "concept", location: parent.location || "", notes: parent.notes || ""
    });
    if (parent.remainingHours !== null) {
      part.remainingHours = Math.min(hours, parent.remainingHours);
      kept.remainingHours = round(parent.remainingHours - part.remainingHours);
    }
    if(parent.staffPlan){
      kept.staffPlan={...parent.staffPlan};part.staffPlan={...parent.staffPlan};
      for(const key of ['travelHours','setupHours','overtimeHours'])if(Number.isFinite(parent.staffPlan[key])){
        part.staffPlan[key]=round(parent.staffPlan[key]*hours/parent.hours);
        kept.staffPlan[key]=round(parent.staffPlan[key]-part.staffPlan[key]);
      }
    }
    return [kept, part];
  }
  function splitRemaining(st, source, options = {}) {
    const item = materialize(st,source), remaining = number(item.remainingHours);
    if (item.locked) throw new Error(tr("Ontgrendel het werkpakket voordat je het restwerk verdeelt."));
    if (remaining === null || remaining <= 0) throw new Error(tr("Vul meer dan nul resterende mensuren in."));
    if (!validDate(options.date)||!interval(options)||options.date<item.date||options.date===item.date&&item.endTime&&options.startTime<item.endTime) throw new Error(tr("Kies een geldige datum en begin- en eindtijd voor het restwerk."));
    // Keep actuals solely on the original. Unrecorded actuals remain unknown.
    // Remaining execution hours are an estimate, not capped by the budget.
    const retained = item.hours===null ? item.actualHours : round(Math.max(item.actualHours??0,item.hours-remaining));
    const completed = normalize({ ...item, hours: retained, remainingHours: 0 });
    const revisedHours = retained===null?null:round(retained+remaining);
    const overrunHours = item.hours===null?null:round(Math.max(0,revisedHours-item.hours));
    const id = options.id || `${item.id}_rest_${options.date}_${str(options.startTime).replace(":", "")}`;
    if (list(st).some(row => row.id === id)) throw new Error(tr("Dit restwerk bestaat al op de gekozen datum en tijd."));
    const catalogue = new Map(resources(st).map(row => [row.id, row])), remainingBookings = options.resourceBookings ?? item.resourceBookings.filter(booking => catalogue.get(booking.resourceId)?.planningMode !== "consumable");
    const newItem = { ...clone(item), ...clone(options), resourceBookings: clone(remainingBookings), id, hours: remaining, actualHours: null, remainingHours: remaining, releaseStatus: "concept", locked: false, carriedFromId: item.id, source: "manual", hoursSource: "manual-assignment", status: "gepland" };
    for (const field of [...ORIGIN_FIELDS,...SERIES_FIELDS,"seriesException","seriesRevision","overbooking","nightShift","breakOffsetMinutes","breakDurationMinutes","rangeRootId","transferOperationId","transferFromAssignmentId","transferFromProjectId","transferFromTaskId"]) delete newItem[field];
    // Do not book the original trip, setup and overtime twice.
    if(newItem.staffPlan)for(const key of ["travelHours","setupHours","overtimeHours"])delete newItem.staffPlan[key];
    // Approval, inspections and reservations are scoped to the original work.
    for(const requirement of newItem.requirements){
      if(requirement.materialReservation||requirement.weldRevision){delete requirement.materialReservation;delete requirement.weldRevision;requirement.status="pending";}
    }
    return { completed, newItem: materialize(st, newItem), originalHours: item.hours, revisedHours, overrunHours, remainingHours: remaining };
  }
  function missingCertificate(item, title, employees) {
    return item.employeeIds.filter(id=>!arr(employees.get(id)?.planningCertificates).some(certificate=>
      certificate && norm(certificate.name)===norm(title) && validDate(certificate.validUntil) && certificate.validUntil>=item.date));
  }
  const SOFT_OVERBOOKING_CODES = ["EMPLOYEE_CONFLICT","RESOURCE_CONFLICT","DAILY_HOURS_EXCEEDED"];
  function overbookingSignature(st,item,code,resourceId,next=list(st)){
    const resource=resources(st).find(row=>row.id===resourceId),supply=resource?availability(st,resource,item.date):{},rows=next.filter(row=>row.date===item.date&&row.status!=="geannuleerd"&&(arr(row.employeeIds).includes(resourceId)||arr(row.resourceBookings).some(b=>b.resourceId===resourceId))).map(row=>[row.id,row.projectId,row.date,row.startTime,row.endTime,row.hours,row.bookingMode||"",...(row.breakDurationMinutes?[row.breakOffsetMinutes,row.breakDurationMinutes]:[]),unique(row.employeeIds).sort(),arr(row.resourceBookings).map(b=>[b.resourceId,b.quantity]).sort((a,b)=>a[0].localeCompare(b[0]))]).sort((a,b)=>a[0].localeCompare(b[0]));
    const raw=JSON.stringify([code,resourceId,item.date,resource?.planningMode,resource?.quantity,supply.hours,supply.intervals,supply.breaks,supply.blocked,rows]),lanes=[2166136261,3335557771,2246822507,3266489909,374761393,668265263,2654435761,1597334677];
    for(let i=0;i<raw.length;i++)for(let lane=0;lane<lanes.length;lane++)lanes[lane]=Math.imul(lanes[lane]^raw.charCodeAt(i),16777619+lane*2);
    return lanes.map(n=>(n>>>0).toString(16).padStart(8,"0")).join("");
  }
  function validate(st, proposed, options = {}) {
    const input = arr(proposed), all = list(st), existing = new Map(all.map(row => [row.id, row])), ctx = { ...calculationContext(st), all, stored: new Map(arr(st.planningAssignments).map(row => [row.id, row])) }, items = input.map(row => materialize(st, row, {}, ctx));
    const replacing = new Set(unique(options.replacingIds).concat(input.map(row => str(row.id)), items.map(row => row.id), items.map(row => row.sourceAssignmentId).filter(Boolean))), removed = new Set(unique(options.removeIds)), others = all.filter(row => !replacing.has(row.id) && !removed.has(row.id)), next = others.concat(items), res = ctx.byId, errors = [], warnings = [], fingerprints = new Set(), bookingIndex = new Map(), stockTotals = new Map(), dailyHours = new Map();
    for (const row of next) {
      if (row.status === "geannuleerd") continue;
      const span = interval(row), links = row.employeeIds.map(resourceId => ({ resourceId, quantity: 1 })).concat(row.resourceBookings);
      // Every reservation contributes once to its employee/day total. Reuse the
      // same authoritative roster context while checking each proposed booking.
      for (const employeeId of row.employeeIds) { const resource=res.get(employeeId); if(resource?.type!=="employee")continue; const key=JSON.stringify([employeeId,row.date]); dailyHours.set(key,(dailyHours.get(key)||0)+productiveHours(st,row,resource,ctx)); }
      for (const booking of links) {
        const resource = res.get(booking.resourceId); if (!resource) continue;
        if (resource.planningMode === "consumable") { stockTotals.set(resource.id, (stockTotals.get(resource.id) || 0) + Number(booking.quantity || 0)); continue; }
        if (!span || resource.planningMode === "requirement") continue;
        const key = JSON.stringify([resource.id, row.date]); if (!bookingIndex.has(key)) bookingIndex.set(key, []);
        const parts = subtract([span], resource.type === "employee" ? intervals(supplyFor(st, ctx, resource, row.date).breaks) : []);
        bookingIndex.get(key).push(...parts.map(part => ({ ...part, quantity: booking.quantity })));
      }
    }
    const issue = (severity, code, message, item, resourceId = "") => {
      let acknowledgement=null;
      if(severity==="error" && SOFT_OVERBOOKING_CODES.includes(code) && resourceId){const signature=overbookingSignature(st,item,code,resourceId,next);acknowledgement=next.find(row=>row.overbooking?.version===1&&arr(row.overbooking.checks).some(check=>check.code===code&&check.resourceId===resourceId&&check.signature===signature))?.overbooking||null;if(acknowledgement)severity="warning";}
      const target = severity === "error" ? errors : warnings, key = [severity, code, item?.id, resourceId, JSON.stringify(message)].join("|"); if (fingerprints.has(key)) return; fingerprints.add(key); target.push({ code, message: obj(message) ? tr(message.key, message.values) : tr(message), itemId: item?.id || "", resourceId,...(acknowledgement?{overridden:true,acknowledgedBy:acknowledgement.actor,acknowledgedAt:acknowledgement.at,reason:acknowledgement.reason}:{}) });
    };
    const invalidShift=nightProblem(all,next);
    if(invalidShift)issue("error","NIGHT_SHIFT_INVALID",invalidNight,{id:invalidShift});
    const warn = (code, message, item, resourceId) => issue(item.releaseStatus === "released" ? "error" : "warning", code, message, item, resourceId);
    const seen = new Set(), origins = new Map(), originIdentity = row => `origin:${originKey({ ...row, sourceDepartmentId: department(st, row.sourceDepartmentId) })}`;
    for (const row of next) if (row.sourceAssignmentId && row.status !== "geannuleerd") for (const key of [row.sourceAssignmentId, originIdentity(row)]) { if (!origins.has(key)) origins.set(key, []); origins.get(key).push(row); }
    for (let i = 0; i < items.length; i++) {
      const item = items[i], raw = input[i], before = existing.get(raw.id) || arr(st.planningAssignments).find(row => row.id === item.id), span = interval(item);
      if (!item.id || seen.has(item.id)) issue("error", "DUPLICATE_ID", "Een werkpakket moet een unieke identiteit hebben.", item); seen.add(item.id);
      if (!item.projectId || !Object.hasOwn(st.projects?.byId || {}, item.projectId)) issue("error", "PROJECT_REQUIRED", "Kies een bestaand project.", item);
      if (item.releaseStatus === "released" && !item.departmentId.trim()) issue("error", "DEPARTMENT_REQUIRED", "Kies voor vrijgave een afdeling.", item);
      if (!validDate(item.date)) issue("error", "DATE_INVALID", "Kies een geldige datum.", item);
      if (!validBookingBreak(item,span))issue("error","BREAK_INVALID",invalidBreak,item);
      if (raw.shiftError) issue("error", "OUTSIDE_DAY", raw.shiftError, item);
      if (raw.hours != null && number(raw.hours) === null || item.hours !== null && (item.hours < 0 || item.hours > 1e7)) issue("error", "HOURS_INVALID", "Benodigde mensuren moeten een niet-negatief getal zijn.", item);
      if (item.hours === null) warn("HOURS_UNKNOWN", "Benodigde mensuren zijn onbekend. Leg een schatting vast voordat dit werk wordt vrijgegeven.", item);
      if (!Number.isInteger(item.requiredPeople) || item.requiredPeople < 0 || item.requiredPeople > 10000) issue("error", "PEOPLE_INVALID", "Vul een geldig benodigd aantal mensen in.", item);
      for (const field of ["actualHours", "remainingHours"]) if (raw[field] != null && (number(raw[field]) === null || Number(raw[field]) < 0)) issue("error", "HOURS_INVALID", "Werkelijke en resterende uren moeten nul of positief zijn.", item);
      if ((item.startTime || item.endTime) && !span) issue("error", "TIME_INVALID", "De eindtijd moet na de begintijd liggen, binnen dezelfde dag.", item);
      if (!span && !["daily-hours","total-hours"].includes(item.bookingMode)) warn("TIME_REQUIRED", "Kies een begin- en eindtijd voordat dit werk wordt vrijgegeven.", item);
      if (before && !arr(options.authorizedTransfers).includes(before.id) && before.projectId !== item.projectId) issue("error", "SOURCE_CHANGED", "Het project van een bestaand werkpakket mag niet ongemerkt wijzigen.", item);
      if (before && !arr(options.authorizedTransfers).includes(before.id) && before.ganttTaskId !== item.ganttTaskId) issue("error", "SOURCE_CHANGED", "De bronactiviteit van een bestaand werkpakket mag niet ongemerkt wijzigen.", item);
      if (before?.sourceAssignmentId && !arr(options.authorizedTransfers).includes(before.id) && ORIGIN_FIELDS.some(key => JSON.stringify(before[key]) !== JSON.stringify(item[key]))) issue("error", "SOURCE_CHANGED", "De oorspronkelijke bronkoppeling moet behouden blijven.", item);
      if (before?.locked) { const normalizedBefore = normalize(before); if (item.status === "geannuleerd" && before.status !== "geannuleerd" || PLAN_FIELDS.some(key => JSON.stringify(normalizedBefore[key]) !== JSON.stringify(item[key]))) issue("error", "LOCKED", "Ontgrendel dit werkpakket voordat je de planning wijzigt.", item); }
      if (item.sourceAssignmentId && (origins.get(item.sourceAssignmentId)?.length > 1 || origins.get(originIdentity(item))?.length > 1)) issue("error", "DUPLICATE_SOURCE", "Deze bronregel is al uitgewerkt in een werkpakket.", item);
      if (item.status === "geannuleerd") continue;
      if (validDate(item.date) && globalNonWorking(st, item.date)) issue(item.releaseStatus === "concept" && !item.employeeIds.length && !item.resourceBookings.length ? "warning" : "error", "NON_WORKING_DAY", "Deze datum is geen werkdag volgens de bedrijfskalender.", item);
      if (item.requiredPeople > item.employeeIds.length) warn("MISSING_PEOPLE", messageTemplate("Nog {0} medewerker(s) nodig.", [item.requiredPeople - item.employeeIds.length]), item);
      if (item.demandMode !== "reservation" && item.hours > assignedHours(st, item, ctx) + 1e-6) warn("UNASSIGNED_HOURS", "Een deel van de benodigde mensuren is nog niet toegewezen.", item);
      if (item.hours > 0 && item.requiredPeople === 0) warn("CREW_REQUIRED", "Leg het benodigde aantal mensen vast.", item);
      for (const requirement of item.requirements) {
        if (requirement.type === "weld-inspection" &&
            (requirement.url && requirement.url !== weldInspectionUrl(requirement.url) || requirement.status === "ready" && !requirement.url)) {
          issue("error", "WELD_INSPECTION_LINK", "Vul de link naar de lasinspectie in WeldInspectPro in.", item);
        }
        const severity = (item.releaseStatus === "released" || ["bezig","gereed"].includes(item.status)) && requirement.critical !== false ? "error" : "warning";
        const title = requirement.label || tr("Benodigdheid");
        if (requirement.type === "certificate") {
          if (!item.employeeIds.length) issue(severity, "CERTIFICATE_UNASSIGNED", messageTemplate("Wijs een medewerker met {0} toe.", [title]), item);
          for (const id of missingCertificate(item,title,res)) {
            const employee=res.get(id);
            issue(severity,"CERTIFICATE_EXPIRED",messageTemplate("{0}: geen geldig {1} op de geplande datum.",[employee?.name||id,title]),item,id);
          }
        } else if (requirement.status !== "ready") {
          issue(severity,"REQUIREMENT_PENDING",messageTemplate(requirement.status==="blocked"?"{0}: geblokkeerd.":"{0}: nog niet bevestigd.",[title]),item);
        }
      }
      const model = st.ganttV2?.byProject?.[item.projectId], task = arr(model?.rows).find(row => str(row.id) === item.ganttTaskId), sched = model?.sched?.[item.ganttTaskId] || {};
      if (validDate(sched.start) && item.date < sched.start || validDate(sched.end) && item.date > sched.end) warn("OUTSIDE_GANTT_RANGE", "Het werkpakket valt buiten de periode van de bronactiviteit. De projectplanning is niet gewijzigd.", item);
      const neededSkills = unique(raw.requiredSkills || task?.requiredSkills).map(norm);
      for (const employeeId of item.employeeIds) {
        const resource = res.get(employeeId); if (!resource || resource.type !== "employee" || resource.active === false && !arr(options.preserveInactiveBookings).includes(item.id)) { issue("error", "EMPLOYEE_UNKNOWN", "Een gekozen medewerker bestaat niet of is niet actief.", item, employeeId); continue; }
        if (resource.active === false && arr(options.preserveInactiveBookings).includes(item.id)) continue;
        const supply = supplyFor(st, ctx, resource, item.date), dayHours = dailyHours.get(JSON.stringify([employeeId,item.date])) || 0;
        if (supply.hours !== null && dayHours > supply.hours + 1e-6) issue("error", "DAILY_HOURS_EXCEEDED", messageTemplate("{0}: meer uren ingepland dan beschikbaar volgens het dagrooster.", [resource.name]), item, employeeId);
        if (!span && item.bookingMode && supply.nonWorking) issue("error", "RESOURCE_UNAVAILABLE", messageTemplate("{0} is op deze dag niet beschikbaar.", [resource.name]), item, employeeId);
        const skills = (Array.isArray(resource.skills) ? resource.skills : str(resource.skills).split(/[,;]+/)).map(norm);
        if (neededSkills.some(skill => !skills.includes(skill))) warn("SKILL_UNCONFIRMED", messageTemplate("{0}: een vereiste vaardigheid is niet vastgelegd.", [resource.name]), item, employeeId);
      }
      const resourceLinks = item.employeeIds.filter(id => res.get(id)?.type === "employee" && res.get(id)?.active).map(resourceId => ({ resourceId, quantity: 1 })).concat(item.resourceBookings);
      for (const booking of resourceLinks) {
        const resource = res.get(booking.resourceId); if (!resource || resource.active === false && !arr(options.preserveInactiveBookings).includes(item.id)) { issue("error", "RESOURCE_UNKNOWN", "Een gekoppeld middel bestaat niet of is niet actief.", item, booking.resourceId); continue; }
        if (resource.active === false && arr(options.preserveInactiveBookings).includes(item.id)) continue;
        if (number(booking.quantity) === null || Number(booking.quantity) <= 0 || Number(booking.quantity) > 1e9) { issue("error", "QUANTITY_INVALID", "Een reservering moet een positieve hoeveelheid hebben.", item, resource.id); continue; }
        if (resource.type === "employee" && item.resourceBookings.some(b => b.resourceId === resource.id)) { issue("error", "RESOURCE_TYPE", "Koppel medewerkers via de mensenkeuze.", item, resource.id); continue; }
        if (resource.planningMode === "requirement") continue;
        const limit = resource.planningMode === "unique" || resource.type === "employee" ? 1 : resource.quantity;
        if (limit === null) { warn("QUANTITY_UNKNOWN", messageTemplate("{0}: de beschikbare hoeveelheid is niet vastgelegd.", [resource.name]), item, resource.id); continue; }
        if (resource.planningMode === "consumable") {
          const used = stockTotals.get(resource.id) || 0;
          if (used > limit + 1e-6) issue("error", "STOCK_EXCEEDED", messageTemplate("{0}: gereserveerde hoeveelheid {1} overschrijdt de vastgelegde voorraad {2}.", [resource.name, round(used), limit]), item, resource.id);
          continue;
        }
        if (!span) continue;
        const supply = supplyFor(st, ctx, resource, item.date), effective = subtract([span], resource.type === "employee" ? intervals(supply.breaks) : []);
        if (supply.nonWorking) issue("error", "RESOURCE_UNAVAILABLE", messageTemplate("{0} is op deze dag niet beschikbaar.", [resource.name]), item, resource.id);
        if (intervals(supply.blocked).some(block => effective.some(part => overlaps(part, block)))) issue("error", "RESOURCE_BLOCKED", messageTemplate("{0} is in dit tijdvak niet beschikbaar door onderhoud of afwezigheid.", [resource.name]), item, resource.id);
        if ((supply.known || supply.hasRosterLimits) && !supply.nonWorking && duration(subtract(effective, intervals(resource.type === "employee" ? supply.intervals : supply.reservationIntervals))) > 1e-6) issue("error", "OUTSIDE_ROSTER", messageTemplate("{0}: het tijdvak valt buiten het vastgelegde rooster.", [resource.name]), item, resource.id);
        if (!supply.known) warn("ROSTER_TIMES_UNKNOWN", messageTemplate("{0}: exacte roostertijden zijn nog niet vastgelegd.", [resource.name]), item, resource.id);
        const bookings = bookingIndex.get(JSON.stringify([resource.id, item.date])) || [];
        const events = bookings.flatMap(b => [{ time: b.start, delta: b.quantity }, { time: b.end, delta: -b.quantity }]).sort((a, b) => a.time - b.time || a.delta - b.delta); let used = 0, maximum = 0; for (const event of events) { used += event.delta; if (event.time < span.end && event.time >= span.start) maximum = Math.max(maximum, used); }
        // Include bookings already active at the start; touching endpoints do not overlap.
        maximum = Math.max(maximum, bookings.filter(b => b.start <= span.start && b.end > span.start).reduce((n, b) => n + b.quantity, 0));
        if (maximum > limit + 1e-6) issue("error", resource.type === "employee" ? "EMPLOYEE_CONFLICT" : "RESOURCE_CONFLICT", messageTemplate("{0}: gelijktijdige inzet {1} overschrijdt beschikbaar {2}.", [resource.name, round(maximum), limit]), item, resource.id);
        // The dailyHours check above uses productive minutes including the
        // booking break. Checking raw reserved slots again would count it twice.
      }
    }
    for (const problem of root.CWS_ActivityDetailsModel?.validate(st,items,others) || []) issue('error',problem.code,problem.message,{id:problem.itemId});
    for(const problem of (root.CWSPlanboardStaffing?.validateChanges(st,items,options)?.errors||[]))issue('error',problem.code,problem.message,{id:problem.itemId},problem.resourceId||'');
    return { ok: errors.length === 0, errors, warnings, items };
  }
  function applyToDraft(draft, values, options = {}) {
    const removeIds = new Set(unique(options.removeIds)), existing = list(draft);
    for (const id of removeIds) { const current = existing.find(row => row.id === id); if (current?.locked) return { ok: false, errors: [{ code: "LOCKED", itemId: id, message: "Ontgrendel dit werkpakket voordat je het verwijdert." }], warnings: [], items: [] }; if (current && !arr(draft.planningAssignments).some(row => row.id === id)) return { ok: false, errors: [{ code: "SOURCE_REQUIRED", itemId: id, message: "Een bronactiviteit kan niet via de dagplanning worden verwijderd." }], warnings: [], items: [] }; }
    const result = validate(draft, values, { ...options, removeIds: [...removeIds] });
    if (!result.ok || options.allowWarnings === false && result.warnings.length) return { ...result, ok: false };
    const replaced = new Set(unique(options.replacingIds).concat(result.items.map(row => row.id))), incoming = new Map(result.items.map(row => [row.id, row]));
    draft.planningAssignments = arr(draft.planningAssignments).filter(row => !removeIds.has(row.id)).flatMap(row => incoming.has(row.id) ? [clone(incoming.get(row.id))] : replaced.has(row.id) ? [] : [row]);
    const stored = new Set(draft.planningAssignments.map(row => row.id)); for (const row of result.items) if (!stored.has(row.id)) { draft.planningAssignments.push(clone(row)); stored.add(row.id); }
    return result;
  }
  const api = { version: 1, validBookingBreak, bookingBreak, weldInspectionUrl, weldInspectionTarget, resources, crews, missingCertificate, normalize, normalizeStored, list, sourceTasks, resourceOpenings, resourceLoad, metrics, validate, applyToDraft, materialize, reservation, transfer, SOFT_OVERBOOKING_CODES, overbookingSignature, createSeries, editSeries, SERIES_FIELDS, shift, splitNightShift, nightParts, nightProblem, changeNightShift, splitRemaining, splitWork, availability, calculationContext, renderContext, effortKnown, assignedHours, productiveHours, validDate, iso, isoWeekMeta, isoWeekStart, addDays, timeMinutes, timeString, globalNonWorking, department, PLAN_FIELDS, ORIGIN_FIELDS };
  root.CWS_DayPlanningModel = api;
})(typeof window !== "undefined" ? window : globalThis);
