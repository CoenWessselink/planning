/* Three-way conflict recovery for the central planning state.
   This module never saves data, changes a version, or mutates its arguments. */
(function(){
  "use strict";

  const MISSING = Symbol("missing");
  const LOCAL_ROOT = ["ui", "uiState", "sessionState", "user", "meta"];
  const REMOTE_ROOT = ["auditLog", "globalState"];
  const GANTT_DERIVED = ["hoursByDay", "sourcesByDay", "projectDeptHoursValidation", "allocationRule", "recalculatedAt", "autoRecalculated"];
  const LOGO_METADATA = ["uploadedAt", "updatedAt"];
  const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);
  const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const field = (value, key) => object(value) && has(value, key) ? value[key] : MISSING;
  const pointer = path => "/" + path.map(key => String(key).replaceAll("~", "~0").replaceAll("/", "~1")).join("/");

  function object(value){
    if(!value || Object.prototype.toString.call(value) !== "[object Object]") return false;
    const proto = Object.getPrototypeOf(value);
    return proto === null || Object.getPrototypeOf(proto) === null;
  }

  function invalid(path, message){
    const error = new TypeError(message);
    error.path = pointer(path);
    return error;
  }

  function clone(value, path=[], seen=new Set()){
    if(value === MISSING) return MISSING;
    if(value === null || typeof value === "string" || typeof value === "boolean") return value;
    if(typeof value === "number" && Number.isFinite(value)) return value;
    if(path.length > 100) throw invalid(path, "State is te diep genest.");
    if(!Array.isArray(value) && !object(value)) throw invalid(path, "State bevat een niet-JSON-waarde.");
    if(seen.has(value)) throw invalid(path, "State bevat een circulaire verwijzing.");
    seen.add(value);
    const result = Array.isArray(value) ? [] : {};
    if(Array.isArray(value)){
      for(let index = 0; index < value.length; index += 1){
        if(!has(value, index)) throw invalid(path, "State bevat een onvolledige array.");
      }
    }
    for(const key of Object.keys(value)){
      if(UNSAFE_KEYS.has(key)) throw invalid([...path, key], "Onveilige objectsleutel in state.");
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if(!descriptor || !has(descriptor, "value")) throw invalid([...path, key], "State bevat een accessor.");
      result[key] = clone(descriptor.value, [...path, key], seen);
    }
    if(Array.isArray(value) && result.length !== value.length) throw invalid(path, "State bevat een onvolledige array.");
    seen.delete(value);
    return result;
  }

  function equal(left, right){
    if(left === right) return true;
    if(Array.isArray(left) || Array.isArray(right)){
      return Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((value, index) => equal(value, right[index]));
    }
    if(!object(left) || !object(right)) return false;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key => has(right, key) && equal(left[key], right[key]));
  }

  function rowIdentity(row){
    if(!object(row)) return null;
    const projectId = row.projectId;
    const dept = has(row, "deptId") ? row.deptId : row.dept;
    if(typeof projectId !== "string" || !projectId.trim() || typeof dept !== "string" || !dept.trim()) return null;
    if(has(row, "deptId") && has(row, "dept") && row.deptId !== row.dept) return null;
    return { key:JSON.stringify([projectId, dept]), projectId, dept };
  }

  function indexRows(rows){
    if(!Array.isArray(rows)) return null;
    const indexed = new Map();
    for(const row of rows){
      const identity = rowIdentity(row);
      if(!identity || indexed.has(identity.key)) return null;
      indexed.set(identity.key, { ...identity, row });
    }
    return indexed;
  }

  function omitBranch(state, key, omitted){
    if(!object(state[key])) return;
    omitted.forEach(name => { delete state[key][name]; });
    if(!Object.keys(state[key]).length) delete state[key];
  }

  function project(candidate){
    if(!object(candidate)) throw invalid([], "Een geldige state-basis ontbreekt.");
    const result = clone(candidate);
    [...LOCAL_ROOT, ...REMOTE_ROOT].forEach(key => { delete result[key]; });
    omitBranch(result, "gantt", GANTT_DERIVED);
    omitBranch(result, "ganttV2", ["ui", "expanded"]);
    omitBranch(result, "capacity", ["updatedAt"]);
    // Older clients regenerated uploadedAt when the server returned updatedAt.
    // Compare the actual logo data and attributes, not those transport timestamps.
    if(object(result.company)) omitBranch(result.company, "logo", LOGO_METADATA);
    const indexed = indexRows(result.projects?.deptHours);
    // The project editor moves updated department rows to the end of this table.
    // Their identity, not their array position, defines the planning value.
    if(indexed) result.projects.deptHours = [...indexed.keys()].sort().map(key => indexed.get(key).row);
    return result;
  }

  function conflict(path, base, local, remote, conflicts, reason){
    const entry = { path:pointer(path) };
    if(base !== MISSING) entry.base = clone(base);
    if(local !== MISSING) entry.local = clone(local);
    if(remote !== MISSING) entry.remote = clone(remote);
    if(reason) entry.reason = reason;
    conflicts.push(entry);
    return MISSING;
  }

  // Row position is part of the task hierarchy. Only combine edits to a
  // stable list. A move, insertion, deletion or ambiguous ID requires review.
  function mergeTaskRows(base, local, remote, path, conflicts){
    const sameLayout=[base,local,remote].every(rows=>Array.isArray(rows)&&rows.length===base.length);
    const ids=new Set();
    if(!sameLayout || !base.every((row,i)=>{
      if(!object(row)||typeof row.id!=="string"||!row.id.trim()||ids.has(row.id))return false;
      ids.add(row.id);
      return [local[i],remote[i]].every(other=>object(other)&&other.id===row.id&&
        (other.level??0)===(row.level??0)&&(other.parent??null)===(row.parent??null)&&other.type===row.type);
    }))return conflict(path,base,local,remote,conflicts,"De taakindeling is gewijzigd. Controleer de nieuwe volgorde.");
    return base.map((row,i)=>mergeValue(row,local[i],remote[i],[...path,row.id],conflicts));
  }

  function mergeValue(base, local, remote, path, conflicts){
    if(path.length === 2 && path[0] === "projects" && path[1] === "deptHours" &&
       Array.isArray(base) && Array.isArray(local) && Array.isArray(remote) &&
       !(equal(base, local) && equal(base, remote))){
      const maps = [base, local, remote].map(indexRows);
      if(maps.some(value => !value)) return conflict(path, base, local, remote, conflicts, "Project-/afdelingssleutel ontbreekt of komt dubbel voor.");
      const keys = new Set(maps.flatMap(value => [...value.keys()]));
      const result = [];
      for(const key of [...keys].sort()){
        const identity = maps.map(value => value.get(key)).find(Boolean);
        const row = mergeValue(...maps.map(value => value.has(key) ? value.get(key).row : MISSING), [...path, identity.projectId, identity.dept], conflicts);
        if(row !== MISSING) result.push(row);
      }
      return result;
    }
    if(equal(local, remote)) return clone(local);
    if(equal(local, base)) return clone(remote);
    if(equal(remote, base)) return clone(local);
    if(path.length===4 && path[0]==="ganttV2" && path[1]==="byProject" &&
       path[3]==="rows" && Array.isArray(base) && Array.isArray(local) && Array.isArray(remote)){
      return mergeTaskRows(base,local,remote,path,conflicts);
    }
    // A schedule's start, end and duration form one range, even if the
    // individual fields that changed are different.
    if(path.length===5&&path[0]==="ganttV2"&&path[1]==="byProject"&&path[3]==="sched")
      return conflict(path,base,local,remote,conflicts);
    if(object(base) && object(local) && object(remote)){
      const result = {};
      const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
      for(const key of keys){
        const value = mergeValue(field(base, key), field(local, key), field(remote, key), [...path, key], conflicts);
        if(value !== MISSING) result[key] = value;
      }
      return result;
    }
    // Unknown arrays, competing additions, and deletion versus an edit are atomic.
    return conflict(path, base, local, remote, conflicts);
  }

  function projectHours(state, id){
    const record = state.projects?.byId?.[id];
    const map = object(record?.deptHours) ? record.deptHours : (record?.deptHours ?? {});
    const rows = Array.isArray(state.projects?.deptHours) ? state.projects.deptHours.filter(row => row?.projectId === id) : [];
    return { map, rows:rows.map(row => ({ dept:rowIdentity(row)?.dept ?? null, hours:row.hours })) };
  }

  function numericHours(value){
    if(typeof value !== "number" && typeof value !== "string") return null;
    if(typeof value === "string" && !value.trim()) return null;
    const number = Number(typeof value === "string" ? value.replace(",", ".") : value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function hoursTotal(state, id){
    const view = projectHours(state, id);
    if(!object(view.map)) return null;
    const mapped = new Map();
    for(const [dept, raw] of Object.entries(view.map)){
      const hours = numericHours(raw);
      if(hours === null) return null;
      mapped.set(dept, hours);
    }
    const listed = new Map();
    for(const row of view.rows){
      const hours = numericHours(row.hours);
      if(!row.dept || hours === null || listed.has(row.dept)) return null;
      listed.set(row.dept, hours);
    }
    if(mapped.size && listed.size){
      for(const dept of new Set([...mapped.keys(), ...listed.keys()])){
        if((mapped.get(dept) || 0) !== (listed.get(dept) || 0)) return null;
      }
    }
    const total = [...(listed.size ? listed : mapped).values()].reduce((sum, hours) => sum + hours, 0);
    return Number.isFinite(total) ? total : null;
  }

  function restoreBranch(result, source, key, names){
    if(!object(source[key])) return;
    if(!object(result[key])){
      // Do not resurrect a business container deleted by the merge.
      if(has(result, key) || Object.keys(source[key]).some(name => !names.includes(name))) return;
      result[key] = {};
    }
    names.forEach(name => { if(has(source[key], name)) result[key][name] = clone(source[key][name]); });
  }

  function restoreLogoMetadata(result, originals){
    const logo=result.company?.logo;
    if(!object(logo)) return;
    for(const source of [originals[2], originals[1], originals[0]]){
      const candidate=source.company?.logo;
      if(!object(candidate)) continue;
      const content=clone(candidate);LOGO_METADATA.forEach(key=>{delete content[key];});
      if(!equal(logo,content)) continue;
      const timestamp=String(candidate.updatedAt||candidate.uploadedAt||"");
      if(/^\d{4}-\d{2}-\d{2}T/.test(timestamp)) logo.updatedAt=timestamp;
      return;
    }
  }

  function merge(base, local, remote){
    const conflicts = [];
    try{
      if(!object(base)) throw invalid([], "Geen bevestigde basisversie beschikbaar; automatisch samenvoegen is geblokkeerd.");
      const originals = [base, local, remote].map(value => clone(value));
      const projected = originals.map(project);
      const ids = new Set(projected.flatMap(value => Object.keys(value.projects?.byId || {})));
      const changedHours = new Set();
      for(const id of ids){
        const views = projected.map(value => projectHours(value, id));
        const changed = [false, !equal(views[0], views[1]), !equal(views[0], views[2])];
        if(!changed[1] && !changed[2]) continue;
        changedHours.add(id);
        const records = projected.map(value => field(value.projects?.byId, id));
        if(!records.every(object)) continue;
        // Ignore only a derived total. A separate total-only change must not be lost.
        for(const side of [1, 2]){
          const before = field(records[0], "needHours");
          const after = field(records[side], "needHours");
          if(!equal(before, after) && (!changed[side] || numericHours(after) !== hoursTotal(projected[side], id))){
            conflict(["projects", "byId", id, "needHours"], before, field(records[1], "needHours"), field(records[2], "needHours"), conflicts, "Benodigde uren zijn afzonderlijk gewijzigd; de urenbron is niet eenduidig.");
            break;
          }
        }
        records.forEach(record => { delete record.needHours; });
      }
      // A deleted task and a concurrent date-only edit are in separate
      // branches. Do not let a successful field merge orphan its schedule.
      const models=projected.map(s=>s.ganttV2?.byProject||{});
      for(const id of Object.keys(models[0])){
        const [b,l,r]=models.map(group=>group[id]);
        if(!b||!l||!r||!Array.isArray(b.rows)||!Array.isArray(l.rows)||!Array.isArray(r.rows))continue;
        if(equal(b,l)||equal(b,r))continue;
        const rowIds=rows=>rows.map(row=>row?.id);
        if(!equal(rowIds(b.rows),rowIds(l.rows))||!equal(rowIds(b.rows),rowIds(r.rows))){
          if(!equal(l,r))conflict(["ganttV2","byProject",id,"rows"],b.rows,l.rows,r.rows,conflicts,"De taakindeling is intussen gewijzigd.");
        }
      }
      if(conflicts.length)return {ok:false,state:null,conflicts};
      const result = mergeValue(...projected, [], conflicts);
      if(conflicts.length || result === MISSING) return { ok:false, state:null, conflicts };
      for(const id of changedHours){
        const record = result.projects?.byId?.[id];
        if(!object(record)) continue;
        const total = hoursTotal(result, id);
        if(total === null){
          conflict(["projects", "byId", id, "deptHours"], field(base.projects?.byId?.[id], "deptHours"), field(local.projects?.byId?.[id], "deptHours"), field(remote.projects?.byId?.[id], "deptHours"), conflicts, "Urenkaart en urenregels spreken elkaar tegen of bevatten ongeldige uren.");
        }else record.needHours = total;
      }
      if(conflicts.length) return { ok:false, state:null, conflicts };
      LOCAL_ROOT.forEach(key => { if(has(originals[1], key)) result[key] = clone(originals[1][key]); });
      REMOTE_ROOT.forEach(key => { if(has(originals[2], key)) result[key] = clone(originals[2][key]); });
      restoreBranch(result, originals[1], "ganttV2", ["ui", "expanded"]);
      restoreBranch(result, originals[2], "gantt", GANTT_DERIVED);
      restoreBranch(result, originals[2], "capacity", ["updatedAt"]);
      restoreLogoMetadata(result, originals);
      return { ok:true, state:result, conflicts:[] };
    }catch(error){
      return { ok:false, state:null, conflicts:[{ path:error.path || "/", reason:String(error.message || error) }] };
    }
  }

  window.CWS_StateConflict = { project, equal, merge };
})();
