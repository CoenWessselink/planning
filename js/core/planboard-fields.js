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
  const fonts = Object.freeze(['Arial','Calibri','Verdana','Georgia','monospace']);
  const conditionOperators = Object.freeze(['equals','not-equals','contains','greater-than','less-than','at-least','at-most','is-empty','not-empty','date-before','before-today']);
  function cellStyle(value) {
    const source=value&&typeof value==='object'?value:{}, result={};
    if(fonts.includes(source.font))result.font=source.font;
    if(Number.isFinite(source.fontSize)&&source.fontSize>=8&&source.fontSize<=72)result.fontSize=source.fontSize;
    if(['left','center','right'].includes(source.align))result.align=source.align;
    if(['top','middle','bottom'].includes(source.verticalAlign))result.verticalAlign=source.verticalAlign;
    for(const key of ['bold','italic','underline'])if(typeof source[key]==='boolean')result[key]=source[key];
    for(const key of ['color','textColor'])if(/^#[0-9a-f]{6}$/i.test(source[key]))result[key]=source[key].toLowerCase();
    return result;
  }
  function decimalValue(value) {
    const raw=String(value??'').trim();
    return /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)&&Number.isFinite(Number(raw.replace(',','.')))?Number(raw.replace(',','.')):null;
  }
  function conditionMatches(rule,value,today) {
    const raw=String(value??'').trim(), expected=String(rule.value??'').trim();
    const a=decimalValue(raw), b=decimalValue(expected);
    const same=a!==null&&b!==null?a===b:raw.toLocaleLowerCase()===expected.toLocaleLowerCase();
    switch(rule.operator){
      case 'equals':return same;
      case 'not-equals':return !same;
      case 'contains':return raw.toLocaleLowerCase().includes(expected.toLocaleLowerCase());
      case 'greater-than':return a!==null&&b!==null&&a>b;
      case 'less-than':return a!==null&&b!==null&&a<b;
      case 'at-least':return a!==null&&b!==null&&a>=b;
      case 'at-most':return a!==null&&b!==null&&a<=b;
      case 'is-empty':return !raw;
      case 'not-empty':return !!raw;
      case 'date-before':return !!calendarDay(raw)&&!!calendarDay(expected)&&calendarDay(raw)<calendarDay(expected);
      case 'before-today':return !!calendarDay(raw)&&calendarDay(raw)<today;
      default:return false;
    }
  }
  // Rules describe comparisons only. They never contain executable JavaScript or
  // spreadsheet expressions. First matching rule wins, also in exported Excel.
  function styleReader(document,read=reader(document),now=new Date()) {
    const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const rules=(document.conditionalFormats||[]).slice(0,64).map(rule=>({
      ...rule, columns:new Set(rule.columns||[]), rows:rule.rows?new Set(rule.rows):null, style:cellStyle(rule.style)
    }));
    return (row,columnId)=>{
      const base=cellStyle(row.cells[columnId]?.style);
      for(const rule of rules)if(rule.columns.has(columnId)&&(!rule.rows||rule.rows.has(row.id))&&conditionMatches(rule,read(row,columnId),today))return {...base,...rule.style};
      return base;
    };
  }
  function styleCss(source,{colours=true}={}) {
    const style=cellStyle(source), declarations=[];
    if(style.font)declarations.push('font-family:'+style.font);
    if(style.fontSize)declarations.push('font-size:'+style.fontSize+'pt');
    if(style.align)declarations.push('text-align:'+style.align);
    if(style.verticalAlign)declarations.push('vertical-align:'+style.verticalAlign);
    if(Object.hasOwn(style,'bold'))declarations.push('font-weight:'+(style.bold?'bold':'normal'));
    if(Object.hasOwn(style,'italic'))declarations.push('font-style:'+(style.italic?'italic':'normal'));
    if(Object.hasOwn(style,'underline'))declarations.push('text-decoration:'+(style.underline?'underline':'none'));
    if(colours&&style.color)declarations.push('background-color:'+style.color);
    if(colours&&style.textColor)declarations.push('color:'+style.textColor);
    return declarations.join(';');
  }
  const root = typeof window==='undefined' ? globalThis : window;
  root.CWSBoardFields = Object.freeze({columnLetter, formula, formulaText, reader, safeLink, text, calendarDay, inPeriod, combineCells,
    fonts,conditionOperators,cellStyle,decimalValue,conditionMatches,styleReader,styleCss});
})();
