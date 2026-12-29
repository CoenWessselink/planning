import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,normalizeEmail,readJsonBody} from './_validation.js';
import {identityContext,requireCompanyContext} from './_tenancy.js';
import {availableProject,projectManagementGate,requireProjectManager} from './_project_members.js';
import {hasModule,requireModule,isModularPlan} from './_module_scope.js';
import {language,requestLanguage} from './_navigation.js';
import {ganttWorkdays} from './_gantt_sources.js';
import {listChainTasks,applyChainDates,importChainTasks} from './_chain_sync.js';
import {allowed,closed,commit,currentInvite,currentSource,due,eventRecord,invalid,missing,needsReply,now,
  paidGate,paidSQL,publicActor,settingsOf,canRequestReply,recipientRow,recheck,refresh,sourceGate,sourceProject,stale,stateFor,statusOf} from './_chain.js';
import {guestBranch,partnerName,inheritedSettings,narrows,revokeBranch,revokeChild} from './_chain_hierarchy.js';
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
function forbidden(){throw httpError('Deze actie is niet toegestaan voor deze uitnodiging.',403,'CHAIN_FORBIDDEN');}
function optionsFor(body,row,tasks,source){
  const settings=settingsOf(row),rights=body.permissions;
  if(rights!==undefined){
    if(!rights||Array.isArray(rights)||typeof rights!=='object')invalid();
    for(const [key,value] of Object.entries(rights)){
      if(!Object.hasOwn(settings.permissions,key)||typeof value!=='boolean')invalid();
      settings.permissions[key]=value;
    }
  }
  if(body.mailActions!==undefined){
    if(typeof body.mailActions!=='boolean')invalid();
    settings.mailActions=body.mailActions;
  }
  if(body.message!==undefined)settings.message=text(body.message,1000);
  if(body.respondBy!==undefined)settings.respondBy=text(body.respondBy,10);
  if(settings.respondBy&&(!isDate(settings.respondBy)||row.expires_at&&settings.respondBy>row.expires_at.slice(0,10)))invalid();
  if(body.contextTaskIds!==undefined){
    if(!Array.isArray(body.contextTaskIds))invalid();
    const context=new Set(body.contextTaskIds);
    if(context.size!==body.contextTaskIds.length||tasks.some(t=>context.has(t.id)))invalid();
    const selected=listChainTasks(source.state,row.project_id).filter(t=>context.has(t.id));
    if(selected.length!==context.size||JSON.stringify(selected).length>750000)invalid();
    settings.contextTaskIds=selected.map(t=>t.id);
  }
  return settings;
}
function expiry(value){
  if(value==null||value==='')return null;
  if(typeof value!=='string'||!isDate(value.slice(0,10))||!Number.isFinite(Date.parse(value))||Date.parse(value)<=Date.now())invalid();
  return new Date(value).toISOString();
}
function contextFor(row,source){
  const context=new Set(settingsOf(row).contextTaskIds);
  return context.size?listChainTasks(source.state,row.project_id).filter(t=>context.has(t.id)):[];
}
function delta(state,oldStart,start){
  const [first,last]=[oldStart,start].sort();
  return Math.sign(Date.parse(start)-Date.parse(oldStart))*ganttWorkdays(state,first,last).filter(day=>day!==last).length;
}
function validChange(t,r){
  if(!isDate(r.start)||!isDate(r.end)||(t.milestone&&r.start!==r.end)||r.start>r.end||(r.start===t.start&&r.end===t.end)||
    Math.abs(Date.parse(r.start)-Date.parse(t.start))>3650*86400000||Date.parse(r.end)-Date.parse(r.start)>3650*86400000)invalid();
}
// Total projected shortage, not an increase over today's shortage. Include
// existing demand on the affected department-days, counting each day once.
function projectedCapacity(state,projectId,tasks){
  const model=globalThis.CWS_CapacityModel,ds=model.departments(state);
  const ids=new Set(tasks.map(t=>t.id)),days=new Map();
  let unassignedHours=0,shortageHours=0,conflictCount=0;
  const rows=model.sourceRows(state,ds.canonical);
  for(const {projectId:pid,taskId,dept,date,hours} of rows){
    if(pid!==projectId||!ids.has(taskId))continue;
    if(!ds.isActive(dept)){unassignedHours+=hours;continue;}
    days.set(date+'|'+dept,{dept,date,total:0});
  }
  for(const {dept,date,hours} of rows){
    const day=days.get(date+'|'+dept);
    if(day)day.total+=hours;
  }
  for(const {dept,date,total} of days.values()){
    const shortage=model.round(total-model.available(state,dept,date,ds.canonical));
    if(shortage>0){conflictCount++;shortageHours+=shortage;}
  }
  return {conflictCount,shortageHours:model.round(shortageHours),unassignedHours:model.round(unassignedHours)};
}
// Restrict derived data as well as input. Hidden successors, their names,
// counts, internal notes and allocations must not be sent to a guest.
function simulation(row,source,changes,sender,tasks,user){
  if(!sender&&!settingsOf(row).permissions.counter)forbidden();
  if(!Array.isArray(changes)||!changes.length||changes.length>tasks.length)invalid();
  const candidates=new Map(tasks.filter(t=>!t.unavailable).map(t=>[t.id,t]));
  const edits=changes.map(r=>{
    const t=candidates.get(r?.id);
    if(!t)invalid();
    candidates.delete(r.id);
    validChange(t,r);
    return {id:t.id,start:r.start,end:r.end,oldStart:t.start,oldEnd:t.end,deltaDays:delta(source.state,t.start,r.start)};
  });
  const visible=sender?null:new Set([...tasks,...contextFor(row,source)].map(t=>t.id));
  const copy=structuredClone(source.state);
  const result=applyChainDates(copy,row.project_id,edits);
  const impacts=result.impacts.filter(t=>sender||visible.has(t.id))
    .map(t=>({...t,deltaDays:delta(source.state,t.oldStart,t.start)}));
  const output={impacts,impactCount:impacts.length,changes:edits};
  // R20 partner negotiation is date-only, even for an optional capacity user.
  if(sender&&!isModularPlan(user?.planKey)&&user?.accessScope==='company'&&['admin','planner'].includes(user.role)&&
    !user.departmentIds?.length&&hasModule(user,'capaciteit')){
    output.capacity=projectedCapacity(copy,row.project_id,[...edits,...impacts]);
  }
  return output;
}
async function view(db,row,project,source,{sender=false,summary=false,targets=[]}={}){
  const tasks=JSON.parse(row.tasks_json),options=settingsOf(row);
  const shaped={id:row.id,companyName:row.company_name,projectId:project.id,projectName:project.name,displayName:row.display_name,email:row.email,
    externalCompany:row.external_company,revision:row.revision,status:closed(row)||statusOf(tasks),expiresAt:row.expires_at,
    deliveryStatus:row.delivery_status,createdAt:row.created_at,history:[],tasks:[],taskCount:tasks.length,blocked:!!row.blocked,
    imported:!!row.target_company_id,syncStatus:row.sync_status,lang:row.lang,respondBy:options.respondBy,permissions:options.permissions};
  if(sender)shaped.parentId=row.parent_id||null;
  if(summary)return shaped;
  if(!sender){
    if(row.parent_id){
      const parent=await db.prepare('SELECT external_company,display_name FROM cws_chain WHERE id=? AND company_id=? AND project_id=?')
        .bind(row.parent_id,row.company_id,row.project_id).first();
      if(!parent)missing();
      shaped.invitedBy=partnerName(parent);
    }
    shaped.children=options.permissions.reshare?await guestBranch(db,row,source):[];
  }
  Object.assign(shaped,{message:options.message,mailActions:options.mailActions,contextTasks:contextFor(row,source)});
  if(!sender&&row.target_company_id&&targets.some(t=>t.companyId===row.target_company_id)){
    Object.assign(shaped,{targetCompanyId:row.target_company_id,targetProjectId:row.target_project_id,importedTaskIds:JSON.parse(row.imported_json)});
  }
  const visibleActor=record=>{
    if(!record.actor&&!record.actorRole)return {...record,actor:''};
    const details={...publicActor(row,record.actor),...record};
    if(!sender&&details.actorRole!=='guest'){
      // An internal login address is not contact data for a project guest.
      if(!details.actorName||details.actorName.includes('@'))details.actorName=row.company_name;
      details.actor=row.company_name;
    }
    return details;
  };
  const {results}=await db.prepare('SELECT revision,events_json FROM cws_chain_events WHERE invite_id=? ORDER BY sequence DESC').bind(row.id).all();
  shaped.history=results.flatMap(r=>JSON.parse(r.events_json).map(e=>{
    const record=visibleActor({...e,revision:r.revision});
    if(!sender){delete record.contextTaskIds;delete record.previousSettings;}
    return record;
  }));
  for(const t of tasks){
    const task=visibleActor(t);
    if(t.status==='counter'&&!closed(row)&&!row.blocked&&(sender||options.permissions.counter)){
      try{
        const {impacts,impactCount}=simulation(row,source,[{id:t.id,start:t.proposedStart,end:t.proposedEnd}],sender,tasks);
        Object.assign(task,{impacts,impactCount});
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
      row.company_name=(await db.prepare('SELECT name FROM cws_companies WHERE id=?').bind(row.company_id).first()).name;
      row=await refresh(db,row,source);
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
  // R21: background markers have no use for a complete task list when the
  // project has no invitations. Keep the validated manager and project checks.
  const markersOnly=q.get('markers')==='1'&&!invites.length;
  return json({ok:true,project,companyName:company.name,version:source.version,tasks:markersOnly?[]:listChainTasks(source.state,pid),invites});
}

async function invite(context,body,ctx,source,project,parent=null,gates=[]){
  const db=ctx.rawDb||ctx.db,tenantId=parent?.company_id||ctx.tenantId,identity=ctx.identity;
  const managerEmail=parent?.created_by||identity.email;
  const inherited=parent?inheritedSettings(parent,body):null;
  const email=normalizeEmail(body.email),ts=now(),id=crypto.randomUUID();
  if(email===identity.email||email===managerEmail||!Array.isArray(body.taskIds)||!body.taskIds.length)invalid();
  const ids=new Set(body.taskIds),tasks=listChainTasks(source.state,project.id).filter(t=>ids.has(t.id)).map(t=>({...t,status:'pending'}));
  if(tasks.length!==body.taskIds.length||JSON.stringify(tasks).length>750000)invalid();
  const row={id,company_id:tenantId,company_name:parent?.company_name||ctx.company.name,parent_id:parent?.id||null,project_id:project.id,email,display_name:text(body.displayName)||email,
    external_company:text(body.externalCompany),lang:language(body.lang,requestLanguage(context.request)),expires_at:parent?parent.expires_at:expiry(body.expiresAt),created_by:managerEmail,
    created_at:ts,tasks_json:JSON.stringify(tasks),revision:1,delivery_status:'sending',observed_version:source.version};
  const settings=inherited||optionsFor(body,row,tasks,source);
  row.settings_json=JSON.stringify(settings);
  const author=parent?{actorRole:'partner',actorName:partnerName(parent),actorCompany:partnerName(parent)}
    :publicActor(row,identity.email,ctx.user.display_name);
  const env=envFor(context),inviteUrl=chainUrl(env,row);
  const auth=projectManagementGate(tenantId,managerEmail,project.id,row.expires_at);
  if(!await allowed(db,sourceGate(row))||!await allowed(db,auth))throw httpError('Controleer de ontvanger en de geldigheidsduur van uw projectrechten.',403,'CHAIN_FORBIDDEN');
  await commit(db,[...gates,auth,sourceGate(row),currentSource(row,source)],[
    db.prepare(`UPDATE cws_chain SET revoked_at=? WHERE company_id=? AND project_id=? AND email=? AND revoked_at IS NULL AND expires_at<=?`).bind(ts,tenantId,project.id,email,ts),
    db.prepare(`INSERT INTO cws_chain (id,company_id,project_id,email,display_name,external_company,created_by,created_at,lang,expires_at,observed_version,tasks_json,remind_at,last_sent,settings_json,parent_id)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,tenantId,project.id,email,row.display_name,row.external_company,managerEmail,ts,row.lang,row.expires_at,source.version,row.tasks_json,canRequestReply(row)?due():null,ts,row.settings_json,row.parent_id),
    eventRecord(db,id,1,tasks.map(t=>({action:'invite',taskId:t.id,...author,actor:identity.email,at:ts,status:'pending',start:t.start,end:t.end})))
  ]);
  row.delivery_status=await notify(db,env,parent?{...row,invitedBy:partnerName(parent)}:row,project,'invite');
  if(parent)return json({ok:true,deliveryStatus:row.delivery_status},201);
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
    if(!review&&!settingsOf(row).permissions[r.status==='counter'?'counter':'respond'])forbidden();
    selected.add(t.id);
    const next={id:t.id,title:t.title,start:t.start,end:t.end,...(t.milestone?{milestone:true}:{}),status:r.status,reason,actor,at:now()};
    if(r.status==='counter'){
      validChange(t,r);
      Object.assign(next,{proposedStart:r.start,proposedEnd:r.end,deltaDays:delta(source.state,t.start,r.start)});
    }
    if(review&&r.status==='accepted'){
      Object.assign(next,{oldStart:t.start,oldEnd:t.end,start:t.proposedStart,end:t.proposedEnd});
      moves.push({id:t.id,start:next.start,end:next.end});
    }
    events.push({action:body.action,taskId:t.id,status:r.status,actor,at:next.at,reason,oldStart:t.start,oldEnd:t.end,start:next.proposedStart||next.start,end:next.proposedEnd||next.end});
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
  if(!['invite','review','respond','remind','revoke','import','comment','simulate','permissions','delegate','undelegate'].includes(action))invalid();
  const sender=['comment','simulate'].includes(action)?!!body.projectId:!['respond','import','delegate','undelegate'].includes(action);
  const ctx=sender?await manager(context,required(body.projectId),true):authOnly(await identityContext(context));
  const db=ctx.rawDb||ctx.db,actor=ctx.identity.email,env=envFor(context);
  if(sender&&action==='simulate'&&!body.inviteId){
    const source=await stateFor(db,ctx.tenantId),project=sourceProject(source,body.projectId);
    if(body.expectedVersion!=null&&body.expectedVersion!==source.version)stale();
    const planned=listChainTasks(source.state,project.id);
    const projected=simulation({project_id:project.id},source,body.changes,true,planned,ctx.user);
    return json({ok:true,version:source.version,...projected});
  }
  const id=action==='invite'?'':required(body.inviteId);
  let row=sender?(id?await db.prepare('SELECT * FROM cws_chain WHERE id=? AND company_id=? AND project_id=?').bind(id,ctx.tenantId,body.projectId).first():null):await recipientRow(db,id,actor);
  if(id&&!row)missing();
  const companyId=sender?ctx.tenantId:row.company_id;
  const source=await stateFor(db,companyId),project=sourceProject(source,sender?body.projectId:row.project_id);
  if(action==='invite')return invite(context,body,ctx,source,project);
  if(closed(row))stale();
  const gates=sender?[projectManagementGate(companyId,actor,project.id)]:[];
  const ts=now(),events=[],writes=[],extra=[];
  if(action==='revoke'){
    if(body.revision!==row.revision)stale();
    const author={actor,...publicActor({...row,company_name:ctx.company.name},actor,ctx.user.display_name)};
    await commit(db,[...gates,currentInvite(row)],revokeBranch(db,row,ts,author));
    return json({ok:true});
  }
  if(!await allowed(db,sourceGate(row)))missing();
  row.company_name=(await db.prepare('SELECT name FROM cws_companies WHERE id=?').bind(companyId).first()).name;
  row=await refresh(db,row,source);
  if(body.revision!==row.revision)stale();
  gates.push(sourceGate(row),currentSource(row,source),currentInvite(row));
  if(action==='delegate'){
    try{return await invite(context,body,ctx,source,project,row,gates);}
    catch(e){
      // A guest has no right to learn whether an address is in another branch.
      if(e.code==='CHAIN_EXISTS')forbidden();
      throw e;
    }
  }
  if(action==='undelegate'){
    if(!settingsOf(row).permissions.reshare)forbidden();
    required(body.childId);
    await revokeChild(db,row,body,gates,ts);
    return json({ok:true});
  }
  let tasks=JSON.parse(row.tasks_json),stateChanged=false;
  if(action==='simulate')return json({ok:true,revision:row.revision,...simulation(row,source,body.changes,sender,tasks,ctx.user)});
  if(action==='comment'){
    if(!sender&&!settingsOf(row).permissions.comment)forbidden();
    const taskId=body.taskId?required(body.taskId):null;
    const task=taskId&&tasks.find(t=>t.id===taskId&&!t.unavailable);
    if(taskId&&!task)invalid();
    if(typeof body.note!=='string'||!body.note.trim())invalid();
    events.push({action,actor,at:ts,taskId,note:text(body.note,1000)});
  }else if(action==='permissions'){
    if(row.parent_id)forbidden();
    const previousSettings=settingsOf(row),oldEnd=row.expires_at;
    if(body.expiresAt!==undefined)row.expires_at=expiry(body.expiresAt);
    const auth=projectManagementGate(companyId,actor,project.id,row.expires_at);
    if(!await allowed(db,auth))forbidden();
    gates.push(auth);
    const options=optionsFor(body,row,tasks,source);
    if(narrows(previousSettings,options,oldEnd,row.expires_at)){
      extra.push(...revokeBranch(db,row,ts,{actor,...publicActor(row,actor,ctx.user.display_name)},false));
    }
    row.settings_json=JSON.stringify(options);
    events.push({action,actor,at:ts,previousSettings,expiresAt:row.expires_at,permissions:options.permissions,
      contextTaskIds:options.contextTaskIds,respondBy:options.respondBy,mailActions:options.mailActions});
  }else if(action==='remind'){
    if(!canRequestReply(row)||!needsReply(tasks))invalid();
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
  const author=publicActor(row,actor,ctx.user?.display_name);
  for(const e of events)Object.assign(e,author);
  const changedIds=new Set(events.filter(e=>e.status).map(e=>e.taskId));
  for(const t of tasks)if(changedIds.has(t.id))Object.assign(t,author);
  row.tasks_json=JSON.stringify(tasks);
  const rev=row.revision+1,sendGuest=['remind','review','permissions'].includes(action)||action==='comment'&&sender;
  // A cron claim can run between the read and the commit without bumping
  // revision. Never restore an already claimed reminder or change notice.
  const keepReminder=['import','comment'].includes(action);
  const remindAt=action==='remind'||!canRequestReply(row)||!needsReply(tasks)?null:due();
  await commit(db,gates,[
    db.prepare(`UPDATE cws_chain SET revision=?,observed_version=?,tasks_json=?,target_company_id=?,target_project_id=?,
      imported_json=?,sync_status=?,remind_at=CASE WHEN ? THEN remind_at ELSE ? END,
      last_sent=COALESCE(?,last_sent),delivery_status=COALESCE(?,delivery_status),settings_json=?,expires_at=? WHERE id=?`)
      .bind(rev,source.version+Number(stateChanged),row.tasks_json,row.target_company_id,row.target_project_id,
        row.imported_json,row.sync_status,Number(keepReminder),remindAt,sendGuest?ts:null,sendGuest?'sending':null,
        row.settings_json,row.expires_at,id),
    eventRecord(db,id,rev,events),...extra
  ],writes);
  const deliveryStatus=action==='import'?undefined:await notify(db,env,{...row,revision:rev},project,action,events);
  return json({ok:true,stateChanged,revision:rev,deliveryStatus,syncStatus:row.sync_status,
    ...(action==='import'?{targetProjectId:row.target_project_id,targetCompanyId:row.target_company_id}:{})});
}

export async function onRequestGet(context){try{return await get(context);}catch(e){return errorResponse(e);}}
export async function onRequestPost(context){try{return await post(context);}catch(e){return errorResponse(e);}}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
