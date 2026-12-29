import { storageSource } from './_file_usage.js';
import {latestProviderObservation} from './_provider_observations.js';
import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,prepareAudit,verifyRequiredSchema} from './_shared.js';
import {requirePlatformContext} from './_tenancy.js';
import {readJsonBody} from './_validation.js';
import {sha256Hex} from './_state_storage.js';

const kinds=['backup','restore','release','monitor'];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hex64=/^[a-f0-9]{64}$/i;
const invalid=()=>httpError('Ongeldig controlerapport. Gebruik uitsluitend de gevraagde samenvatting.',400,'OPERATIONS_REPORT_INVALID');
function text(value,max,pattern){if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u001f]/.test(value)||pattern&&!pattern.test(value))throw invalid();return value.trim();}
function keys(value,allowed){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw invalid();}
function report(body){
  keys(body,['id','kind','outcome','checkedAt','reportName','reportSha256','sourceCommit','summary','reason','confirmed']);
  if(body.confirmed!==true||!kinds.includes(body.kind)||!['pass','fail','unknown'].includes(body.outcome))throw invalid();
  const id=text(body.id,36,uuid),reportName=text(body.reportName,120,/^[a-zA-Z0-9][a-zA-Z0-9_. -]*\.json$/),reportSha256=text(body.reportSha256,64,hex64).toLowerCase();
  const checkedAt=text(body.checkedAt,30,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/),time=Date.parse(checkedAt);
  if(!Number.isFinite(time)||time>Date.now()+300000||new Date(time).toISOString().slice(0,19)!==checkedAt.slice(0,19))throw invalid();
  const sourceCommit=body.sourceCommit?text(body.sourceCommit,40,/^[a-f0-9]{40}$/i).toLowerCase():null;
  const reason=text(body.reason,500),summary={};
  keys(body.summary,['checks','failed','bytes','tables','productionWrites','externalRequests','appDeploymentId','websiteDeploymentId','demoDeploymentId','restoreScope']);
  for(const name of ['checks','failed','bytes','tables','productionWrites','externalRequests'])if(body.summary[name]!==undefined){const n=body.summary[name];if(!Number.isSafeInteger(n)||n<0)throw invalid();summary[name]=n;}
  for(const name of ['appDeploymentId','websiteDeploymentId','demoDeploymentId'])if(body.summary[name]!==undefined)summary[name]=text(body.summary[name],36,uuid).toLowerCase();
  if(body.summary.restoreScope!==undefined){if(!['isolated-full-database','selected-company'].includes(body.summary.restoreScope))throw invalid();summary.restoreScope=body.summary.restoreScope;}
  if(body.outcome==='pass'&&(!(summary.checks>0)||summary.failed!==0))throw invalid();
  if(body.kind==='release'&&body.outcome==='pass'&&(!sourceCommit||!summary.appDeploymentId||!summary.websiteDeploymentId||!summary.demoDeploymentId))throw invalid();
  if(body.kind==='restore'&&body.outcome==='pass'&&(!summary.restoreScope||summary.productionWrites!==0||summary.externalRequests!==0))throw invalid();
  return {id,kind:body.kind,outcome:body.outcome,checkedAt:new Date(time).toISOString(),reportName,reportSha256,sourceCommit,summary,reason};
}
function view(row){return {id:row.id,kind:row.kind,outcome:row.outcome,checkedAt:row.checked_at,recordedAt:row.recorded_at,actorEmail:row.actor_email,reportName:row.report_name,reportSha256:row.report_sha256,sourceCommit:row.source_commit,summary:JSON.parse(row.summary_json),reason:row.reason,assurance:row.actor_email==='system:scheduled-monitor'?'automated-bounded-observation':'operator-confirmed-external-report',deploymentLinks:row.kind==='release'?['app','website','demo'].filter(target=>uuid.test(JSON.parse(row.summary_json)[target+'DeploymentId']||'')).map(target=>({target,deploymentId:JSON.parse(row.summary_json)[target+'DeploymentId'],href:'https://dash.cloudflare.com/f58fe559d1b5def15e9c5f964629bfe5/pages/view/'+({app:'planning',website:'cws-planning',demo:'cws-planning-demo'}[target])})):[]};}
const companyLink=(id,section='overview')=>'/beheer/?tab=dossier&companyId='+encodeURIComponent(id)+'&section='+section;
async function attention(db){
  const items=[];
  const add=(rows,kind,severity,meaning,action,link)=>{for(const r of rows.results||[])items.push({id:kind+':'+r.id,kind,severity,companyId:r.company_id||null,companyName:r.company_name||r.company||null,at:r.at,meaning:typeof meaning==='function'?meaning(r):meaning,action,href:link(r)});};
  add(await db.prepare("SELECT id,company,created_at AS at FROM cws_enquiries WHERE status='new' ORDER BY created_at DESC LIMIT 100").all(),'enquiry','attention','Nieuwe aanvraag wacht op opvolging','Aanvraag behandelen',()=>'/beheer/?tab=aanvragen');
  add(await db.prepare("SELECT id,id AS company_id,name AS company_name,trial_ends_at AS at FROM cws_companies WHERE trial_enabled=1 AND status IN('active','pending') AND trial_ends_at IS NOT NULL AND datetime(trial_ends_at)<=datetime('now','+7 days') AND (billing_access_until IS NULL OR datetime(billing_access_until)<=datetime('now')) ORDER BY trial_ends_at LIMIT 100").all(),'trial','attention',r=>Date.parse(r.at)<Date.now()?'Proefperiode afgelopen; controleer opvolging en toegang':'Proefperiode loopt binnen zeven dagen af','Proefperiode bekijken',r=>companyLink(r.id,'modules'));
  add(await db.prepare("SELECT o.id,o.company_id,c.name AS company_name,o.updated_at AS at FROM cws_billing_orders o JOIN cws_companies c ON c.id=o.company_id WHERE o.mode='live' AND (o.status='failed' OR o.fulfillment_status='review_required') ORDER BY o.updated_at DESC LIMIT 100").all(),'payment','error','Betaling mislukt of betaalverwerking vereist controle','Betaalstatus bekijken',r=>'/beheer/?tab=betalingen&companyId='+encodeURIComponent(r.company_id));
  add(await db.prepare("SELECT s.id,s.company_id,c.name AS company_name,s.updated_at AS at FROM cws_billing_subscriptions s JOIN cws_companies c ON c.id=s.company_id WHERE s.mode='live' AND s.status IN('past_due','suspended') ORDER BY s.updated_at DESC LIMIT 100").all(),'subscription','error','Achterstallig of opgeschort abonnement','Abonnement controleren',r=>'/beheer/?tab=betalingen&companyId='+encodeURIComponent(r.company_id));
  const mailTables=[['invoice','cws_billing_invoice_mail','invoice_id',"q.mode='live' AND q.status IN('failed','not_configured')",'attempted_at'],['service','cws_service_mail','id',"q.status IN('failed','not_configured')",'attempted_at'],['invitation','cws_invitations','id',"q.delivery_status IN('failed','not_configured','uncertain') AND q.status='pending'",'created_at'],['board-invitation','cws_board_invitations','id',"q.delivery_status IN('failed','not_configured','uncertain') AND q.status='pending'",'created_at'],['gantt','cws_revision_dispatch','id',"q.mail_status IN('failed','not_configured') AND q.notify=1",'mail_attempted_at'],['planboard','cws_planboard_deliveries','id',"q.mail_status IN('failed','not_configured','uncertain') AND q.notify=1",'mail_attempted_at']];
  for(const [stream,table,id,where,time]of mailTables){const rows=await db.prepare(`SELECT q.${id} AS id,q.company_id,c.name AS company_name,COALESCE(q.${time},q.created_at) AS at FROM ${table} q JOIN cws_companies c ON c.id=q.company_id WHERE ${where} ORDER BY at DESC LIMIT 100`).all();add(rows,'mail-'+stream,'error','E-mail mislukt, niet ingesteld of acceptatie onzeker','Mailstatus controleren',r=>companyLink(r.company_id)+'#operator-mail-status');}
  add(await db.prepare("SELECT id,created_at AS at FROM cws_inbox_notifications WHERE status IN('failed','not_configured') ORDER BY created_at DESC LIMIT 100").all(),'mail-inbox','error','Website- of supportmelding kon niet worden verstuurd','Meldingen controleren',()=>'/beheer/?tab=platform#operator-mail-status');
  add(await db.prepare("SELECT t.id,t.company_id,c.name AS company_name,t.updated_at AS at FROM cws_support_tickets t JOIN cws_companies c ON c.id=t.company_id WHERE t.status<>'resolved' ORDER BY t.updated_at DESC LIMIT 100").all(),'support','attention','Open supportticket','Ticket behandelen',r=>'/beheer/?tab=support&companyId='+encodeURIComponent(r.company_id));
  const source=await storageSource(db);
  add(await db.prepare(`SELECT c.id,c.id AS company_id,c.name AS company_name,MAX(f.created_at) AS at FROM cws_companies c JOIN ${source} f ON f.company_id=c.id WHERE c.file_quota_bytes>0 GROUP BY c.id HAVING SUM(f.size_bytes)>=c.file_quota_bytes*0.9 ORDER BY c.id LIMIT 100`).all(),'storage','attention','Documentopslag heeft ten minste 90% van de bedrijfsruimte bereikt','Opslag bekijken',r=>companyLink(r.company_id,'usage'));
  return items.sort((a,b)=>(a.severity==='error'?0:1)-(b.severity==='error'?0:1)||String(b.at||'').localeCompare(String(a.at||'')));
}
export async function onRequestGet(context){try{
  const {db}=await requirePlatformContext(context),q=new URL(context.request.url).searchParams;
  for(const key of q.keys())if(key!=='before'||q.getAll(key).length!==1)throw invalid();
  const before=q.get('before');if(before&&(!/^[1-9]\d*$/.test(before)||!Number.isSafeInteger(Number(before))))throw invalid();
  const [queue,rows,schema,providerObservation]=await Promise.all([attention(db),db.prepare(`SELECT rowid AS position,* FROM cws_platform_evidence ${before?'WHERE rowid<?':''} ORDER BY rowid DESC LIMIT 51`).bind(...(before?[before]:[])).all(),verifyRequiredSchema(db),latestProviderObservation(db)]);
  const latest={};
  // Keep the quarterly full-database drill independent from an optional
  // company exercise. An old report without scope cannot prove either.
  for(const name of [...kinds,'companyRestore']){
    const scope={restore:'isolated-full-database',companyRestore:'selected-company'}[name];
    const missingFailure=" OR (outcome<>'pass' AND json_extract(summary_json,'$.restoreScope') IS NULL)";
    const filter=scope?`kind=? AND (json_extract(summary_json,'$.restoreScope')=?${name==='restore'?missingFailure:''})`:"kind=?";
    const args=scope?['restore',scope]:[name];
    const read=(passed)=>db.prepare(`SELECT * FROM cws_platform_evidence WHERE ${filter}${passed?" AND outcome='pass'":""} ORDER BY checked_at DESC,recorded_at DESC,id DESC LIMIT 1`).bind(...args).first();
    const [r,good]=await Promise.all([read(false),read(true)]);
    const intervalDays={backup:7,restore:90,monitor:1/24}[name]||null;
    const dueAt=r&&intervalDays?new Date(Date.parse(r.checked_at)+intervalDays*86400000).toISOString():null;
    const reviewStatus=!r?'not-recorded':r.outcome==='fail'?'failed':r.outcome==='unknown'?'unknown':dueAt&&Date.parse(dueAt)<Date.now()?'overdue':'recorded';
    latest[name]={latest:r?view(r):null,lastSuccessful:good?view(good):null,reviewIntervalDays:intervalDays,reviewDueAt:dueAt,reviewStatus};
    if(reviewStatus!=='recorded'&&(name!=='companyRestore'||r))queue.unshift({id:'evidence:'+(r?.id||name),kind:'evidence-'+name,state:reviewStatus,severity:reviewStatus==='failed'?'error':'attention',companyId:null,companyName:null,at:r?.checked_at||null,meaning:reviewStatus==='failed'?'Laatste vastgelegde controle is mislukt':reviewStatus==='unknown'?'Controle bevat nog onbekende onderdelen':reviewStatus==='overdue'?'Nieuw controlerapport volgens de onderhoudskalender nodig':'Nog geen echt controlerapport vastgelegd',action:'Controlerapport bekijken',href:'#operations-evidence'});
  }
  return json({ok:true,checkedAt:new Date().toISOString(),attention:queue,attentionLimitPerSource:100,health:{databaseSchema:{status:schema.ok?'pass':'fail',scope:'Schema van deze database op dit verzoek',errors:schema.errors}},provider:{observation:providerObservation,costs:providerObservation?.services.filter(s=>s.cost)||null,usage:providerObservation?.services.filter(s=>Object.keys(s.metrics).length)||null,status:providerObservation?'recorded':'unknown',costStatus:providerObservation?.services.some(s=>s.cost)?'recorded':'unknown',reason:providerObservation?'Alleen de vastgelegde resources, omvang en perioden zijn gemeten; ontbrekende kosten blijven onbekend.':'Geen actuele Cloudflare-meetgegevens gekoppeld. Bedrijfsopslag is geen providerlimiet of kostenmeting.'},evidence:{latest,items:(rows.results||[]).slice(0,50).map(view),before:rows.results?.length>50?String(rows.results[49].position):null}});
}catch(e){return errorResponse(e);}}
export async function onRequestPost(context){try{
  assertSameOrigin(context.request,context.env||{});const {db,identity}=await requirePlatformContext(context),r=report(await readJsonBody(context.request,6000));
  const fingerprint=await sha256Hex(JSON.stringify(r)),prior=await db.prepare('SELECT * FROM cws_platform_evidence WHERE id=?').bind(r.id).first();
  if(prior){if(prior.request_fingerprint!==fingerprint||prior.actor_email!==identity.email)throw httpError('Deze controle-ID bevat al een ander rapport.',409,'OPERATIONS_REPORT_CONFLICT');return json({ok:true,evidence:view(prior),resumed:true});}
  const insert=db.prepare('INSERT INTO cws_platform_evidence(id,kind,outcome,checked_at,actor_email,report_name,report_sha256,source_commit,summary_json,reason,request_fingerprint) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(r.id,r.kind,r.outcome,r.checkedAt,identity.email,r.reportName,r.reportSha256,r.sourceCommit,JSON.stringify(r.summary),r.reason,fingerprint);
  try{await db.batch([insert,prepareAudit(db,identity.email,'platform_evidence_recorded',{kind:r.kind,outcome:r.outcome,reportSha256:r.reportSha256,sourceCommit:r.sourceCommit},'platform_evidence',r.id)]);}catch(e){const raced=await db.prepare('SELECT * FROM cws_platform_evidence WHERE id=?').bind(r.id).first();if(raced?.request_fingerprint===fingerprint&&raced.actor_email===identity.email)return json({ok:true,evidence:view(raced),resumed:true});throw e;}
  return json({ok:true,evidence:view(await db.prepare('SELECT * FROM cws_platform_evidence WHERE id=?').bind(r.id).first())},201);
}catch(e){return errorResponse(e);}}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
