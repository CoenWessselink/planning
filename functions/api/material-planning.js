import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit} from './_shared.js';
import {hasModule,isModularPlan} from './_module_scope.js';
import {requireCompanyContext} from './_tenancy.js';
import {readActiveState,sha256Hex} from './_state_storage.js';
import {readJsonBody,cleanString} from './_validation.js';
import {prepareMaterialResourceMapping,finishMaterialResourceMapping} from './_material_authority.js';

const REMOTE_PATH='/api/planning-link/remote';
const configured=env=>typeof env?.CWS_PLANNING_LINK_SECRET==='string'&&env.CWS_PLANNING_LINK_SECRET.length>=32;
const required=(value,field,max=160)=>cleanString(value,{field,max,allowEmpty:false});
function origin(env){
  // The test app can only exchange signed messages with the paired test site.
  // Never fall back to the production service when this setting is absent.
  if(env.CWS_APP_URL==='https://r05-staging.planning-cop.pages.dev'){
    if(env.CWS_MATERIAL_ORIGIN!=='https://upgrade-910-integration-r01.cws-materiaal.pages.dev')
      throw httpError('De testverbinding met CWS Materiaal is onjuist ingesteld.',503,'MATERIAL_LINK_ORIGIN_INVALID');
    return env.CWS_MATERIAL_ORIGIN;
  }
  let url;try{url=new URL(env.CWS_MATERIAL_ORIGIN||'https://www.cws-material.nl');}catch{throw httpError('De Materiaal-verbinding is onjuist ingesteld.',503,'MATERIAL_LINK_ORIGIN_INVALID');}
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&String(env.CWS_LOCAL_AUTH_BYPASS)==='true';
  if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||(!local&&(url.protocol!=='https:'||!['www.cws-material.nl','cws-material.nl','cws-materiaal.pages.dev'].includes(url.hostname)||url.port)))throw httpError('De Materiaal-verbinding is onjuist ingesteld.',503,'MATERIAL_LINK_ORIGIN_INVALID');
  return url.origin;
}
// Reuse the same allowlisted destination for authenticated work-order links.
export {origin as materialOrigin};
function permit(ctx,{admin=false,write=false}={}){
  if(ctx.user.supportReadOnly||ctx.user.accessScope!=='company'||(admin&&ctx.user.role!=='admin')||(write&&!['admin','planner'].includes(ctx.user.role))||!['admin','planner','viewer'].includes(ctx.user.role))throw httpError('Uw rol geeft geen toegang tot deze materiaalhandeling.',403,'MATERIAL_LINK_ROLE_REQUIRED');
}
export async function materialRemote(context,ctx,link,action,input={}){
  if(!configured(context.env))throw httpError('De beveiligde Materiaal-koppeling is nog niet ingericht.',503,'MATERIAL_LINK_UNCONFIGURED');
  const value={protocol:'cws-planning-link-v1',action,linkId:link?.link_id||'',planningCompanyId:ctx.tenantId,planningCompanyName:ctx.company.name,actorEmail:ctx.identity.email,planningRole:ctx.user.role,...(action==='pair'?{code:input.code}:{input})};
  const raw=JSON.stringify(value),timestamp=String(Date.now()),nonce=crypto.randomUUID();
  const payload=`cws-planning-link-v1\nPOST\n${REMOTE_PATH}\n${timestamp}\n${nonce}\n${await sha256Hex(raw)}`;
  const encoder=new TextEncoder(),key=await crypto.subtle.importKey('raw',encoder.encode(context.env.CWS_PLANNING_LINK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(payload)))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const request=new Request(origin(context.env)+REMOTE_PATH,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','X-CWS-Link-Timestamp':timestamp,'X-CWS-Link-Nonce':nonce,'X-CWS-Link-Signature':signature},body:raw,signal:AbortSignal.timeout(15000)});
  let response;try{response=await(context.env.CWS_MATERIAL_SERVICE?context.env.CWS_MATERIAL_SERVICE.fetch(request):fetch(request));}catch{throw httpError('CWS Materiaal is niet bereikbaar. Er is geen lokale reservering aangemaakt. Vernieuw om de actuele uitkomst te bekijken.',503,'MATERIAL_LINK_UNREACHABLE');}
  if(response.status>=300&&response.status<400)throw httpError('CWS Materiaal gaf een omleiding. De beveiligde aanvraag is niet doorgestuurd; controleer de ingestelde verbinding.',502,'MATERIAL_LINK_REDIRECT');
  let result;try{result=await response.json();}catch{throw httpError('CWS Materiaal gaf geen geldig antwoord. Vernieuw voordat u opnieuw probeert.',502,'MATERIAL_LINK_RESPONSE_INVALID');}
  if(!response.ok||!result.ok)throw httpError(result.error||'CWS Materiaal kon de handeling niet verwerken.',response.status>=400?response.status:502,result.code||'MATERIAL_LINK_REQUEST_FAILED',result.details);
  return result;
}
async function localContext(context,options={}){
  const ctx=await requireCompanyContext(context,{requireExpectedCompany:context.request.method!=='GET'});permit(ctx,options);
  try{await ctx.db.prepare('SELECT company_id FROM cws_material_links LIMIT 0').all();}catch(error){if(/no such table/i.test(String(error.message)))throw httpError('De migratie voor de Materiaal-koppeling ontbreekt.',503,'MATERIAL_LINK_MIGRATION_REQUIRED');throw error;}
  const link=await ctx.db.prepare("SELECT * FROM cws_material_links WHERE company_id=? AND status='active'").bind(ctx.tenantId).first();
  return {...ctx,link};
}
async function planningCatalogue(ctx){
  const current=await readActiveState(ctx.db,{recover:false}),state=current.state||{};
  const projects=Object.entries(state.projects?.byId||{}).filter(([,v])=>!v.deleted&&!v.deletedAt&&!v.isDeleted).map(([id,v])=>({id,name:String(v.name||v.nr||id).slice(0,240),code:String(v.nr||'').slice(0,100)}));
  const resources=isModularPlan(ctx.user.planKey)&&!hasModule(ctx.user,'planbord')&&!hasModule(ctx.user,'capaciteit')?[]:globalThis.CWS_DayPlanningModel.resources(state).filter(v=>!v.deleted&&!v.deletedAt&&!v.isDeleted&&v.active!==false&&v.type!=='employee').map(v=>({id:v.id,name:String(v.name||v.displayName||v.id).slice(0,240),type:String(v.type||'resource').slice(0,50)}));
  // Only expose task references and labels to planners with Gantt access.
  const tasks=[];
  if(ctx.user.role!=='viewer' && hasModule(ctx.user,'gantt')){
    for(const project of projects){
      const rows=state.ganttV2?.byProject?.[project.id]?.rows;
      if(!Array.isArray(rows))continue;
      for(const row of rows){
        if(!row?.id||row.deleted||row.deletedAt||row.isDeleted||row.milestone||
          ['phase','summary','milestone'].includes(row.type)||String(row.id).length>160)continue;
        tasks.push({id:String(row.id),projectId:project.id,name:String(row.name||row.title||row.id).slice(0,240)});
      }
    }
  }
  return {projects,resources,tasks};
}
function safeLocal(link){return link?{id:link.link_id,materialCompanyName:link.material_company_name,status:link.status}:null;}
export async function onRequestGet(context){
  try{
    const ctx=await localContext(context),url=new URL(context.request.url),mode=url.searchParams.get('mode')||'overview';
    if(!['status','overview','catalogue'].includes(mode))throw httpError('Onbekende weergave.',400,'ACTION_INVALID');
    const common={ok:true,configured:configured(context.env),company:{id:ctx.tenantId,name:ctx.company.name},user:{email:ctx.identity.email,role:ctx.user.role},link:safeLocal(ctx.link),materialUrl:origin(context.env)+'/app/#planning',planning:await planningCatalogue(ctx)};
    if(!ctx.link||!configured(context.env))return json(common);
    if(mode==='catalogue')permit(ctx,{admin:true});
    let remote;
    try{remote=await materialRemote(context,ctx,ctx.link,mode);}
    catch(error){
      if(error.code==='PLANNING_LINK_NOT_CONNECTED'){
        await ctx.db.prepare("UPDATE cws_material_links SET status='revoked',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE company_id=? AND link_id=?").bind(ctx.tenantId,ctx.link.link_id).run();
        return json({...common,link:null,disconnected:true});
      }
      throw error;
    }
    return json({...common,...remote,materialUrl:origin(context.env)+'/app/?company='+encodeURIComponent(remote.materialCompanyId||'')+'#planning'});
  }catch(error){return errorResponse(error);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});const input=await readJsonBody(context.request,32000);
    if(!input||typeof input!=='object'||Array.isArray(input))throw httpError('Ongeldige aanvraag.',400,'BODY_INVALID');
    const action=input.action,management=['pair','map-project','map-resource','revoke'].includes(action),ctx=await localContext(context,{admin:management,write:true});
    if(action==='pair'){
      const code=required(input.code,'Koppelcode',48);if(!/^[a-f0-9]{48}$/.test(code))throw httpError('De koppelcode is ongeldig.',400,'MATERIAL_LINK_CODE_INVALID');
      const result=await materialRemote(context,ctx,null,'pair',{code});
      await ctx.db.batch([
        ctx.db.prepare("INSERT INTO cws_material_links(company_id,link_id,material_company_name,created_by) VALUES(?,?,?,?) ON CONFLICT(company_id) DO UPDATE SET link_id=excluded.link_id,material_company_name=excluded.material_company_name,status='active',version=version+1,created_by=excluded.created_by,updated_at=CURRENT_TIMESTAMP").bind(ctx.tenantId,result.link.id,result.materialCompanyName,ctx.identity.email),
        ...(ctx.link?.link_id===result.link.id?[]:[ctx.db.prepare('DELETE FROM cws_material_resource_links WHERE company_id=?').bind(ctx.tenantId)])
      ]);
      await writeAudit(ctx.db,ctx.identity.email,'material_link_connected',{linkId:result.link.id},'integration',result.link.id);
      return json({ok:true,...result});
    }
    if(!ctx.link)throw httpError('Koppel eerst de twee bedrijfsomgevingen.',409,'MATERIAL_LINK_NOT_CONNECTED');
    if(!['map-project','map-resource','revoke','save','cancel','confirm'].includes(action))throw httpError('Deze handeling verloopt via CWS Materiaal.',400,'ACTION_INVALID');
    const payload={...input};delete payload.action;
    const catalogue=await planningCatalogue(ctx);
    if(action==='map-project'){
      const project=catalogue.projects.find(p=>p.id===input.planningProjectId);if(!project)throw httpError('Het project bestaat niet in deze Planning-omgeving.',404,'PROJECT_NOT_FOUND');payload.planningProjectName=project.name;
    }
    if(action==='map-resource'){
      const resource=catalogue.resources.find(r=>r.id===input.planningResourceId);if(!resource)throw httpError('Het middel bestaat niet in deze Planning-omgeving.',404,'RESOURCE_NOT_FOUND');payload.planningResourceName=resource.name;
    }
    if(action==='save'){
      if(!catalogue.projects.some(p=>p.id===input.planningProjectId))throw httpError('Het project bestaat niet in deze Planning-omgeving.',404,'PROJECT_NOT_FOUND');
      if(input.sourceTaskId!==undefined && input.sourceTaskId!=='' &&
          !catalogue.tasks.some(task=>task.id===input.sourceTaskId && task.projectId===input.planningProjectId))
        throw httpError('De bronactiviteit is niet beschikbaar voor dit project. Vernieuw de planning.',409,'SOURCE_TASK_INVALID');
      if(input.resourceType!=='requirement'&&!catalogue.resources.some(r=>r.id===input.planningResourceId))throw httpError('Het middel bestaat niet in deze Planning-omgeving.',404,'RESOURCE_NOT_FOUND');
    }
    let result,operation;
    if(action==='map-resource')operation=await prepareMaterialResourceMapping(ctx,payload);
    try{
      result=await materialRemote(context,ctx,ctx.link,action,payload);
      if(operation)await finishMaterialResourceMapping(ctx,operation,{success:true});
    }catch(error){if(operation)await finishMaterialResourceMapping(ctx,operation,{uncertain:!error.status||error.status>=500});throw error;}
    if(action==='revoke')await ctx.db.prepare("UPDATE cws_material_links SET status='revoked',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE company_id=? AND link_id=?").bind(ctx.tenantId,ctx.link.link_id).run();
    await writeAudit(ctx.db,ctx.identity.email,'material_link_'+action,{linkId:ctx.link.link_id,reservationId:result.id||null},'integration',ctx.link.link_id);
    return json({ok:true,...result});
  }catch(error){if(/CHECK constraint failed: allowed=1/.test(String(error?.message||error)))return errorResponse(httpError('De planning of koppeling is intussen gewijzigd. Vernieuw eerst.',409,'MATERIAL_LINK_AUTHORITY_CHANGED'));return errorResponse(error);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
