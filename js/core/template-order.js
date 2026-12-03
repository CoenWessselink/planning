/* Template ordering keeps identity and dependency meaning independent of row position. */
(function (root) {
  "use strict";
  const L = (strings, ...values) => root.CWSLocale?.text(strings, ...values) ?? (typeof strings === "string" ? strings : strings.reduce((all, part, index) => all + (index ? String(values[index - 1] ?? "") : "") + part, ""));
  const clone = value => JSON.parse(JSON.stringify(value));
  const predFields = ["pred", "predecessor", "predecessors"];
  const text = value => String(value ?? "").trim();
  function flat(template) {
    const rows = [];
    (template?.phases || []).forEach((phase, pi) => (phase.tasks || []).forEach((task, ti) => rows.push({ phase, task, pi, ti, nr:rows.length + 1 })));
    return rows;
  }
  function relations(raw) {
    return text(raw).split(/[;,]+/).map(text).filter(Boolean).map(token => {
      const match = token.match(/^(.+?)(FS|SS|FF|SF)([+-]\d+)?$/i);
      return match ? { id:text(match[1]), type:match[2].toUpperCase(), lag:match[3] || "" } : { id:token, type:"FS", lag:"" };
    });
  }
  const encode = list => list.map(rel => `${rel.id}${rel.type}${rel.lag || ""}`).join(",");
  function setRelations(task, list) {
    const raw = encode(list);
    predFields.forEach(field => { task[field] = raw; });
    // An explicitly empty dependency must not become an automatic previous-row
    // dependency when this task is moved or a template is applied later.
    task.predecessorExplicit = true;
  }
  function uniqueId(raw, fallback, used) {
    const base = text(raw) || fallback;
    let id = base, suffix = 2;
    while (used.has(id)) id = `${base}-${suffix++}`;
    used.add(id);
    return id;
  }
  function canonicalize(source) {
    const template = clone(source || {}), rows = flat(template), used = new Set(), errors = [];
    const original = rows.map(row => ({ ...row, oldId:text(row.task.id), code:text(row.task.code), name:text(row.task.name) }));
    (template.phases || []).forEach((phase, index) => { phase.id = uniqueId(phase.id, `PH-${index + 1}`, used); });
    original.forEach(row => { row.task.id = uniqueId(row.oldId, `T-${row.nr}`, used); });
    function resolve(value) {
      let candidates = original.filter(row => row.oldId && row.oldId === value);
      if (!candidates.length && /^\d+$/.test(value)) candidates = original.filter(row => String(row.nr) === value);
      if (!candidates.length) candidates = original.filter(row => row.code && row.code === value);
      if (!candidates.length) candidates = original.filter(row => row.name && row.name === value);
      if (candidates.length !== 1) throw new Error(candidates.length ? L`Voorganger “${value}” is niet eenduidig. Kies eerst de juiste taak.` : L`Voorganger “${value}” ontbreekt. Herstel deze koppeling eerst.`);
      return candidates[0].task.id;
    }
    for (const row of original) {
      try {
        const values = predFields.map(field => text(row.task[field])).filter(Boolean);
        const raw = values[0] || "";
        const list = raw ? relations(raw).map(rel => ({ ...rel, id:resolve(rel.id) })) : !row.task.predecessorExplicit && row.ti > 0 ? [{ id:template.phases[row.pi].tasks[row.ti - 1].id, type:"FS", lag:"" }] : [];
        // Diverging aliases contain conflicting source data; never pick one
        // silently as part of a visual reorder.
        for (const other of values.slice(1)) {
          const normalized = encode(relations(other).map(rel => ({ ...rel, id:resolve(rel.id) })));
          if (normalized !== encode(list)) throw new Error(L`Taak “${row.task.name || row.task.id}” heeft tegenstrijdige voorgangers. Herstel deze koppeling eerst.`);
        }
        setRelations(row.task, list);
      } catch (error) { errors.push(L`Taak “${row.task.name || row.task.id}”: ${error.message}`); }
    }
    return { ok:!errors.length, template:errors.length ? source : template, errors };
  }
  function dependencyErrors(template) {
    const rows = flat(template), byId = new Map(rows.map(row => [text(row.task.id), row.task])), visiting = new Set(), done = new Set(), errors = [];
    function visit(id) {
      if (visiting.has(id)) return true;
      if (done.has(id)) return false;
      visiting.add(id);
      for (const rel of relations(byId.get(id)?.pred)) {
        if (!byId.has(rel.id)) { errors.push(L`Voorganger “${rel.id}” ontbreekt.`); continue; }
        if (visit(rel.id)) return true;
      }
      visiting.delete(id); done.add(id); return false;
    }
    for (const id of byId.keys()) if (visit(id)) { errors.push(L("Deze koppeling maakt een cirkel in de voorgangers. De wijziging is niet opgeslagen.")); break; }
    return errors;
  }
  function reorder(list, from, to) {
    const next = list.slice();
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= next.length || to < 0 || to >= next.length) return { ok:false, list, errors:[L("Deze verplaatsing is niet meer beschikbaar.")] };
    next.splice(to, 0, next.splice(from, 1)[0]);
    return { ok:true, list:next, errors:[] };
  }
  function preparePredecessors(source, pi, ti) {
    const prepared=canonicalize(source);
    if(prepared.ok)return prepared;
    const draft=clone(source),task=draft.phases?.[pi]?.tasks?.[ti];
    if(!task)return prepared;
    setRelations(task,[]);
    const repair=canonicalize(draft);
    return repair.ok?{...repair,repairRequired:true}:prepared;
  }
  function apply(source, action, options = {}) {
    const prepared = action==="setPredecessors"?preparePredecessors(source,options.pi,options.ti):canonicalize(source);
    if (!prepared.ok) return prepared;
    const template = prepared.template, phase = template.phases?.[options.pi], removed = new Set();
    let removedDependencyCount = 0;
    const failed = message => ({ ok:false, template:source, errors:[message] });
    if (action === "movePhase") {
      const result = reorder(template.phases, options.from, options.to);
      if (!result.ok) return failed(result.errors[0]);
      template.phases = result.list;
    } else if (action === "moveTask") {
      if (!phase) return failed(L("De fase is niet meer beschikbaar."));
      const result = reorder(phase.tasks, options.from, options.to);
      if (!result.ok) return failed(result.errors[0]);
      phase.tasks = result.list;
    } else if (action === "deletePhase") {
      if (!phase) return failed(L("De fase is niet meer beschikbaar."));
      phase.tasks.forEach(task => removed.add(text(task.id)));
      template.phases.splice(options.pi, 1);
    } else if (action === "deleteTask") {
      if (!phase?.tasks?.[options.ti]) return failed(L("De taak is niet meer beschikbaar."));
      removed.add(text(phase.tasks[options.ti].id));
      phase.tasks.splice(options.ti, 1);
    } else if (action === "setPredecessors") {
      const task = phase?.tasks?.[options.ti];
      if (!task) return failed(L("De taak is niet meer beschikbaar."));
      const previous = relations(task.pred), ids = [...new Set((options.ids || []).map(text))];
      setRelations(task, ids.flatMap(id => previous.filter(rel => rel.id === id).length ? previous.filter(rel => rel.id === id) : [{ id, type:"FS", lag:"" }]));
      const errors = dependencyErrors(template);
      if (errors.length) return failed(errors[0]);
    } else return failed(L("Onbekende templatebewerking."));
    if (removed.size) flat(template).forEach(({ task }) => {
      const before = relations(task.pred), after = before.filter(rel => !removed.has(rel.id));
      removedDependencyCount += before.length - after.length;
      setRelations(task, after);
    });
    return { ok:true, template, removedIds:[...removed], removedDependencyCount, errors:[] };
  }
  root.CWS_TemplateOrder = Object.freeze({ flat, relations, canonicalize, preparePredecessors, dependencyErrors, reorder, apply });
})(typeof window !== "undefined" ? window : globalThis);
