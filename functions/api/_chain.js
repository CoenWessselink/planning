// The recipient is identified by the verified login address. No workspace
// selection, URL parameter, project role or client-supplied licence grants it.
import {httpError} from './_shared.js';
import {projectManagementGate,availableProject} from './_project_members.js';
import {GANTT_PACKAGE_SQL} from './_module_scope.js';
import {scopedDatabase} from './_tenancy.js';
import {readActiveState} from './_state_storage.js';
import {listChainTasks,saveChainStates} from './_chain_sync.js';

export const now=()=>new Date().toISOString();
export const due=()=>new Date(Date.now()+72*3600000).toISOString();
export function missing(){throw httpError('Geen uitnodiging voor dit account gevonden.',404,'CHAIN_NOT_FOUND');}
export function stale(){throw httpError('De planning of de reactie is gewijzigd. Open de laatste versie.',409,'CHAIN_CHANGED');}
export function invalid(){throw httpError('Controleer de gekozen taken, reactie en datums.',400,'CHAIN_INVALID');}
export const closed=row=>row.revoked_at?'revoked':row.expires_at&&row.expires_at<=now()?'expired':'';
export function statusOf(tasks){
  const statuses=new Set(tasks.map(t=>t.status));
  if(statuses.size===1)return tasks[0].status;
  for(const s of ['rejected','counter','review'])if(statuses.has(s))return s;
  return 'partial';
}
export const needsReply=tasks=>tasks.some(t=>!t.unavailable&&['pending','review'].includes(t.status));
export const stateFor=(db,id)=>readActiveState(scopedDatabase(db,id),{recover:false});
export function sourceProject(source,id){
  const project=availableProject(source.state?.projects?.byId,id);
  if(!project)throw httpError('Het project is niet meer beschikbaar.',410,'CHAIN_PROJECT_UNAVAILABLE');
  return {id,name:String(project.name||project.nr||id).slice(0,240)};
}

// Paid-through access is authoritative including a canceled auto-renewal
// within its paid term. A free trial or a manually enabled demo is insufficient.
export const paidSQL=`m.company_id=c.id AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company'
  AND m.role IN ('admin','planner') AND c.status='active' AND c.id<>? AND ${GANTT_PACKAGE_SQL}
  AND c.billing_status IN ('active','canceled') AND julianday(c.billing_access_until)>julianday('now')
  AND (c.id<>'internal' OR EXISTS(SELECT 1 FROM app_users u WHERE u.email=m.email COLLATE NOCASE AND u.active=1 AND u.role=m.role))`;
export const paidGate=(row,id)=>({sql:`EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON m.company_id=c.id WHERE ${paidSQL} AND c.id=?)`,
  values:[row.email,row.company_id,id]});
