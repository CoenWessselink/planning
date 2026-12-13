(() => {
  'use strict';
  function columnLetter(index) {
    const letter = String.fromCharCode(65 + index % 26);
    return index < 26 ? letter : columnLetter(Math.floor(index / 26) - 1) + letter;
  }
  const decimal = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;
  function fail(code) { throw new Error(code); }
  function tokens(source) {
    if (typeof source !== 'string' || source.length > 256 || !source.startsWith('=')) fail('#FORMULA!');
    const parts = source.slice(1).match(/[A-Za-z]+|(?:\d+(?:[.,]\d+)?|[.,]\d+)|\S/g) || [];
    if (!parts.length) fail('#FORMULA!');
    return parts;
  }
  // Compile only arithmetic and same-row references. No user text is executed.
  function compile(parts, reference) {
    let pos = 0;
    function factor() {
      const t = parts[pos++];
      if (t === '+' || t === '-') {
        const operand = factor();
        return read => (t === '-' ? -1 : 1) * operand(read);
      }
      if (t === '(') {
        const group = sum();
        if (parts[pos++] !== ')') fail('#FORMULA!');
        return group;
      }
      if (typeof t === 'string' && /^[A-Z]+$/i.test(t)) {
        const id = reference(t.toUpperCase());
        if (!id) fail('#REF!');
        return read => read(id);
      }
      if (!decimal.test(t)) fail('#FORMULA!');
      const n = Number(t.replace(',', '.'));
      return () => n;
    }
    function chain(operand, operators) {
      let expr = operand();
      while (operators.includes(parts[pos])) {
        const op = parts[pos++], left = expr, right = operand();
        expr = read => {
          const a = left(read), b = right(read);
          if (op === '/' && b === 0) fail('#DIV/0!');
          let result;
          switch (op) {
            case '+': result = a + b; break;
            case '-': result = a - b; break;
            case '*': result = a * b; break;
            case '/': result = a / b; break;
          }
          if (!Number.isFinite(result)) fail('#NUM!');
          return result;
        };
      }
      return expr;
    }
    const product = () => chain(factor, ['*','/']);
    const sum = () => chain(product, ['+','-']);
    const calculate = sum();
    if (pos !== parts.length) fail('#FORMULA!');
    return calculate;
  }
  function formula(source, columns) {
    const labels = new Map(columns.map((c,i) => [columnLetter(i), c.id]));
    const refs = {};
    compile(tokens(source), label => {
      const id = labels.get(label);
      if (id) refs[label] = id;
      return id;
    });
    return {source, refs};
  }
  function formulaText(definition, columns) {
    if (!definition) return '=';
    const labels = new Map(columns.map((c,i) => [c.id, columnLetter(i)]));
    return String(definition.source || '').replace(/[A-Za-z]+/g, name => labels.get(definition.refs?.[name.toUpperCase()]) || '#REF!');
  }
  function text(value) {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : String(value?.text ?? '');
  }
  function safeLink(input) {
    if (typeof input !== 'string' || !/^https?:\/\//i.test(input) || /[\s\u0000-\u001f\\]/.test(input) || input.length > 2048) return '';
    try {
      const link = new URL(input);
      return link.hostname && !link.username && !link.password ? link.href : '';
    } catch { return ''; }
  }
  function reader(document) {
    const columns = new Map(document.columns.map(col => [col.id,col]));
    const programs = new Map(), rows = new WeakMap();
    for (const column of document.columns) {
      const def = column.formula;
      if (!def) continue;
      try {
        programs.set(column.id, compile(tokens(def.source), label => Object.hasOwn(def.refs || {},label) && def.refs[label]));
      } catch (error) { programs.set(column.id, () => fail(error.message)); }
    }
    function numeric(value) {
      const raw = value.trim();
      if (!raw) return 0;
      if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)) fail('#VALUE!');
      const n = Number(raw.replace(',','.'));
      if (!Number.isFinite(n)) fail('#NUM!');
      return n;
    }
    function get(row, id, visiting, cache) {
      if (!columns.has(id)) fail('#REF!');
      if (!programs.has(id)) return numeric(text(row.cells[id]));
      if (cache.has(id)) {
        const result = cache.get(id);
        if (typeof result === 'string') fail(result);
        return result;
      }
      if (visiting.has(id)) fail('#CYCLE!');
      visiting.add(id);
      try {
        const value = programs.get(id)(ref => get(row, ref, visiting, cache));
        cache.set(id,value);
        return value;
      } catch (error) { cache.set(id,error.message); throw error; }
      finally { visiting.delete(id); }
    }
    return (row,columnId) => {
      const value = row.cells[columnId];
      if (!programs.has(columnId)) return text(value) || safeLink(value?.href);
      if (!rows.has(row)) rows.set(row,new Map());
      try { return String(Number(get(row,columnId,new Set(),rows.get(row)).toPrecision(15))); }
      catch (error) { return error.message; }
    };
  }
  // The editor and the publisher must agree on valid calendar days. Never
  // infer a year or reinterpret a short local date using the machine clock.
  function calendarDay(value) {
    const raw = text(value).trim();
    const local = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(raw);
    const iso = local ? [local[3],local[2].padStart(2,'0'),local[1].padStart(2,'0')].join('-') : raw;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const n = Date.parse(iso+'T00:00:00Z');
    return Number.isFinite(n) && new Date(n).toISOString().slice(0,10)===iso ? iso : '';
  }
  function inPeriod(row,period,dateColumn) {
    if (!period) return true;
    const day = calendarDay(dateColumn ? row.cells[dateColumn] : (row.assignmentId ? row.assignmentDate : row.date));
    return !!day && day>=period.start && day<=period.end;
  }
  // Only reconcile raw cells. Row order, assignments, formulas and all other
  // document metadata must agree with the snapshot both planners started from.
  function combineCells(base, local, latest) {
    const structure = doc => JSON.stringify({...doc,rows:doc.rows.map(({cells,...row})=>row)});
    const signature = structure(base);
    if (structure(local)!==signature || structure(latest)!==signature) return null;
    const covered = new Set();
    for (const range of base.merges || []) {
      for (const r of range.rows) for (const c of range.columns) {
        if (r!==range.rows[0] || c!==range.columns[0]) covered.add(JSON.stringify([r,c]));
      }
    }
    const raw = (cells,key) => Object.hasOwn(cells,key) ? JSON.stringify(cells[key]) : undefined;
    let mine = 0, theirs = 0;
    const rows = [];
    for (const [index,row] of base.rows.entries()) {
      const a = local.rows[index].cells, b = latest.rows[index].cells;
      const keys = new Set([...Object.keys(row.cells),...Object.keys(a),...Object.keys(b)]);
      const cells = [];
      for (const key of keys) {
        const original = raw(row.cells,key);
        const here = raw(a,key)!==original, there = raw(b,key)!==original;
        // A style and a value on the same cell still overlap. Hidden cells of
        // merged ranges cannot safely be treated as independent user edits.
        if (here && there || (here || there) && covered.has(JSON.stringify([row.id,key]))) return null;
        if (here) mine++;
        if (there) theirs++;
        const source = here ? a : b;
        if (Object.hasOwn(source,key)) cells.push([key,source[key]]);
      }
      rows.push({...latest.rows[index],cells:Object.fromEntries(cells)});
    }
    return mine && theirs ? {...latest,rows} : null;
  }
  const root = typeof window==='undefined' ? globalThis : window;
  root.CWSBoardFields = Object.freeze({columnLetter, formula, formulaText, reader, safeLink, text, calendarDay, inPeriod, combineCells});
})();
