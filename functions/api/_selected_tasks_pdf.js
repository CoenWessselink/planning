import {selectionPdf} from './_board_selection_pdf.js';
import {httpError} from './_validation.js';

const labels={
  nl:['Taakselectie','Taak','Start','Einde'],
  en:['Selected tasks','Task','Start','End'],
  de:['Aufgabenauswahl','Aufgabe','Beginn','Ende']
};
const validDate=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;

// The same immutable row IDs, task names and dates feed the personal reader and
// the PDF. Never accept a separate attachment with a narrower task projection.
export async function selectedTasksPdf(db,key,snapshot,presentation,revisionDate){
  const invalid=()=>{throw httpError('Controleer de gekozen taken en periode.',400,'REVISION_TASKS_INVALID');};
  const {selection,period,lang}=presentation;
  if(!Array.isArray(selection)||!selection.length||!Array.isArray(snapshot.rows)||
      !Array.isArray(snapshot.printRows)||snapshot.printRows.length!==selection.length||
      !validDate(period?.start)||!validDate(period?.end)||period.start>period.end||presentation.periodSelected!==true)invalid();
  const ids=new Set(selection),tasks=new Map();
  if(ids.size!==selection.length)invalid();
  for(const row of snapshot.rows){
    if(!row||!ids.has(row.id))continue;
    if(tasks.has(row.id)||!['string','number'].includes(typeof row.id)||row.type==='summary'||row.type==='phase')invalid();
    tasks.set(row.id,row);
  }
  const lines=snapshot.printRows.map(entry=>{
    const task=tasks.get(entry?.id);
    if(!task||!ids.delete(task.id)||!validDate(entry.start)||!validDate(entry.end)||
       entry.start>entry.end||entry.end<period.start||entry.start>period.end)invalid();
    const name=task.name||task.title||String(task.id);
    if(typeof name!=='string')invalid();
    return {cells:{name:{text:name},start:{text:entry.start},end:{text:entry.end}}};
  });
  const locale=['nl','en','de'].includes(lang)?lang:'nl';
  const [title,name,start,end]=labels[locale];
  const [tenantId,projectId,revisionId]=key;
  const {sequence}=await db.prepare(`SELECT COALESCE(MAX(CASE WHEN revision_id=? THEN sequence_no END),
    MAX(sequence_no)+1,1) AS sequence FROM app_revisions WHERE tenant_id=? AND project_id=?`)
    .bind(revisionId,tenantId,projectId).first();
  const columns=[{id:'name',name,width:260},{id:'start',name:start,width:90},{id:'end',name:end,width:90}];
  const project=typeof snapshot.project?.name==='string'?snapshot.project.name:'';
  const bytes=selectionPdf({columns,rows:lines},{name:[project,title].filter(Boolean).join(' - '),
    sequence,kind:'gantt',period,lang:locale,createdAt:validDate(revisionDate)?revisionDate:''});
  let raw='';
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {sequence,name:'Gantt - '+title+' - R'+String(sequence).padStart(2,'0')+'.pdf',base64:btoa(raw)};
}