export const allowed=async(db,gate)=>!!(await db.prepare('SELECT 1 AS ok WHERE '+gate.sql).bind(...gate.values).first());
export function sourceGate(row){
  const auth=projectManagementGate(row.company_id,row.created_by,row.project_id);
  return {sql:`${auth.sql}
    AND EXISTS(SELECT 1 FROM cws_companies c WHERE c.id=? AND ${GANTT_PACKAGE_SQL})
    AND NOT EXISTS(SELECT 1 FROM cws_memberships WHERE company_id=? AND email=? COLLATE NOCASE AND active=0)
    AND (?<>'internal' OR (NOT EXISTS(SELECT 1 FROM app_users WHERE email=? COLLATE NOCASE AND active=0)
      AND NOT EXISTS(SELECT 1 FROM app_users WHERE email=? COLLATE NOCASE AND active=0)))`,
    values:[...auth.values,row.company_id,row.company_id,row.email,row.company_id,row.email,row.created_by]};
}
export const currentSource=(row,source)=>({sql:"EXISTS(SELECT 1 FROM app_state WHERE tenant_id=? AND state_key='main' AND version=?)",values:[row.company_id,source.version]});
export const currentInvite=row=>({sql:"EXISTS(SELECT 1 FROM cws_chain WHERE id=? AND revision=? AND revoked_at IS NULL AND (expires_at IS NULL OR julianday(expires_at)>julianday('now')))",values:[row.id,row.revision]});
export const eventRecord=(db,id,rev,events)=>db.prepare('INSERT INTO cws_chain_events(invite_id,revision,events_json) VALUES(?,?,?)').bind(id,rev,JSON.stringify(events));
export async function commit(db,gates,actions,writes=[]){
  const key=crypto.randomUUID();
  const statements=[
    db.prepare(`INSERT INTO cws_chain_checks(id,allowed) SELECT ?,CASE WHEN ${gates.map(g=>'('+g.sql+')').join(' AND ')} THEN 1 ELSE 0 END`).bind(key,...gates.flatMap(g=>g.values)),
    ...actions,db.prepare('DELETE FROM cws_chain_checks WHERE id=?').bind(key)
  ];
  try{
    if(writes.length)await saveChainStates(db,{writes,statements});
    else await db.batch(statements);
  }catch(e){
    if(/CWS_CHAIN_CHANGED|UNIQUE constraint failed: cws_chain_events/.test(e.message))stale();
    if(/UNIQUE constraint failed: cws_chain\./.test(e.message))throw httpError('Deze partij is al uitgenodigd. Trek de eerdere uitnodiging eerst in.',409,'CHAIN_EXISTS');
    throw e;
  }
}

// Revalidate only the disclosed tasks. A private edit elsewhere in the
// workspace must not invalidate an agreement. Never add a new task silently.
export function recheck(tasks,source,id,actor,events){
  const current=new Map(listChainTasks(source.state,id).map(t=>[t.id,t]));
  return tasks.map(t=>{
    const fresh=current.get(t.id);
    if(!fresh&&t.unavailable)return t;
    if(fresh&&!t.unavailable&&fresh.title===t.title&&fresh.start===t.start&&fresh.end===t.end&&!!fresh.milestone===!!t.milestone)return t;
    const updated={...(fresh||{id:t.id,title:t.title,start:t.start,end:t.end,unavailable:true}),status:'review',actor,at:now(),oldStart:t.start,oldEnd:t.end};
    events.push({action:'change',taskId:t.id,status:'review',start:updated.start,end:updated.end,oldStart:t.start,oldEnd:t.end,actor,at:updated.at,unavailable:!!updated.unavailable});
    return updated;
  });
}
export async function refresh(db,row,source){
  if(closed(row)||row.observed_version===source.version)return row;
  const events=[];
  const tasks=recheck(JSON.parse(row.tasks_json),source,row.project_id,source.row?.updated_by||row.created_by,events);
  const gates=[currentInvite(row),currentSource(row,source),sourceGate(row)];
  if(!events.length){
    await commit(db,gates,[db.prepare('UPDATE cws_chain SET observed_version=? WHERE id=?').bind(source.version,row.id)]);
    return {...row,observed_version:source.version};
  }
  const next={...row,revision:row.revision+1,observed_version:source.version,tasks_json:JSON.stringify(tasks),changed_at:now(),remind_at:needsReply(tasks)?due():null};
  await commit(db,gates,[
    db.prepare('UPDATE cws_chain SET revision=?,observed_version=?,tasks_json=?,changed_at=?,remind_at=? WHERE id=?')
      .bind(next.revision,source.version,next.tasks_json,next.changed_at,next.remind_at,row.id),
    eventRecord(db,row.id,next.revision,events)
  ]);
  return next;
}
export async function recipientRow(db,id,email){
  const row=await db.prepare('SELECT * FROM cws_chain WHERE id=? AND email=? COLLATE NOCASE').bind(id,email).first();
  if(!row)missing();
  if(closed(row))throw httpError('Deze uitnodiging is ingetrokken of verlopen.',410,'CHAIN_CLOSED');
  if(!await allowed(db,sourceGate(row)))missing();
  return row;
}
