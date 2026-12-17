var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* R02 calendar and dependency engine. Pure functions; no storage or UI writes. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const LIMIT = 36600;
  function isoDate(value) {
    const text = String(value || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const time = Date.parse(text + "T00:00:00Z");
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === text ? text : null;
  }
  function add(iso, days) { return new Date(Date.parse(iso + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10); }
  function nearest(iso, isWorking, direction = 1) {
    if (!isoDate(iso)) throw new Error(CWSL.t("Ongeldige planningsdatum."));
    let cursor = iso;
    for (let count = 0; count < LIMIT; count++, cursor = add(cursor, direction)) if (isWorking(cursor)) return cursor;
    throw new Error(CWSL.t("Geen werkbare dag gevonden in de ingestelde kalender."));
  }
  function shift(iso, amount, isWorking) {
    const delta = Math.trunc(Number(amount) || 0);
    const direction = delta < 0 ? -1 : 1;
    let cursor = nearest(iso, isWorking, direction);
    for (let count = 0; count < Math.abs(delta); count++) cursor = nearest(add(cursor, direction), isWorking, direction);
    return cursor;
  }
  function dates(start, end, isWorking) {
    if (!isoDate(start) || !isoDate(end) || end < start) return [];
    const out = [];
    for (let cursor = start, count = 0; cursor <= end && count < LIMIT; cursor = add(cursor, 1), count++) if (isWorking(cursor)) out.push(cursor);
    return out;
  }
  function parse(raw) {
    return String(raw || "").split(/[;,]+/).map(x => x.trim()).filter(Boolean).map(part => {
      const match = part.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
      return match ? { id:match[1].trim(), type:match[2].toUpperCase(), lag:Number(match[3] || 0) } : { id:part, type:"FS", lag:0 };
    });
  }
  function encode(relations) {
    const seen = new Set();
    return (relations || []).map(x => typeof x === "string" ? { id:x, type:"FS", lag:0 } : x).filter(x => x && x.id && !seen.has(x.id) && seen.add(x.id)).map(x => `${x.id}${/^(FS|SS|FF|SF)$/.test(x.type) ? x.type : "FS"}${Number(x.lag) ? (Number(x.lag) > 0 ? "+" : "") + Math.trunc(Number(x.lag)) : ""}`).join(";");
  }
  const endOffset = node => Math.max(0, Number(node.duration || 0) - 1);
  function edgeWeight(pred, target, type, lag) {
    const p = endOffset(pred), t = endOffset(target), l = Number(lag || 0);
    return type === "SS" ? l : type === "FF" ? p + l - t : type === "SF" ? l - t : p + 1 + l;
  }
  function buildNetwork(model, isWorking, trackSummaryStarts = false) {
    const all = model.rows || [], byAll = new Map(all.map(row => [String(row.id), row]));
    const nodes = new Map(all.filter(row => row.type !== "summary" && !(row.unscheduled===true&&(!isoDate(model.sched?.[row.id]?.start)||!isoDate(model.sched?.[row.id]?.end)))).map(row => {
      const sc = model.sched?.[row.id] || {};
      const start = isoDate(sc.start), end = isoDate(sc.end);
      const duration = row.milestone ? 0 : Math.max(1, Number(sc.workdays || row.duration || row.days) || dates(start, end, isWorking).length || 1);
      return [String(row.id), { id:String(row.id), row, start, end, duration, incoming:[], outgoing:[] }];
    }));
    const errors = [];
    for (const node of nodes.values()) {
      if (!node.start || !node.end || node.end < node.start) errors.push(`Ongeldige datum bij ${node.row.name || node.id}.`);
      for (const rel of parse(node.row.predecessor)) {
        let sources = nodes.has(rel.id) ? [nodes.get(rel.id)] : [];
        const summary = byAll.get(rel.id);
        let startGroup;
        if (!sources.length && summary?.type === "summary") {
          const index = all.indexOf(summary), descendants = [];
          for (let i = index + 1; i < all.length && Number(all[i].level || 0) > Number(summary.level || 0); i++) if (nodes.has(String(all[i].id))) descendants.push(nodes.get(String(all[i].id)));
          const endBound = rel.type[0] === "F";
          const boundary = descendants.map(x => x.start).filter(Boolean).sort()[0];
          // A move may change which child starts a phase. Visit all children
          // before the successor, then evaluate the earliest updated start.
          if (!endBound && trackSummaryStarts) startGroup = descendants.map(child => child.id);
          sources = endBound || startGroup ? descendants : descendants.filter(x => x.start === boundary);
        }
        if (!sources.length) { errors.push(`Voorganger ${rel.id} van ${node.row.name || node.id} ontbreekt of heeft geen planbare taken.`); continue; }
        for (const source of sources) {
          const edge = { from:source.id, to:node.id, type:rel.type, lag:rel.lag, weight:edgeWeight(source, node, rel.type, rel.lag) };
          if (startGroup) edge.startGroup = startGroup;
          source.outgoing.push(edge); node.incoming.push(edge);
        }
      }
    }
    const counts = new Map([...nodes].map(([id, n]) => [id, n.incoming.length]));
    const ready = [...nodes.keys()].filter(id => counts.get(id) === 0), order = [];
    while (ready.length) {
      const id = ready.shift(); order.push(id);
      for (const edge of nodes.get(id).outgoing) { counts.set(edge.to, counts.get(edge.to) - 1); if (counts.get(edge.to) === 0) ready.push(edge.to); }
    }
    if (order.length !== nodes.size) errors.push("Circulaire afhankelijkheid: planning is niet gewijzigd.");
    return { nodes, order, errors };
  }
  function earliestStart(node, schedule, isWorking) {
    let start = nearest(node.start, isWorking);
    for (const edge of node.incoming) {
      if (edge.startGroup && edge.from !== edge.startGroup[0]) continue;
      const pred = schedule[edge.from];
      const boundary = edge.startGroup
        ? edge.startGroup.reduce((min, id) => schedule[id].start < min ? schedule[id].start : min, pred.start)
        : edge.type[0] === "F" ? pred.end : pred.start;
      const offset = edge.type === "FS" ? 1 : edge.type === "SS" ? 0 : -endOffset(node);
      const target = shift(boundary, edge.lag + offset, isWorking);
      if (target > start) start = target;
    }
    return start;
  }

  // The user has already positioned each edited task. Only push a successor
  // when its existing slack is exhausted. Return a patch so rejected edits
  // cannot leave partial changes in the editor or in revision snapshots.
  function rescheduleSuccessors(model, editedIds, isWorking) {
    const graph = buildNetwork(model, isWorking, true);
    if (graph.errors.length) return { ok:false, errors:graph.errors };
    const edited = new Set(editedIds.map(String));
    const moved = new Map(), warnings = [], schedule = { ...model.sched };
    for (const id of graph.order) {
      const node = graph.nodes.get(id), row = node.row;
      if (!edited.has(id) && !node.incoming.some(edge => edited.has(edge.from) || moved.has(edge.from))) continue;
      const start = earliestStart(node, schedule, isWorking);
      if (start === node.start) continue;
      // Only a deliberate edit may override a link. Leave the chosen dates
      // in schedule so downstream tasks follow the actual, not suggested, end.
      if (edited.has(id) && !row.locked) {
        if (!isWorking(node.start)) return {ok:false, errors:[CWSL.t("Deze datum is niet planbaar volgens de bedrijfskalender. Kies een werkdag of wijzig de kalender bij Instellingen.")]};
        warnings.push({ id, name:row.name || id, start:node.start, earliest:start });
        continue;
      }
      const started = Number(row.progress) > 0 || ["In uitvoering", "Gereed"].includes(row.status);
      if (row.locked || started) {
        return {ok:false, reason:row.locked ? "locked" : "started",
          name:row.name || id, earliest:start};
      }
      const end = shift(start, endOffset(node), isWorking);
      schedule[id] = { start, end, workdays:node.duration, explicitRange:true };
      moved.set(id, schedule[id]);
    }
    return {ok:true, moved, warnings};
  }
  function recalculate(model, isWorking) {
    const next = JSON.parse(JSON.stringify(model));
    const graph = buildNetwork(next, isWorking);
    if (graph.errors.length) return { ok:false, errors:graph.errors, model:next, changed:0 };
    let changed = 0;
    for (const id of graph.order) {
      const node = graph.nodes.get(id), old = next.sched[id];
      const start = earliestStart(node, next.sched, isWorking);
      const end = shift(start, endOffset(node), isWorking);
      if (node.row.locked && (start !== old.start || end !== old.end)) return { ok:false, errors:[`Vergrendelde taak ${node.row.name || id} voldoet niet aan de afhankelijkheden.`], model:next, changed:0 };
      if (start !== old.start || end !== old.end) changed++;
      next.sched[id] = { ...old, start, end, workdays:node.duration, explicitRange:true };
      node.row.duration = node.duration;
    }
    return { ok:true, errors:[], model:next, changed };
  }
  function criticalPath(model, isWorking) {
    const graph = buildNetwork(model, isWorking);
    if (graph.errors.length || !graph.nodes.size) return { ok:!graph.errors.length, errors:graph.errors, ids:[], tasks:[] };
    const origin = [...graph.nodes.values()].map(n => n.start).sort()[0];
    function coordinate(iso) { return iso >= origin ? dates(origin, iso, isWorking).length - 1 : -(dates(iso, origin, isWorking).length - 1); }
    let finish = 0;
    for (const id of graph.order) {
      const node = graph.nodes.get(id);
      node.early = coordinate(node.start);
      for (const edge of node.incoming) node.early = Math.max(node.early, graph.nodes.get(edge.from).early + edge.weight);
      node.finish = node.early + endOffset(node); finish = Math.max(finish, node.finish);
    }
    for (const id of graph.order.slice().reverse()) {
      const node = graph.nodes.get(id); node.late = finish - endOffset(node);
      for (const edge of node.outgoing) node.late = Math.min(node.late, graph.nodes.get(edge.to).late - edge.weight);
      node.float = node.late - node.early;
    }
    const tasks = [...graph.nodes.values()].map(n => ({ id:n.id, earlyStart:shift(origin, n.early, isWorking), lateStart:shift(origin, n.late, isWorking), totalFloat:n.float }));
    return { ok:true, errors:[], ids:tasks.filter(n => n.totalFloat === 0).map(n => n.id), tasks, finish:shift(origin, finish, isWorking) };
  }
  root.CWS_GanttR02 = Object.freeze({ isoDate, add, nearest, shift, dates, parse, encode, recalculate, rescheduleSuccessors, criticalPath });
})(typeof window !== "undefined" ? window : globalThis);
