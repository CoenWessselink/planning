var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Task hierarchy operations. Pure model transformations; persistence and undo belong to CWS. */
(function (root) {
  "use strict";
  const META = "_cwsHierarchy";
  const ACTIONS = ["indent", "outdent", "up", "down", "duplicate", "delete", "makePhase", "toTask", "moveBefore"];
  const PRED_FIELDS = ["predecessor", "predecessors", "dependency", "dependenciesText"];
  const EDGE_FROM = ["from", "source", "sourceId", "predecessorId"];
  const EDGE_TO = ["to", "target", "targetId", "successorId"];
  const EDGE_FIELDS = [...EDGE_FROM, ...EDGE_TO];
  const clone = value => JSON.parse(JSON.stringify(value));
  const idOf = value => String(value ?? "");
  const levelOf = row => Math.max(0, Math.trunc(Number(row?.level ?? (row?.type === "summary" ? 0 : 1)) || 0));
  const isSummary = row => row?.type === "summary" || row?.type === "phase";
  const populated = value => value !== undefined && value !== null && value !== "" && value !== false && (typeof value !== "object" || Object.keys(value).length > 0);

  // Explicit parents are authoritative even when older editors stored their
  // children outside a contiguous block, or before the parent. Reading builds
  // a stable DFS view without modifying source order, levels or parent fields.
  // Only legacy rows WITHOUT a parent field infer their parent from levels.
  function tree(model) {
    const sourceRows = Array.isArray(model?.rows) ? model.rows : [], sourceById = new Map(), roots = [], errors = [];
    sourceRows.forEach((row, sourceIndex) => {
      const id = idOf(row?.id), level = levelOf(row);
      if (!id || sourceById.has(id)) { errors.push("De planning bevat een ontbrekend of dubbel taaknummer."); return; }
      sourceById.set(id, { id, row, sourceIndex, index:sourceIndex, end:sourceIndex, level, depth:0, parent:null, parentId:"", children:[] });
    });
    // Resolve named parents against the complete model, never against the most
    // recently encountered phase. This preserves project source identities.
    for (const node of sourceById.values()) {
      if (!Object.prototype.hasOwnProperty.call(node.row, "parent")) continue;
      const parentId = idOf(node.row.parent);
      if (!parentId) continue;
      node.parent = sourceById.get(parentId) || null;
      if (!node.parent) errors.push(`De bovenliggende taak ${parentId} van ${node.row.name || node.id} ontbreekt.`);
    }
    let stack = [];
    for (const node of sourceById.values()) {
      if (!Object.prototype.hasOwnProperty.call(node.row, "parent")) {
        for (let i = stack.length - 1; i >= 0; i--) if (stack[i].level < node.level) { node.parent = stack[i]; break; }
      }
      const ancestors = [], seen = new Set([node.id]);
      for (let p = node.parent; p && !seen.has(p.id); p = p.parent) { seen.add(p.id); ancestors.unshift(p); }
      stack = [...ancestors, node];
    }
    const checked = new Set();
    for (const node of sourceById.values()) {
      const path = new Set(); let cursor = node;
      while (cursor && !checked.has(cursor.id)) {
        if (path.has(cursor.id)) { errors.push(`Circulaire taakhiërarchie bij ${cursor.row.name || cursor.id}: de bovenliggende taken vormen een lus.`); break; }
        path.add(cursor.id); cursor = cursor.parent;
      }
      path.forEach(id => checked.add(id));
    }
    if (errors.length) {
      // Invalid data remains untouched. A flat diagnostic index prevents a
      // cycle from hanging readers; callers must honor errors before editing.
      for (const node of sourceById.values()) { node.parent = null; node.parentId = ""; roots.push(node); }
      return { model, rows:sourceRows, sourceRows, byId:sourceById, roots, errors:[...new Set(errors)], reordered:false };
    }
    for (const node of sourceById.values()) {
      node.parentId = node.parent?.id || "";
      (node.parent ? node.parent.children : roots).push(node);
    }
    const rows = [], byId = new Map();
    function visit(node, depth) {
      node.depth = depth; node.index = rows.length; rows.push(node.row); byId.set(node.id, node);
      node.children.forEach(child => visit(child, depth + 1)); node.end = rows.length - 1;
    }
    roots.forEach(node => visit(node, 0));
    return { model, rows, sourceRows, byId, roots, errors:[], reordered:rows.some((row, i) => row !== sourceRows[i]) };
  }
  function canonicalize(model) {
    const next = clone(model), index = tree(next);
    if (index.errors.length) return { ok:false, model:next, changed:false, errors:index.errors };
    let changed = index.reordered;
    for (const node of index.byId.values()) {
      if (node.row.level !== node.depth) { node.row.level = node.depth; changed = true; }
    }
    next.rows = index.rows;
    return { ok:true, model:next, changed, errors:[] };
  }
  function blockRange(model, rowId, index) {
    const node = (index || tree(model)).byId.get(idOf(rowId));
    return node ? [node.index, node.end] : [-1, -1];
  }
  function descendants(node) { return [node, ...node.children.flatMap(descendants)]; }
  function siblings(index, node) { return node.parent ? node.parent.children : index.roots; }
  function selection(index, ids) {
    const wanted = new Set((Array.isArray(ids) ? ids : [ids]).filter(value => value != null && value !== "").map(idOf));
    return [...index.byId.values()].filter(node => {
      if (!wanted.has(node.id)) return false;
      for (let p = node.parent; p; p = p.parent) if (wanted.has(p.id)) return false;
      return true;
    });
  }
  function lockedReason(nodes) {
    for (const node of nodes) {
      const locked = descendants(node).find(item => item.row.locked);
      if (locked) return `Taak ${locked.row.name || locked.id} is vergrendeld.`;
      for (let p = node.parent; p; p = p.parent) if (p.row.locked) return `Fase ${p.row.name || p.id} is vergrendeld.`;
    }
    return "";
  }
  function inspect(model, ids, options = {}) {
    const index = options.index?.model === model ? options.index : tree(model), nodes = selection(index, ids);
    const selectedIds = nodes.map(node => node.id), affectedIds = nodes.flatMap(node => descendants(node).map(item => item.id));
    const errors = [...index.errors], actions = {};
    const missing = (Array.isArray(ids) ? ids : [ids]).filter(value => value != null && value !== "").some(id => !index.byId.has(idOf(id)));
    const baseReason = errors[0] || (missing ? "De geselecteerde taak is niet meer beschikbaar." : !nodes.length ? "Selecteer een taak of fase." : lockedReason(nodes));
    const sameParent = nodes.length && nodes.every(node => node.parent === nodes[0].parent);
    const group = sameParent ? siblings(index, nodes[0]) : [], selected = new Set(selectedIds);
    const first = group.indexOf(nodes[0]), last = group.indexOf(nodes.at(-1));
    const previous = first > 0 ? group[first - 1] : null;
    function set(action, reason) { actions[action] = { enabled:!(baseReason || reason), reason:baseReason || reason || "" }; }
    const parentReason = sameParent ? "" : "Selecteer taken binnen dezelfde bovenliggende fase.";
    set("indent", parentReason || (!previous ? "Er staat geen voorgaande taak op dit niveau." : lockedReason([previous])));
    set("outdent", parentReason || (!nodes[0]?.parent ? "Deze taak staat al op het hoogste niveau." : ""));
    const upCandidates = group.filter((node, i) => selected.has(node.id) && i > 0 && !selected.has(group[i - 1].id));
    const downCandidates = group.filter((node, i) => selected.has(node.id) && i < group.length - 1 && !selected.has(group[i + 1].id));
    set("up", parentReason || (!upCandidates.length ? "De selectie staat al bovenaan." : lockedReason(upCandidates.map(node => group[group.indexOf(node) - 1]))));
    set("down", parentReason || (!downCandidates.length ? "De selectie staat al onderaan." : lockedReason(downCandidates.map(node => group[group.indexOf(node) + 1]))));
    set("duplicate", ""); set("delete", "");
    set("makePhase", nodes.length !== 1 ? "Selecteer één taak." : isSummary(nodes[0].row) ? "Deze regel is al een fase." : "");
    const onlyOwn = nodes.length === 1 && nodes[0].row[META]?.retainedWorkId && nodes[0].children.length === 1 && nodes[0].children[0].id === nodes[0].row[META].retainedWorkId && !isSummary(nodes[0].children[0].row);
    set("toTask", nodes.length !== 1 ? "Selecteer één fase." : !isSummary(nodes[0].row) ? "Deze regel is al een taak." : nodes[0].children.length && !onlyOwn ? "Haal eerst de subtaken uit deze fase met uitspringen." : "");
    const target = index.byId.get(idOf(options.targetId));
    set("moveBefore", parentReason || (!target ? "Kies de taak waarvoor de selectie moet komen." : target.parent !== nodes[0]?.parent ? "Verplaatsen kan alleen binnen dezelfde fase. Gebruik inspringen of uitspringen." : selected.has(target.id) ? "De doelregel behoort tot de selectie." : lockedReason([target])));
    return { ok:!baseReason, selectedIds, affectedIds, count:affectedIds.length, actions, errors:baseReason ? [baseReason] : [] };
  }
  function parse(raw) {
    return String(raw || "").split(/[;,]+/).map(x => x.trim()).filter(Boolean).map(part => {
      const m = part.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
      return m ? { id:m[1].trim(), type:m[2].toUpperCase(), lag:m[3] || "" } : { id:part, type:"FS", lag:"" };
    });
  }
  function rewritePredecessors(raw, mapping, removed = new Set()) {
    const relations = parse(raw);
    if (!relations.some(rel => mapping[rel.id] || removed.has(rel.id))) return raw;
    return relations.filter(rel => !removed.has(rel.id) || mapping[rel.id]).map(rel => `${mapping[rel.id] || rel.id}${rel.type}${rel.lag}`).join(";");
  }
  function dependencyErrors(model) {
    const index = tree(model);
    if (index.errors.length) return index.errors;
    const leaves = [...index.byId.values()].filter(node => !isSummary(node.row)), edges = new Map(leaves.map(node => [node.id, []])), errors = [];
    for (const node of leaves) for (const rel of parse(node.row.predecessor)) {
      const source = index.byId.get(rel.id);
      if (!source) { errors.push(`Voorganger ${rel.id} van ${node.id} ontbreekt.`); continue; }
      let sources = isSummary(source.row) ? descendants(source).filter(item => !isSummary(item.row)) : [source];
      if (isSummary(source.row) && rel.type[0] === "S") {
        const starts = sources.map(item => model.sched?.[item.id]?.start || null);
        const boundary = starts.filter(Boolean).sort()[0];
        sources = sources.filter((item, i) => starts[i] === boundary);
      }
      if (!sources.length) { errors.push(`Fase ${source.id} heeft geen planbare taken voor afhankelijkheid ${node.id}.`); continue; }
      for (const item of sources) edges.get(node.id).push(item.id);
    }
    const visiting = new Set(), done = new Set();
    function visit(id) {
      if (visiting.has(id)) return true;
      if (done.has(id)) return false;
      visiting.add(id);
      for (const parent of edges.get(id) || []) if (visit(parent)) return true;
      visiting.delete(id); done.add(id); return false;
    }
    for (const id of edges.keys()) if (visit(id)) { errors.push("Circulaire afhankelijkheid: de taakindeling is niet gewijzigd."); break; }
    return errors;
  }
  function hasOwnWork(row, model, options) {
    if (options.hasOwnWork?.(row, model)) return true;
    if ((model.rows || []).some(item => PRED_FIELDS.some(field => parse(item[field]).some(rel => rel.id === idOf(row.id))))) return true;
    if ((Array.isArray(model.dependencies) ? model.dependencies : []).some(edge => EDGE_FIELDS.some(field => idOf(edge[field]) === idOf(row.id)))) return true;
    if (Object.values(model.sched?.[row.id] || {}).some(populated)) return true;
    if (row.milestone || row.predecessor || row.resourceId || row.feedback || row.why || Number(row.duration || row.days || row.progress || row.hours || row.manualHours)) return true;
    if (row.hoursMode === "auto" || row.hoursSource === "project-dept-hours") return true;
    const emptyFields = new Set(["id","name","type","level","parent","department","dept","afdeling","colorKey","color","barShape","locked","progress","hours","manualHours","hoursMode","hoursSource","milestone","predecessor","resourceId","feedback","why","duration","days","status","_displayNo",META]);
    if (row.status && row.status !== "Niet gestart") return true;
    return Object.entries(row).some(([key, value]) => !emptyFields.has(key) && populated(value));
  }
  function flatten(index) {
    return index.roots.flatMap(node => descendants(node).map(item => item.row));
  }
  function rebase(node, parent, level) {
    node.parent = parent; node.parentId = parent?.id || ""; node.level = level; node.row.level = level; node.row.parent = node.parentId;
    node.depth = parent ? parent.depth + 1 : 0;
    node.children.forEach(child => rebase(child, node, level + 1));
  }
  function canonicalLevel(node) { return node.parent ? node.parent.level + 1 : 0; }
  function summaryDates(model, index, isWorking) {
    const next = model.sched || (model.sched = {});
    for (const node of [...index.byId.values()].reverse()) {
      if (!isSummary(node.row)) continue;
      const schedules = descendants(node).slice(1).filter(item => !isSummary(item.row)).map(item => next[item.id]).filter(sc => sc?.start && sc?.end);
      if (!schedules.length) { if (node.row[META]) delete next[node.id]; continue; }
      const start = schedules.map(sc => sc.start).sort()[0], end = schedules.map(sc => sc.end).sort().at(-1);
      const sc = { ...(next[node.id] || {}), start, end, explicitRange:true };
      if (isWorking) {
        let days = 0, cursor = Date.parse(start + "T00:00:00Z"), finish = Date.parse(end + "T00:00:00Z");
        for (let n = 0; Number.isFinite(cursor) && cursor <= finish && n < 36600; n++, cursor += 86400000) if (isWorking(new Date(cursor).toISOString().slice(0,10))) days++;
        sc.workdays = days;
      } else delete sc.workdays;
      next[node.id] = sc;
    }
  }
  function summarize(model, isWorking) {
    const next = clone(model), index = tree(next);
    next.sched ||= {}; summaryDates(next, index, isWorking);
    return next;
  }
  function apply(model, action, ids, options = {}) {
    const state = inspect(model, ids, options), denied = state.actions[action];
    const failed = message => ({ ok:false, model, selectedIds:state.selectedIds, affectedIds:state.affectedIds, removedIds:[], createdIds:[], idMap:{}, errors:[message], changed:false });
    if (!ACTIONS.includes(action)) return failed("Onbekende taakbewerking.");
    if (!denied.enabled) return failed(denied.reason);
    const next = clone(model); next.sched ||= {};
    let index = tree(next), nodes = selection(index, state.selectedIds);
    const canonicalized = index.reordered;
    const used = new Set(index.byId.keys()), createdIds = [], removed = new Set(), remapped = {}, idMap = {};
    let selectedIds = nodes.map(node => node.id);
    function unique(base, suffix) {
      let id;
      if (options.idFactory) {
        id = idOf(options.idFactory(`${base}-${suffix}`, new Set(used)));
        if (!id || used.has(id)) throw new Error(CWSL.t("Het nieuwe taaknummer is niet uniek."));
      } else { let n = 1; do { id = `${base}-${suffix}${n++}`; } while (used.has(id)); }
      used.add(id); createdIds.push(id); return id;
    }
    function promote(node, automatic) {
      rebase(node, node.parent, canonicalLevel(node));
      if (isSummary(node.row)) return node;
      const parent = node.parent, group = siblings(index, node), at = group.indexOf(node);
      if (hasOwnWork(node.row, next, options)) {
        const id = unique(node.id, "F"), originalName = node.row.name || "Taak", ownName = `${originalName} – eigen werk`;
        const row = { id, name:originalName, type:"summary", level:node.level, parent:parent?.id || "", department:node.row.department || node.row.dept || node.row.afdeling || "", colorKey:node.row.colorKey || "c1", locked:false,
          [META]:{ version:1, automatic, retainedWorkId:node.id, originalName, retainedName:ownName } };
        const wrapper = { id, row, index:node.index, end:node.end, level:node.level, depth:node.depth, parent, parentId:parent?.id || "", children:[] };
        const priorChildren = node.children; node.children = []; node.row.name = ownName;
        wrapper.children = [node, ...priorChildren]; group.splice(at, 1, wrapper); index.byId.set(id, wrapper);
        wrapper.children.forEach(child => rebase(child, wrapper, wrapper.level + 1));
        return wrapper;
      }
      node.row[META] = { version:1, automatic, originalType:node.row.type || "task", originalMilestone:!!node.row.milestone, hadSchedule:Object.prototype.hasOwnProperty.call(next.sched, node.id), originalSchedule:clone(next.sched[node.id] || {}) };
      node.row.type = "summary"; node.row.milestone = false;
      node.children.forEach(child => rebase(child, node, node.level + 1));
      return node;
    }
    function detach(node) { const group = siblings(index, node), at = group.indexOf(node); if (at >= 0) group.splice(at, 1); }
    function restore(node, force = false) {
      const meta = node.row[META], group = siblings(index, node), at = group.indexOf(node);
      if (!force && !meta?.automatic) return false;
      if (meta?.retainedWorkId) {
        const work = node.children.length === 1 && node.children[0].id === meta.retainedWorkId && !isSummary(node.children[0].row) ? node.children[0] : null;
        if (work) {
          if (work.row.name === meta.retainedName) work.row.name = node.row.name || meta.originalName;
          rebase(work, node.parent, node.level); group.splice(at, 1, work);
          remapped[node.id] = work.id; removed.add(node.id); delete next.sched[node.id]; index.byId.delete(node.id); return true;
        }
        if (!node.children.length) {
          if (force) { node.row.type = "task"; delete node.row[META]; return true; }
          group.splice(at, 1); removed.add(node.id); delete next.sched[node.id]; index.byId.delete(node.id); return true;
        }
        return false;
      }
      if (node.children.length) return false;
      node.row.type = meta?.originalType || "task"; node.row.milestone = !!meta?.originalMilestone;
      if (meta) { if (meta.hadSchedule) next.sched[node.id] = clone(meta.originalSchedule || {}); else delete next.sched[node.id]; }
      delete node.row[META]; return true;
    }
    try {
      if (action === "indent") {
        const group = siblings(index, nodes[0]), target = group[group.indexOf(nodes[0]) - 1], parent = promote(target, true);
        nodes.forEach(detach);
        for (const node of nodes) { rebase(node, parent, parent.level + 1); parent.children.push(node); }
      } else if (action === "outdent") {
        const parent = nodes[0].parent, grandparent = parent.parent, group = siblings(index, parent);
        nodes.forEach(detach);
        nodes.forEach(node => {
          const meta = parent.row[META];
          if (meta?.retainedWorkId === node.id && node.row.name === meta.retainedName) node.row.name = parent.row.name || meta.originalName;
          rebase(node, grandparent, grandparent ? grandparent.level + 1 : 0);
        });
        group.splice(group.indexOf(parent) + 1, 0, ...nodes);
      } else if (action === "up" || action === "down") {
        const group = siblings(index, nodes[0]), selected = new Set(selectedIds);
        if (action === "up") {
          for (let i = 1; i < group.length; i++) if (selected.has(group[i].id) && !selected.has(group[i - 1].id)) {
            // Legacy root tasks may have level 1 and no explicit parent. Anchor
            // both swapped blocks before flattening so they cannot become a
            // child of the phase that has just moved above them.
            rebase(group[i], group[i].parent, canonicalLevel(group[i])); rebase(group[i - 1], group[i - 1].parent, canonicalLevel(group[i - 1]));
            [group[i - 1], group[i]] = [group[i], group[i - 1]];
          }
        } else {
          for (let i = group.length - 2; i >= 0; i--) if (selected.has(group[i].id) && !selected.has(group[i + 1].id)) {
            rebase(group[i], group[i].parent, canonicalLevel(group[i])); rebase(group[i + 1], group[i + 1].parent, canonicalLevel(group[i + 1]));
            [group[i], group[i + 1]] = [group[i + 1], group[i]];
          }
        }
      } else if (action === "moveBefore") {
        const target = index.byId.get(idOf(options.targetId));
        nodes.forEach(node => rebase(node, node.parent, canonicalLevel(node))); rebase(target, target.parent, canonicalLevel(target));
        nodes.forEach(detach);
        const group = siblings(index, target); group.splice(group.indexOf(target), 0, ...nodes);
      } else if (action === "delete") {
        for (const node of nodes) { descendants(node).forEach(item => { removed.add(item.id); delete next.sched[item.id]; index.byId.delete(item.id); }); detach(node); }
        selectedIds = [];
      } else if (action === "duplicate") {
        for (const node of nodes) for (const item of descendants(node)) idMap[item.id] = unique(item.id, "K");
        function copyNode(node, parent, top) {
          const row = clone(node.row), id = idMap[node.id]; row.id = id;
          if (top) row.name = `${row.name || "Taak"} kopie`;
          if (row.parent && idMap[row.parent]) row.parent = idMap[row.parent];
          PRED_FIELDS.forEach(field => { if (row[field]) row[field] = rewritePredecessors(row[field], idMap); });
          if (row[META]?.retainedWorkId) row[META].retainedWorkId = idMap[row[META].retainedWorkId] || row[META].retainedWorkId;
          const copy = { ...node, id, row, parent, parentId:parent?.id || "", children:[] };
          copy.children = node.children.map(child => copyNode(child, copy, false)); index.byId.set(id, copy);
          if (next.sched[node.id]) next.sched[id] = clone(next.sched[node.id]);
          return copy;
        }
        selectedIds = nodes.map(node => {
          const group = siblings(index, node), copy = copyNode(node, node.parent, true); group.splice(group.indexOf(node) + 1, 0, copy); return copy.id;
        });
        if (Array.isArray(next.dependencies)) {
          const edgeIds = new Set(next.dependencies.map(edge => idOf(edge.id)).filter(Boolean));
          const copies = next.dependencies.filter(edge => EDGE_TO.some(field => idMap[idOf(edge[field])])).map(edge => {
            const copy = clone(edge); EDGE_FIELDS.forEach(field => { if (idMap[idOf(copy[field])]) copy[field] = idMap[idOf(copy[field])]; });
            if (copy.id) { let n = 1, id; do { id = `${copy.id}-K${n++}`; } while (edgeIds.has(id)); edgeIds.add(id); copy.id = id; }
            return copy;
          });
          next.dependencies.push(...copies);
        }
      } else if (action === "makePhase") {
        selectedIds = [promote(nodes[0], false).id];
      } else if (action === "toTask") {
        restore(nodes[0], true);
      }
      // Only generated automatic phases collapse. Imported/manual empty phases
      // keep their identity and remain available as deliberate grouping rows.
      let changed;
      do {
        changed = false;
        for (const node of [...index.byId.values()].reverse()) if (isSummary(node.row) && node.row[META]?.automatic && restore(node)) changed = true;
      } while (changed);
      next.rows = flatten(index);
      if (canonicalized) {
        // A deliberate edit writes the repaired block layout coherently for
        // older consumers that still use levels. Read-only canonicalize never
        // persists this layout; parent fields and all task data remain intact.
        for (const node of index.roots.flatMap(descendants)) {
          node.depth = node.parent ? node.parent.depth + 1 : 0;
          node.level = node.depth; node.row.level = node.depth;
        }
      }
      if (removed.size || Object.keys(remapped).length) {
        for (const row of next.rows) PRED_FIELDS.forEach(field => { if (row[field]) row[field] = rewritePredecessors(row[field], remapped, removed); });
        if (Array.isArray(next.dependencies)) next.dependencies = next.dependencies.filter(edge => !EDGE_FIELDS.some(field => removed.has(idOf(edge[field])) && !remapped[idOf(edge[field])])).map(edge => {
          EDGE_FIELDS.forEach(field => { if (remapped[idOf(edge[field])]) edge[field] = remapped[idOf(edge[field])]; }); return edge;
        });
      }
      selectedIds = selectedIds.map(id => remapped[id] || id).filter(id => !removed.has(id) || remapped[id]);
      index = tree(next);
      if (index.errors.length) return failed(index.errors[0]);
      const oldDependencyErrors = new Set(dependencyErrors(model));
      const newErrors = dependencyErrors(next).filter(error => !oldDependencyErrors.has(error));
      if (newErrors.length) return failed(newErrors[0]);
      summaryDates(next, index, options.isWorking);
      return { ok:true, model:next, selectedIds, affectedIds:state.affectedIds, removedIds:[...removed], createdIds, idMap, restoredIds:remapped, canonicalized, errors:[], changed:JSON.stringify(next) !== JSON.stringify(model) };
    } catch (error) { return failed(error?.message || "De taakbewerking is niet uitgevoerd."); }
  }
  root.CWS_GanttHierarchy = Object.freeze({ inspect, apply, tree, blockRange, canonicalize, summarize, dependencyErrors });
})(typeof window !== "undefined" ? window : globalThis);
