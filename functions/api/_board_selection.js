import '../../js/core/planboard-fields.js';
import {httpError} from './_validation.js';
import {sha256Hex} from './_state_storage.js';

const fields=globalThis.CWSBoardFields;
const invalid=()=>httpError('Controleer de periode, datumkolom en zichtbare selectie.',400,'BOARD_SELECTION_INVALID');
export const restricted=p=>p?.scope==='visible'||p?.scope==='period'||p?.scope==='cells-v1';
function indices(values,length) {
  if(!Array.isArray(values)||values.length>length||
     values.some((v,i)=>!Number.isInteger(v)||v<0||v>=length||(i&&values[i-1]>=v)))throw invalid();
  return values;
}

// Indices refer to the immutable board version, not the current board. Only a
// display value and a small set of formatting properties cross the boundary.
export function selectBoardV1(doc,p){
  if(!restricted(p))throw invalid();
  const cellsOnly=p.scope==='cells-v1';
  if(!cellsOnly&&p.mask!==undefined)throw invalid();
  const period=p.period;
  if(p.scope==='period'){
    if(!period||typeof period.start!=='string'||typeof period.end!=='string'||
       !period.start||!period.end||fields.calendarDay(period.start)!==period.start||
       fields.calendarDay(period.end)!==period.end||period.start>period.end)throw invalid();
    if(p.dateColumn && !doc.columns.some(c=>c.id===p.dateColumn&&!c.hidden&&!c.formula))throw invalid();
  }else if(period)throw invalid();
  const cols=indices(p.columns,doc.columns.length).map(i=>doc.columns[i]).filter(c=>!c.hidden);
  const rows=indices(p.rows,doc.rows.length).map(i=>doc.rows[i]).filter(row=>
    !row.hidden&&fields.inPeriod(row,period,p.dateColumn));
  if(!rows.length||!cols.length)throw httpError('Geen zichtbare regels of kolommen in deze selectie. Controleer de datums inclusief jaartal.',422,'BOARD_SELECTION_EMPTY');
  const read=fields.reader(doc),selected=new Set(cols.map(c=>c.id));
  const sources=new Map(doc.columns.map(c=>[c.id,c]));
  const covered=new Set();
  for(const merge of doc.merges||[]){
    for(const r of merge.rows)for(const c of merge.columns)
      if(r!==merge.rows[0]||c!==merge.columns[0])covered.add(r+'|'+c);
  }
  // A sparse mouse/keyboard selection is a per-row mask, never the
  // Cartesian product of its rows and columns. Do not ignore a bad mask.
  const allowed=new Map();
  if(cellsOnly){
    if(!Array.isArray(p.mask)||p.mask.length!==rows.length||p.rows.length!==rows.length||
      cols.length!==p.columns.length)throw invalid();
    const used=new Set();
    rows.forEach((row,i)=>{
      const entry=p.mask[i];
      if(typeof entry!=='string'||entry.length>1024||!/^\d{1,3}(,\d{1,3})*$/.test(entry))throw invalid();
      const names=new Set();
      for(const j of indices(entry.split(',').map(Number),doc.columns.length)){
        const key=doc.columns[j].id;
        if(!selected.has(key)||row.cells[key]?.hidden||covered.has(row.id+'|'+key))throw invalid();
        names.add(key);used.add(key);
      }
      allowed.set(row,names);
    });
    if(used.size!==cols.length)throw invalid();
  }
  const dependencies=new Map();
  const blocked=new Set();
  for(const col of cols){
    if(!col.formula)continue;
    const todo=[col.id],seen=new Set();
    dependencies.set(col.id,seen);
    while(todo.length){
      const id=todo.pop();
      if(seen.has(id))continue;
      seen.add(id);
      if(!selected.has(id)){blocked.add(col.id);break;}
      todo.push(...Object.values(sources.get(id)?.formula?.refs||{}));
    }
  }
  const columns=cols.map((c,i)=>({id:'c'+i,name:c.name,width:Math.max(64,Math.min(800,Number(c.width)||140))}));
  const output=rows.map((row,index)=>{
    const cells={};
    const hasMaskedSource=cols.some(c=>row.cells[c.id]?.hidden||covered.has(row.id+'|'+c.id));
    cols.forEach((c,i)=>{
      const permitted=allowed.get(row);
      if(permitted&&(!permitted.has(c.id)||c.formula&&[...dependencies.get(c.id)].some(id=>!permitted.has(id))))return;
      const cell=Object.hasOwn(row.cells,c.id)?row.cells[c.id]:null,style=cell?.style||{};
      if(cell?.hidden||covered.has(row.id+'|'+c.id)||blocked.has(c.id)||(c.formula&&hasMaskedSource))return;
      const value=c.formula ? read(row,c.id) : fields.text(cell);
      if(!value)return;
      const shown={text:value};
      if(style.bold===true)shown.style={bold:true};
      if(typeof style.color==='string'&&/^#[a-f0-9]{6}$/i.test(style.color))shown.style={...shown.style,color:style.color};
      cells['c'+i]=shown;
    });
    return {id:'r'+index,cells};
  });
  return {view:doc.view,columns,rows:output};
}

export function publicPresentation(p){
  if(!restricted(p))return p;
  const safe={scope:p.scope,view:p.view};
  if(p.period)safe.period={start:p.period.start,end:p.period.end};
  if(typeof p.note==='string')safe.note=p.note;
  return safe;
}

export async function savedSelection(doc,p){
  if(!restricted(p)){
    if(p?.scope!==undefined&&p.scope!=='full-board')throw invalid();
    return doc;
  }
  if(p.format!==1)throw invalid();
  const result=selectBoardV1(doc,p);
  if(await sha256Hex(JSON.stringify(result))!==p.digest)
    throw httpError('De opgeslagen selectie kon niet worden gecontroleerd.',409,'BOARD_SELECTION_CHANGED');
  return result;
}
