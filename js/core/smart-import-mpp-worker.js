// The replaceable reader stays separate from the application and runs only on demand.
import {read} from '/assets/import-mpp/0.2.0/dist/mpp.js';
const encode=value=>String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const tag=(name,value)=>value==null||value===''?'':'<'+name+'>'+encode(value)+'</'+name+'>';
const tags=obj=>Object.entries(obj).map(([k,v])=>tag(k,v)).join('');
const duration=hours=>Number.isFinite(hours)&&hours>=0?'PT'+Number(hours.toFixed(7))+'H':'';
const limit=condition=>{if(!condition)throw Error('SOURCE_LIMIT');};
const kinds=['finish_to_finish','finish_to_start','start_to_finish','start_to_start'];
function convert(bytes,name) {
  limit(bytes.byteLength>0&&bytes.byteLength<=10*1024*1024);
  const {project:p,diagnostics}=read(bytes,{preserveUnknownFields:false,includeCustomFlags:false});
  limit(p.tasks.length<=5000&&p.relations.length<=30000&&p.assignments.length<=50000);
  const props=p.properties, byTask=new Map(), people=new Map(), resources=new Map(p.resources.map(r=>[r.id,r.name]));
  const add=(map,id,value)=>{if(!map.has(id))map.set(id,[]);map.get(id).push(value);};
  for(const a of p.assignments){
    const who=resources.get(a.resource);if(!who||a.resource===0)continue;
    add(people,a.task,who+(Number.isFinite(a.work?.hours)?' ('+Number(a.work.hours.toFixed(3))+' h)':''));
  }
  for(const link of p.relations) {
    const lag=link.lag||{}, standard=['minutes','hours','days','weeks','months','project_default'].includes(lag.unit);
    const value=Number.isFinite(lag.minutes)?lag.minutes*10:lag.raw;
    add(byTask,link.to,'<PredecessorLink>'+tags({PredecessorUID:link.from,Type:kinds.indexOf(link.type),LinkLag:value,LagFormat:standard&&Number.isFinite(lag.minutes)?7:8})+'</PredecessorLink>');
  }
  let xml='<Project xmlns="http://schemas.microsoft.com/project">'+tags({
    Title:props.title||p.tasks.find(t=>t.id===0)?.name||name.replace(/\.mpp$/i,''),
    MinutesPerDay:props.minutes_per_day,StartDate:props.start,FinishDate:props.finish
  })+'<Tasks>';
  let unsupportedNotes=0;
  for(const t of p.tasks){
    const note=[t.notes?.text];
    if(!t.notes?.text&&t.notes?.raw?.length)unsupportedNotes++;
    if(people.has(t.id))note.push('MS Project · resources: '+people.get(t.id).join(', '));
    if(t.constraint?.date)note.push('MS Project · '+t.constraint.kind+' '+t.constraint.date);
    const notes=note.filter(Boolean).join('\n');
    limit(notes.length<=9600);
    xml+='<Task>'+tags({
      UID:t.id,Name:t.name,OutlineLevel:t.outline_level,WBS:t.wbs,Summary:t.summary?1:0,
      Milestone:t.milestone?1:0,Active:t.active===false?0:1,Start:t.start,Finish:t.finish,
      Work:duration(t.work?.hours),PercentComplete:t.percent_complete?.raw,
      Deadline:t.deadline,ActualFinish:t.actual_finish,Notes:notes,
      Duration:duration(t.duration?.minutes/60),DurationFormat:['minutes','hours','days','weeks','months','project_default'].includes(t.duration?.unit)?7:8
    })+(byTask.get(t.id)||[]).join('')+'</Task>';
    limit(xml.length<=10*1024*1024);
  }
  xml+='</Tasks></Project>';
  return {xml,assignments:people.size,unsupportedNotes,issues:[...new Set(diagnostics.map(d=>d.code))]};
}
self.onmessage=({data})=>{
  try{self.postMessage(convert(data.bytes,data.name));}
  catch(e){self.postMessage({failure:e.code||e.message||'malformed'});}
};
