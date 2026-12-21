/* Read-only dashboard projection of the current authorised company state.
   The separate work order module and its authorisation are not needed here. */
(() => {
  'use strict';
  const list = value => Array.isArray(value) ? value : [];
  const text = value => String(value ?? '').trim();
  const lower = value => text(value).toLowerCase();
  const valid = row => row && !row.deleted && !row.deletedAt && !row.isDeleted &&
    !row.archived && !row.archivedAt && lower(row.status) !== 'geannuleerd';
  const date = value => window.CWS_DayPlanningModel.validDate(value) ? value : '';
  const clock = value => /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/.test(value) ? value : '';

  function collect(st, options = {}) {
    const cws = window.CWS, company = window.CWSCompany;
    const identity = company?.get?.(), user = cws?.getCurrentUser?.(), storage = cws?.storageStatus;
    const email = lower(identity?.email), result = {linked:false, items:[]};
    if (!st || !email || !identity.companyId || email !== lower(user?.email) ||
        identity.supportSession || user.supportReadOnly || user.active === false || user.active === 0 ||
        user.accessScope === 'projects' || company.planningOnly?.() || storage?.projectAccessChanged ||
        storage?.accessMissing || (storage?.companyId && storage.companyId !== identity.companyId) ||
        window.document?.body?.dataset.companyBlocked === 'true') return result;
    const gantt = company.moduleAllowed('gantt'), board = company.moduleAllowed('capaciteit-dagplanning');
    if (!gantt && !board) return result;

    // Use the same employee catalogue and direct ID links as the Gantt filter.
    // Free text names or a guessed account from the project data are never identities.
    const employees = window.CWS_DayPlanningModel.resources(st);
    const ids = new Set(employees.filter(r => valid(r) && r.type === 'employee' &&
      r.active && lower(r.email) === email).map(r => text(r.id)).filter(Boolean));
    if (!ids.size) return result;
    result.linked = true;
    const mine = id => ids.has(text(id));
    const assigned = row => row && (mine(row.resourceId || row.resource) ||
      list(row.employeeIds).some(mine) || list(row.resourceIds).some(mine) ||
      list(row.ownerIds).some(mine) || list(row.resourceBookings).some(b => mine(b?.resourceId)));

    const from = date(options.from), to = date(options.to);
    if ((options.from && !from) || (options.to && !to) || (from && to && from > to)) return result;
    const projects = new Map(), days = new Map();
    for (const [pid, project] of Object.entries(st.projects?.byId || {})) {
      if (!valid(project) || !pid || st.projectTrash?.[pid] || (project.id != null && text(project.id) !== pid) ||
          (options.projectId && pid !== text(options.projectId))) continue;
      if (!cws.hasPermission('view_planning',{projectId:pid}) && !cws.hasPermission('view_projects',{projectId:pid})) continue;
      projects.set(pid, {projectId:pid, projectName:text(project.name), projectNr:text(project.nr || project.number || project.code)});
    }

    function overlaps(start, end) {
      if (!from && !to) return true;
      if (!start || (from && end < from) || (to && start > to)) return false;
      if (start === end || !from || !to || !cws.calendar?.isNonWorkingDate) return true;
      // Like the mobile agenda, a multi-day task spanning a weekend is not
      // scheduled work on that weekend. Explicit single-day shifts still count.
      const last = end < to ? end : to;
      for (let d = start > from ? start : from; d <= last;) {
        if (!days.has(d)) days.set(d,!cws.calendar.isNonWorkingDate(st,d));
        if (days.get(d)) return true;
        if (d === last) break;
        d = window.CWS_DayPlanningModel.addDays(d,1);
      }
      return false;
    }
    function add(pid, row, taskId, booking, meta, start, end) {
      if (!overlaps(start,end)) return;
      const project = projects.get(pid);
      const status = text(row?.status || row?.taskStatus || meta?.workStatus || booking?.status);
      const progress = Math.max(0,Math.min(100,Number(row?.progress ?? booking?.progress) || 0));
      result.items.push({
        ...project, source:taskId ? 'gantt' : 'planbord', taskId, assignmentId:text(booking?.id),
        title:text(row?.name || row?.title || booking?.title || booking?.name || meta?.title ||
          project.projectName || project.projectNr || taskId || pid),
        start, end, startTime:clock(booking?.startTime || row?.startTime), endTime:clock(booking?.endTime || row?.endTime),
        progress, status, done:progress === 100 || lower(status) === 'gereed'
      });
    }

    // Index personal bookings once. A task ID is only unique within one project.
    const linked = new Map(), seen = new Set(), bookedWork = new Set();
    if (board) for (const booking of list(st.planningAssignments)) {
      const pid = text(booking?.projectId);
      if (!projects.has(pid) || !valid(booking) || !assigned(booking)) continue;
      const key = JSON.stringify([pid,booking.id]);
      if (booking.id && seen.has(key)) continue;
      seen.add(key);
      const workId = text(booking.workItemId), prefix = 'T:' + pid + ':';
      const taskId = workId ? (workId.startsWith(prefix) ? workId.slice(prefix.length) : '') :
        text(booking.ganttTaskId || booking.sourceTaskId);
      if (taskId && gantt) {
        if (!linked.has(pid)) linked.set(pid,new Map());
        const index = linked.get(pid);
        if (!index.has(taskId)) index.set(taskId,[]);
        index.get(taskId).push(booking);
      } else {
        const day = date(booking.date);
        const id = workId || 'P:' + pid;
        bookedWork.add(JSON.stringify([pid,id]));
        add(pid,null,'',booking,st.projects.byId[pid].planWork?.byId?.[id],day,day);
      }
    }
    for (const pid of projects.keys()) {
      const model = gantt && st.ganttV2?.byProject?.[pid];
      const work = board && st.projects.byId[pid].planWork?.byId;
      const index = linked.get(pid);
      if (model && !model._previewOnly && !model._revision) for (const row of list(model.rows)) {
        const id = text(row?.id);
        if (!id || !valid(row) || row.type === 'summary' || row.type === 'phase') continue;
        const meta = work?.['T:' + pid + ':' + id], bookings = index?.get(id) || [];
        const direct = assigned(row) || assigned(meta);
        if (!direct && !bookings.length) continue;
        index?.delete(id);
        const sc = model.sched?.[id];
        const start = date(sc?.start || row.start || row.startDate);
        const end = date(sc?.end || row.end || row.endDate) || start;
        const dated = start && start <= end && (!row.unscheduled || (date(sc?.start) && date(sc?.end)));
        // A direct owner sees the complete Gantt period. A colleague linked
        // only by bookings sees just their own dates, never the gap between.
        const whole = (direct && dated) || !bookings.length || bookings.some(a => !date(a.date));
        if (whole) {
          const shift = dated && start === end && bookings.length === 1 && bookings[0].date === start ? bookings[0] : null;
          add(pid,row,id,shift,meta,dated ? start : '',dated ? end : '');
        }
        const shown = new Set();
        for (const booking of bookings) {
          const d = date(booking.date);
          if (!d || (whole && dated && d >= start && d <= end &&
              (start === end || !cws.calendar?.isNonWorkingDate?.(st,d)))) continue;
          const shift = [d,clock(booking.startTime),clock(booking.endTime)].join('/');
          if (shown.has(shift)) continue;
          shown.add(shift);
          add(pid,row,id,booking,meta,d,d);
        }
      }
      // A detached but still booked shift remains visible on the plan board.
      for (const bookings of index?.values() || []) for (const booking of bookings) {
        const d = date(booking.date);
        add(pid,null,'',booking,null,d,d);
      }
      if (work) for (const [id,meta] of Object.entries(work)) {
        if (!(meta?.loose || id === 'P:' + pid) || !assigned(meta) || bookedWork.has(JSON.stringify([pid,id]))) continue;
        add(pid,null,'',null,meta,'','');
      }
    }
    result.items.sort((a,b) => (a.start || '9999-12-31').localeCompare(b.start || '9999-12-31') ||
      a.startTime.localeCompare(b.startTime) || a.projectNr.localeCompare(b.projectNr) || a.title.localeCompare(b.title));
    return result;
  }
  window.CWSMyWorkR16 = Object.freeze({collect});
})();
