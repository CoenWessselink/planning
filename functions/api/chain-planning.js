import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {identityContext,requireCompanyContext} from './_tenancy.js';
import {availableProject,projectManagementGate,requireProjectManager} from './_project_members.js';
import {requireModule} from './_module_scope.js';
import {language,requestLanguage} from './_navigation.js';
import {ganttWorkdays} from './_gantt_sources.js';
import {listChainTasks,applyChainDates,importChainTasks} from './_chain_sync.js';
import {allowed,closed,commit,currentInvite,currentSource,due,eventRecord,invalid,missing,needsReply,now,
  paidGate,paidSQL,recipientRow,recheck,refresh,sourceGate,sourceProject,stale,stateFor,statusOf} from './_chain.js';
import {chainUrl,notify} from './_chain_mail.js';

const required=(v,field='ID')=>cleanString(v,{field,max:160,allowEmpty:false});
const text=(v,max=160)=>cleanString(v??'',{max});
const authOnly=ctx=>{if(ctx.supportSession)throw httpError('Gebruik uw eigen account.',403,'PERSONAL_ACCOUNT_REQUIRED');return ctx;};
const envFor=context=>({...context.env,CWS_APP_URL:context.env.CWS_APP_URL||new URL(context.request.url).origin});
async function manager(context,projectId,write){
  const ctx=authOnly(await requireCompanyContext(context,{requireExpectedCompany:write}));
  requireModule(ctx.user,'gantt');
  requireProjectManager(ctx.user,projectId);
  return ctx;
}
async function targetList(db,row){
  const {results}=await db.prepare(`SELECT c.id,c.name FROM cws_memberships m JOIN cws_companies c ON m.company_id=c.id
    WHERE ${paidSQL} AND (? IS NULL OR c.id=?) ORDER BY c.name`).bind(row.email,row.company_id,row.target_company_id,row.target_company_id).all();
  const targets=[];
  for(const company of results){
    const {state}=await stateFor(db,company.id);
    const projects=Object.keys(state?.projects?.byId||{}).filter(id=>availableProject(state.projects.byId,id)&&state.projects.byId[id].status!=='Gereed')
      .map(id=>sourceProject({state},id));
    targets.push({companyId:company.id,name:company.name,projects});
  }
  return targets;
}
async function view(db,row,project,source,{sender=false,summary=false,targets=[]}={}){
  const tasks=JSON.parse(row.tasks_json);
  const shaped={id:row.id,companyName:row.company_name,projectId:project.id,projectName:project.name,displayName:row.display_name,email:row.email,
    externalCompany:row.external_company,revision:row.revision,status:closed(row)||statusOf(tasks),expiresAt:row.expires_at,
    deliveryStatus:row.delivery_status,createdAt:row.created_at,history:[],tasks:[],taskCount:tasks.length,blocked:!!row.blocked,imported:!!row.target_company_id,syncStatus:row.sync_status};
  if(summary)return shaped;
  if(!sender&&row.target_company_id&&targets.some(t=>t.companyId===row.target_company_id)){
    Object.assign(shaped,{targetCompanyId:row.target_company_id,targetProjectId:row.target_project_id,importedTaskIds:JSON.parse(row.imported_json)});
  }
  const who=actor=>sender||actor===row.email?actor:row.company_name;
  const {results}=await db.prepare('SELECT events_json FROM cws_chain_events WHERE invite_id=? ORDER BY sequence DESC').bind(row.id).all();
  shaped.history=results.flatMap(r=>JSON.parse(r.events_json)).map(e=>({...e,actor:who(e.actor)}));
  for(const t of tasks){
    const task={...t,actor:t.actor?who(t.actor):''};
    if(t.status==='counter'&&!closed(row)&&!row.blocked){
      try{
        const {impacts}=applyChainDates(structuredClone(source.state),project.id,[{id:t.id,start:t.proposedStart,end:t.proposedEnd}]);
        task.impactCount=impacts.length;
        if(sender)task.impacts=impacts;
      }catch{task.conflict=true;}
    }
    shaped.tasks.push(task);
  }
  return shaped;
}
async function get(context){
  const q=new URL(context.request.url).searchParams;
  if(q.has('inviteId')||q.get('inbox')==='1'){
    const {db,identity}=authOnly(await identityContext(context));
    if(q.has('inviteId')){
      let row=await recipientRow(db,required(q.get('inviteId')),identity.email);
      const source=await stateFor(db,row.company_id),project=sourceProject(source,row.project_id);
      row=await refresh(db,row,source);
      row.company_name=(await db.prepare('SELECT name FROM cws_companies WHERE id=?').bind(row.company_id).first()).name;
      const targets=await targetList(db,row);
      return json({ok:true,invite:await view(db,row,project,source,{targets}),targets});
    }
    const rows=await db.prepare(`SELECT i.*,c.name AS company_name FROM cws_chain i JOIN cws_companies c ON i.company_id=c.id
      WHERE i.email=? COLLATE NOCASE AND i.revoked_at IS NULL AND (i.expires_at IS NULL OR i.expires_at>?) ORDER BY i.created_at DESC`).bind(identity.email,now()).all();
    const cache=new Map(),invites=[];
    for(const entry of rows.results){
      if(!await allowed(db,sourceGate(entry)))continue;
      if(!cache.has(entry.company_id))cache.set(entry.company_id,await stateFor(db,entry.company_id));
      const source=cache.get(entry.company_id);
      if(!availableProject(source.state?.projects?.byId,entry.project_id))continue;
      const row=await refresh(db,entry,source);
      invites.push(await view(db,row,sourceProject(source,row.project_id),source,{summary:true}));
    }
    return json({ok:true,invites});
  }
  const pid=required(q.get('projectId'),'Project');
  const {rawDb:db,company,tenantId}=await manager(context,pid,false);
  const source=await stateFor(db,tenantId),project=sourceProject(source,pid);
  const {results}=await db.prepare('SELECT * FROM cws_chain WHERE company_id=? AND project_id=? ORDER BY created_at DESC').bind(tenantId,pid).all();
  const invites=[];
  for(let row of results){
    row.company_name=company.name;
    if(!closed(row)&&await allowed(db,sourceGate(row)))row=await refresh(db,row,source);
    else if(!closed(row))row.blocked=true;
    invites.push(await view(db,row,project,source,{sender:true}));
  }
  return json({ok:true,project,tasks:listChainTasks(source.state,pid),invites});
}

