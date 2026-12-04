/* Shared server allocator: scoped Gantt saves and day-source verification use
 * the same established formula. Incoming derived caches are not authority. */
import '../../js/core/capacity-r02-model.js';
const list = value => Array.isArray(value) ? value : [];
const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
const norm = value => String(value || '').trim().toLowerCase();
const round = value => Math.round((Number(value) || 0) * 1_000_000) / 1_000_000;
const number = value => { const n = parseFloat(String(value ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const summary = row => ['summary', 'phase'].includes(row?.type);
const reject = message => { throw Object.assign(new Error(message), { status: 400, code: 'GANTT_DATE_RANGE_INVALID' }); };
export function ganttWorkdays(state, start, end, onInvalid = reject) {
  if (!validDate(start) || !validDate(end) || end < start) return [];
  const count = Math.floor((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  if (count > 3660) onInvalid('De planningsperiode is te lang.');
  const days = [];
  for (let offset = 0; offset < count; offset++) { const day = new Date(Date.parse(start) + offset * 86400000).toISOString().slice(0, 10); if (!globalThis.CWS_CapacityModel.globalNonWorking(state, day)) days.push(day); }
  return days;
}

// Reproduce the established store allocator for affected projects only. Other
// project sources and historical unlinked totals must survive a scoped save.
export function calculateProjectSources(state, projectId, { onInvalid = reject } = {}) {
  const groups = new Map(), model = state.ganttV2?.byProject?.[projectId] || {};
  for (const row of list(model.rows)) {
    if (summary(row) || row.milestone) continue;
    const schedule = model.sched?.[row.id] || {}, start = String(schedule.start || '').slice(0, 10), end = String(schedule.end || '').slice(0, 10);
    if (!validDate(start) || !validDate(end) || end < start) continue;
    const days = ganttWorkdays(state, start, end, onInvalid);
    const dept = String(row.department || row.dept || row.afdeling || '(Geen)').trim() || '(Geen)';
    const mode = ['manual', 'handmatig', 'manual-override', 'task-hours'].includes(norm(row.hoursMode || row.hoursSource || row.allocationMode)) ? 'manual' : 'auto';
    if (!groups.has(dept)) groups.set(dept, []);
    groups.get(dept).push({ row, start, end, days, mode, explicit: mode === 'manual' ? Math.max(0, number(row.manualHours ?? row.hours)) : 0,
      weight: days.length ? (Number.isFinite(row.dailyHoursBaseWeight) && row.dailyHoursBaseWeight >= 0 ? row.dailyHoursBaseWeight : Math.max(1, Number(row.allocationWeight || row.weight || days.length) || days.length || 1)) : 0 });
  }
  const sources = {}, validation = [], project = state.projects?.byId?.[projectId] || {};
  for (const [dept, tasks] of groups) {
    const seen = new Set();
    let total = list(state.projects?.deptHours).filter(row => String(row.projectId || row.project) === projectId && String(row.deptId || row.dept || row.department || '(Geen)').trim() === dept).reduce((sum, row) => { const key = String(row.id || row.rowId || `${projectId}|${dept}|${Math.max(0, number(row.hours))}`); if (seen.has(key)) return sum; seen.add(key); return sum + Math.max(0, number(row.hours)); }, 0);
    if (total <= 0) total = Math.max(0, number(project.deptHours?.[dept]));
    if (total <= 0) total = Math.max(0, number(project.requiredDeptHours?.[dept])); total = round(total);
    const explicit = tasks.reduce((sum, task) => sum + (task.days.length && task.mode === 'manual' ? task.explicit : 0), 0);
    const automatic = tasks.filter(task => task.days.length && task.mode !== 'manual');
    const allWeight = tasks.reduce((sum, task) => sum + task.weight, 0) || tasks.length || 1, emptyWeight = automatic.reduce((sum, task) => sum + task.weight, 0) || automatic.length || 1;
    for (const task of tasks) {
      let hours = 0, allocationMode = 'none';
      if (task.mode === 'manual') { hours = task.explicit; allocationMode = 'manual-override'; }
      else if (total > 0 && automatic.length) { hours = Math.max(0, total - explicit) * task.weight / emptyWeight; allocationMode = 'project-dept-hours-auto'; }
      else if (total > 0 && explicit <= 0) { hours = total * task.weight / allWeight; allocationMode = 'project-dept-hours-auto'; }
      const baseTaskHours = task.days.length ? round(hours) : 0, perDay = task.days.length ? round(baseTaskHours / task.days.length) : 0;
      const dayHours = Object.fromEntries(task.days.map(day => [day, perDay])), overrides = object(task.row.dailyHoursOverrides) ? task.row.dailyHoursOverrides : {};
      for (const [day, value] of Object.entries(overrides)) if (validDate(day) && day >= task.start && day <= task.end && Number.isFinite(value) && value >= 0) dayHours[day] = value;
      const taskHours = round(Object.values(dayHours).reduce((sum, value) => sum + value, 0));
      for (const [day, amount] of Object.entries(dayHours)) if (amount || own(overrides, day)) {
        ((sources[day] ||= {})[dept] ||= []).push({ projectId, taskId: task.row.id, rowId: task.row.id, taskName: task.row.name || task.row.id, phaseId: task.row.parent || '', resourceId: task.row.resourceId || '', start: task.start, end: task.end, dept, hours: amount, taskHours, baseTaskHours, dailyOverride: own(overrides, day), projectDeptHoursTotal: total, manualOverrideHours: task.mode === 'manual' ? task.explicit : 0, workdays: task.days.length, allocationMode, hoursSource: own(overrides, day) ? 'task-day-override' : task.mode === 'manual' ? 'manual-override' : 'project-dept-hours' });
      }
    }
    const manual = tasks.reduce((sum, task) => sum + (task.mode === 'manual' ? task.explicit : 0), 0);
    validation.push({ projectId, dept, projectDeptHours: total, manualOverrideHours: manual, hasManualOverride: manual > 0 });
  }
  return { sources, validation };
}