async function invite(context,body,ctx,source,project){
  const {rawDb:db,tenantId,identity,company}=ctx;
  const email=normalizeEmail(body.email),ts=now(),id=crypto.randomUUID();
  if(email===identity.email||!Array.isArray(body.taskIds)||!body.taskIds.length)invalid();
  const ids=new Set(body.taskIds),tasks=listChainTasks(source.state,project.id).filter(t=>ids.has(t.id)).map(t=>({...t,status:'pending'}));
  if(tasks.length!==body.taskIds.length||JSON.stringify(tasks).length>750000)invalid();
  const expires=body.expiresAt?new Date(body.expiresAt):null;
  if(expires&&!(expires.getTime()>Date.now()))invalid();
  const row={id,company_id:tenantId,company_name:company.name,project_id:project.id,email,display_name:text(body.displayName)||email,
    external_company:text(body.externalCompany),lang:language(body.lang,requestLanguage(context.request)),expires_at:expires?.toISOString()||null,created_by:identity.email,
    created_at:ts,tasks_json:JSON.stringify(tasks),revision:1,delivery_status:'sending',observed_version:source.version};
  const env=envFor(context),inviteUrl=chainUrl(env,row);
  const auth=projectManagementGate(tenantId,identity.email,project.id,row.expires_at);
  if(!await allowed(db,sourceGate(row))||!await allowed(db,auth))throw httpError('Controleer de ontvanger en de geldigheidsduur van uw projectrechten.',403,'CHAIN_FORBIDDEN');
  await commit(db,[auth,sourceGate(row),currentSource(row,source)],[
    db.prepare(`UPDATE cws_chain SET revoked_at=? WHERE company_id=? AND project_id=? AND email=? AND revoked_at IS NULL AND expires_at<=?`).bind(ts,tenantId,project.id,email,ts),
    db.prepare(`INSERT INTO cws_chain (id,company_id,project_id,email,display_name,external_company,created_by,created_at,lang,expires_at,observed_version,tasks_json,remind_at,last_sent)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,tenantId,project.id,email,row.display_name,row.external_company,identity.email,ts,row.lang,row.expires_at,source.version,row.tasks_json,due(),ts),
    eventRecord(db,id,1,tasks.map(t=>({action:'invite',taskId:t.id,actor:identity.email,at:ts,status:'pending',start:t.start,end:t.end})))
  ]);
  row.delivery_status=await notify(db,env,row,project,'invite');
  return json({ok:true,inviteUrl,deliveryStatus:row.delivery_status,invite:await view(db,row,project,source,{sender:true})},201);
}
const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function decide(body,row,source,actor,events){
  const review=body.action==='review',response=body.responses;
  if(!Array.isArray(response)||!response.length||response.some(item=>!item||typeof item!=='object'))invalid();
  const byId=new Map(response.map(r=>[r.taskId,r])),moves=[];
  const selected=new Set();
  let tasks=JSON.parse(row.tasks_json).map(t=>{
    if(!byId.has(t.id))return t;
    const r=byId.get(t.id),reason=text(r.reason,1000);
    if(t.unavailable||(review&&t.status!=='counter')||!(review?['accepted','rejected']:['accepted','rejected','counter','declined']).includes(r.status))invalid();
    if(r.status==='rejected'&&!reason)throw httpError('Geef aan waarom u niet akkoord gaat.',400,'CHAIN_REASON_REQUIRED');
    selected.add(t.id);
    const next={id:t.id,title:t.title,start:t.start,end:t.end,...(t.milestone?{milestone:true}:{}),status:r.status,reason,actor,at:now()};
    if(r.status==='counter'){
      if(!isDate(r.start)||!isDate(r.end)||(t.milestone&&r.start!==r.end)||r.start>r.end||(r.start===t.start&&r.end===t.end)||
          Math.abs(Date.parse(r.start)-Date.parse(t.start))>3650*86400000||Date.parse(r.end)-Date.parse(r.start)>3650*86400000)invalid();
      const [first,last]=[t.start,r.start].sort();
      const delta=ganttWorkdays(source.state,first,last).filter(day=>day!==last).length;
      Object.assign(next,{proposedStart:r.start,proposedEnd:r.end,deltaDays:Math.sign(Date.parse(r.start)-Date.parse(t.start))*delta});
    }
    if(review&&r.status==='accepted'){
      Object.assign(next,{oldStart:t.start,oldEnd:t.end,start:t.proposedStart,end:t.proposedEnd});
      moves.push({id:t.id,start:next.start,end:next.end});
    }
    events.push({action:body.action,taskId:t.id,status:r.status,actor,at:next.at,reason,start:next.proposedStart||next.start,end:next.proposedEnd||next.end});
    return next;
  });
  if(selected.size!==response.length)invalid();
  if(moves.length){
    applyChainDates(source.state,row.project_id,moves);
    tasks=recheck(tasks,source,row.project_id,actor,events);
  }
  return {tasks,stateChanged:!!moves.length};
}

async function syncTarget(db,row,project,source,tasks,body,gates,writes){
  const explicit=body.action==='import',prior=JSON.parse(row.imported_json);
  const targetId=explicit?required(body.targetCompanyId):row.target_company_id;
  const pid=explicit?text(body.targetProjectId):row.target_project_id;
  if(row.target_company_id&&(targetId!==row.target_company_id||pid&&pid!==row.target_project_id))
    throw httpError('Deze planning is al aan een ander project gekoppeld.',409,'CHAIN_LINKED');
  const consent=paidGate(row,targetId);
  if(!await allowed(db,consent))throw httpError('Overnemen vereist een actief abonnement en planningsrechten bij uw eigen bedrijf.',403,'CHAIN_SUBSCRIPTION_REQUIRED');
  const ids=tasks.filter(t=>t.status==='accepted'&&!t.unavailable).map(t=>t.id);
  if(!ids.length)throw httpError('Geef eerst akkoord op de gewenste werkzaamheden.',409,'CHAIN_ACCEPT_FIRST');
  const target=await stateFor(db,targetId);
  if(!target.state)stale();
  const result=importChainTasks(target.state,{linkId:row.id,projectId:row.target_project_id||pid||undefined,
    projectName:project.name,create:!row.target_project_id&&!pid,importedIds:prior,tasks:listChainTasks(source.state,project.id,ids)});
  gates.push(consent);
  writes.push({state:target.state,baseVersion:target.version,tenantId:targetId,email:row.email});
  return {target_company_id:targetId,target_project_id:result.projectId,imported_json:JSON.stringify([...new Set([...prior,...ids])]),sync_status:'synced'};
}

async function post(context){
  assertSameOrigin(context.request,context.env||{});
  const body=await readJsonBody(context.request,512000),action=body?.action;
  if(!['invite','review','respond','remind','revoke','import'].includes(action))invalid();
  const sender=!['respond','import'].includes(action);
  const ctx=sender?await manager(context,required(body.projectId),true):authOnly(await identityContext(context));
  const db=ctx.rawDb||ctx.db,actor=ctx.identity.email,env=envFor(context);
  const id=action==='invite'?'':required(body.inviteId);
  let row=sender?(id?await db.prepare('SELECT * FROM cws_chain WHERE id=? AND company_id=? AND project_id=?').bind(id,ctx.tenantId,body.projectId).first():null):await recipientRow(db,id,actor);
  if(id&&!row)missing();
  const companyId=sender?ctx.tenantId:row.company_id;
  const source=await stateFor(db,companyId),project=sourceProject(source,sender?body.projectId:row.project_id);
  if(action==='invite')return invite(context,body,ctx,source,project);
  if(closed(row))stale();
  const gates=sender?[projectManagementGate(companyId,actor,project.id)]:[];
  const ts=now(),events=[],writes=[];
  if(action==='revoke'){
    if(body.revision!==row.revision)stale();
    await commit(db,[...gates,currentInvite(row)],[
      db.prepare('UPDATE cws_chain SET revoked_at=?,revision=revision+1,remind_at=NULL,changed_at=NULL WHERE id=?').bind(ts,id),
      eventRecord(db,id,row.revision+1,[{action,actor,status:'revoked',at:ts}])
    ]);
    return json({ok:true});
  }
  if(!await allowed(db,sourceGate(row)))missing();
  row=await refresh(db,row,source);
  if(body.revision!==row.revision)stale();
  row.company_name=(await db.prepare('SELECT name FROM cws_companies WHERE id=?').bind(companyId).first()).name;
  gates.push(sourceGate(row),currentSource(row,source),currentInvite(row));
  let tasks=JSON.parse(row.tasks_json),stateChanged=false;
  if(action==='remind'){
    if(!needsReply(tasks))invalid();
    if(Date.parse(row.last_sent)>Date.now()-60000)throw httpError('Wacht één minuut voor een nieuwe herinnering.',429,'CHAIN_WAIT');
    events.push({action,actor,at:ts});
  }else if(action==='import'){
    Object.assign(row,await syncTarget(db,row,project,source,tasks,body,gates,writes));
    events.push({action,actor,at:ts});
  }else{
    ({tasks,stateChanged}=decide(body,row,source,actor,events));
    if(stateChanged)writes.push({state:source.state,baseVersion:source.version,tenantId:companyId,email:actor});
    // Acceptance is independent from importing. Once linked, only approved
    // dates can flow into a paid workspace. Never override a local conflict.
    if(row.target_company_id&&events.some(e=>e.status==='accepted')){
      try{Object.assign(row,await syncTarget(db,row,project,source,tasks,body,gates,writes));}
      catch(e){
        if(![400,403,404,409].includes(e.status))throw e;
        row.sync_status='paused';
      }
    }
  }
  const rev=row.revision+1,sendGuest=action==='remind'||action==='review';
  const remindAt=action==='import'?row.remind_at:action==='remind'||!needsReply(tasks)?null:due();
  await commit(db,gates,[
    db.prepare(`UPDATE cws_chain SET revision=?,observed_version=?,tasks_json=?,target_company_id=?,target_project_id=?,
      imported_json=?,sync_status=?,remind_at=?,changed_at=?,last_sent=?,delivery_status=? WHERE id=?`)
      .bind(rev,source.version+Number(stateChanged),JSON.stringify(tasks),row.target_company_id,row.target_project_id,
        row.imported_json,row.sync_status,remindAt,sendGuest||!tasks.some(t=>t.status==='review')?null:row.changed_at,sendGuest?ts:row.last_sent,sendGuest?'sending':row.delivery_status,id),
    eventRecord(db,id,rev,events)
  ],writes);
  const deliveryStatus=action==='import'?undefined:await notify(db,env,{...row,revision:rev},project,action,events);
  return json({ok:true,stateChanged,revision:rev,deliveryStatus,syncStatus:row.sync_status,
    ...(action==='import'?{targetProjectId:row.target_project_id,targetCompanyId:row.target_company_id}:{})});
}

export async function onRequestGet(context){try{return await get(context);}catch(e){return errorResponse(e);}}
export async function onRequestPost(context){try{return await post(context);}catch(e){return errorResponse(e);}}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
