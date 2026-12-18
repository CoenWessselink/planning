import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit} from './_shared.js';
import {readJsonBody,cleanString,normalizeEmail} from './_validation.js';
import {identityContext,requireCompanyContext,scopedDatabase,supportCookie,supportSessionView,supportTarget,readSupportSession} from './_tenancy.js';
import {readActiveState} from './_state_storage.js';
import {availableProject} from './_project_members.js';

const nowIso=()=>new Date().toISOString();
const companyAdmin=user=>user?.role==='admin'&&user?.accessScope!=='projects';
const consentView=row=>({...row,target_email:row.target_email||row.granted_by,project_id:row.project_id||''});
async function customer(context){return requireCompanyContext(context,{allowInactive:true,requireExpectedCompany:context.request.method!=='GET'});}
export async function onRequestGet(context){
  try{
    const base=await identityContext(context);
    if(base.supportSessionId){
      const current=await base.db.prepare(`SELECT s.*,co.name AS company_name FROM cws_support_sessions s JOIN cws_companies co ON co.id=s.company_id WHERE s.id=? AND lower(s.actor_email)=lower(?)`).bind(base.supportSessionId,base.identity.email).first();
      return json({ok:true,session:supportSessionView(current),expired:!base.isPlatformAdmin||!await readSupportSession(base.db,base.supportSessionId,base.identity.email)});
    }
    const query=new URL(context.request.url).searchParams,companyId=query.get('companyId');
    const scope=base.isPlatformAdmin&&companyId?{tenantId:companyId,user:{role:'admin',accessScope:'company'},identity:base.identity}:await customer(context);
    const admin=companyAdmin(scope.user),selected=scope.tenantId,email=base.identity.email;
    const consents=await base.db.prepare(`SELECT * FROM cws_support_consents WHERE company_id=? AND (?=1 OR lower(target_email)=lower(?)) ORDER BY created_at DESC LIMIT 100`).bind(selected,admin?1:0,email).all();
    const sessions=await base.db.prepare(`SELECT * FROM cws_support_sessions WHERE company_id=? AND (?=1 OR lower(target_email)=lower(?)) ORDER BY created_at DESC LIMIT 100`).bind(selected,admin?1:0,email).all();
    const result={ok:true,companyId:selected,consents:(consents.results||[]).map(consentView),sessions:await Promise.all((sessions.results||[]).map(async row=>({...supportSessionView(row),active:Boolean(await readSupportSession(base.db,row.id,row.actor_email))})))};
    if(query.get('options')==='1'){
      const members=await base.db.prepare(`SELECT email,display_name FROM cws_memberships WHERE company_id=? AND active=1 AND (?=1 OR lower(email)=lower(?)) ORDER BY display_name,email LIMIT 500`).bind(selected,admin?1:0,email).all();
      const current=await readActiveState(scopedDatabase(base.db,selected),{recover:false}),byId=current.state?.projects?.byId||{};
      result.targets=[];
      for(const member of members.results||[]){
        const target=await supportTarget(base.db,selected,member.email);
        const ids=target.accessScope==='projects'?target.projectGrants.map(g=>g.projectId):Object.keys(byId);
        result.targets.push({email:member.email,displayName:member.display_name||member.email,projects:[...new Set(ids)].filter(id=>availableProject(byId,id)).map(id=>({id,name:String(byId[id].name||byId[id].nr||id)}))});
      }
    }
    return json(result);
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const base=await identityContext(context),body=await readJsonBody(context.request,12000);
    if(body.action==='end'){
      const row=base.supportSessionId?await base.db.prepare('SELECT * FROM cws_support_sessions WHERE id=? AND lower(actor_email)=lower(?)').bind(base.supportSessionId,base.identity.email).first():null;
      if(row&&!row.ended_at){
        await base.db.prepare('UPDATE cws_support_sessions SET ended_at=? WHERE id=? AND lower(actor_email)=lower(?) AND ended_at IS NULL').bind(nowIso(),row.id,base.identity.email).run();
        await writeAudit(scopedDatabase(base.db,row.company_id),base.identity.email,'support_session_ended',{sessionId:row.id},'support_session',row.id);
      }
      return json({ok:true},200,{'Set-Cookie':supportCookie('',context.request)});
    }
    if(base.supportSessionId)throw httpError('Beëindig eerst de actieve supportsessie.',403,'SUPPORT_READ_ONLY');
    if(['grant','revoke','stop'].includes(body.action)){
      const {db,tenantId,identity,company,user}=await customer(context),admin=companyAdmin(user);
      if(body.action==='stop'){
        const row=await db.prepare(`SELECT * FROM cws_support_sessions WHERE id=? AND company_id=? AND (?=1 OR lower(target_email)=lower(?))`).bind(String(body.id||''),tenantId,admin?1:0,identity.email).first();
        if(!row)throw httpError('Supportsessie niet gevonden.',404,'SUPPORT_SESSION_NOT_FOUND');
        if(!row.ended_at){
          await db.prepare('UPDATE cws_support_sessions SET ended_at=? WHERE id=? AND company_id=? AND ended_at IS NULL').bind(nowIso(),row.id,tenantId).run();
          await writeAudit(db,identity.email,'support_session_stopped',{sessionId:row.id,actorEmail:row.actor_email,targetEmail:row.target_email,projectId:row.project_id},'support_session',row.id);
        }
        return json({ok:true});
      }
      if(body.action==='revoke'){
        const row=await db.prepare(`SELECT id FROM cws_support_consents WHERE id=? AND company_id=? AND (?=1 OR lower(target_email)=lower(?))`).bind(String(body.id||''),tenantId,admin?1:0,identity.email).first();
        if(!row)throw httpError('Toestemming niet gevonden.',404,'SUPPORT_CONSENT_NOT_FOUND');
        await db.prepare('UPDATE cws_support_consents SET revoked_at=? WHERE id=? AND company_id=?').bind(nowIso(),row.id,tenantId).run();
        await writeAudit(db,identity.email,'support_consent_revoked',{consentId:row.id},'support_consent',row.id);
        return json({ok:true});
      }
      if(body.confirmed!==true||body.confirmation!==`TOESTEMMING ${company.name}`)throw httpError('Bevestig de tijdelijke alleen-lezen-toegang met de bedrijfsnaam.',400,'SUPPORT_CONSENT_CONFIRM_REQUIRED');
      const targetEmail=normalizeEmail(body.targetEmail||identity.email),projectId=cleanString(body.projectId||'',{max:160,field:'Planning'});
      if(targetEmail!==identity.email&&!admin)throw httpError('Je kunt alleen voor je eigen toegang toestemming geven.',403,'SUPPORT_TARGET_FORBIDDEN');
      await supportTarget(base.db,tenantId,targetEmail,projectId);
      const reason=cleanString(body.reason,{max:2000,field:'Reden',allowEmpty:false}),minutes=Number(body.minutes);
      if(!Number.isInteger(minutes)||minutes<15||minutes>1440)throw httpError('Kies een toestemming van 15 minuten tot maximaal 24 uur.',400,'SUPPORT_DURATION_INVALID');
      const id=crypto.randomUUID(),expiresAt=new Date(Date.now()+minutes*60000).toISOString();
      await db.prepare('INSERT INTO cws_support_consents(id,company_id,granted_by,target_email,project_id,reason,expires_at) VALUES(?,?,?,?,?,?,?)').bind(id,tenantId,identity.email,targetEmail,projectId,reason,expiresAt).run();
      await writeAudit(db,identity.email,'support_consent_granted',{consentId:id,targetEmail,projectId,reason,expiresAt,readOnly:true,viewKind:'same-cws-data'},'support_consent',id);
      return json({ok:true,consent:{id,companyId:tenantId,targetEmail,projectId,reason,expiresAt}},201);
    }
    if(body.action!=='start')throw httpError('Onbekende supporthandeling.',400,'ACTION_INVALID');
    if(!base.isPlatformAdmin)throw httpError('Alleen de platformbeheerder kan een supportsessie starten.',403,'PLATFORM_ADMIN_REQUIRED');
    const companyId=cleanString(body.companyId,{max:80,field:'Bedrijf',allowEmpty:false}),reason=cleanString(body.reason,{max:2000,field:'Reden',allowEmpty:false});
    if(body.confirm!=='READ_ONLY')throw httpError('Bevestig de alleen-lezen-supportsessie.',400,'SUPPORT_CONFIRM_REQUIRED');
    const consent=await base.db.prepare(`SELECT c.* FROM cws_support_consents c JOIN cws_memberships m ON m.company_id=c.company_id AND lower(m.email)=lower(c.granted_by)
      WHERE c.id=? AND c.company_id=? AND c.revoked_at IS NULL AND c.expires_at>? AND m.active=1 AND ((m.role='admin' AND m.access_scope='company') OR lower(c.granted_by)=lower(c.target_email))`).bind(String(body.consentId||''),companyId,nowIso()).first();
    if(!consent)throw httpError('Een geldige toestemming van de gebruiker of bedrijfsbeheerder ontbreekt.',403,'SUPPORT_CONSENT_REQUIRED');
    await supportTarget(base.db,companyId,consent.target_email,consent.project_id);
    if((body.targetEmail&&normalizeEmail(body.targetEmail)!==consent.target_email)||(body.projectId&&body.projectId!==consent.project_id))throw httpError('Deze context valt buiten de gegeven toestemming.',403,'SUPPORT_SCOPE_MISMATCH');
    const id=crypto.randomUUID(),expiresAt=new Date(Math.min(Date.now()+30*60000,Date.parse(consent.expires_at))).toISOString();
    await base.db.prepare('INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,target_email,project_id,reason,expires_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,companyId,consent.id,base.identity.email,consent.target_email,consent.project_id,reason,expiresAt).run();
    await writeAudit(scopedDatabase(base.db,companyId),base.identity.email,'support_session_started',{sessionId:id,consentId:consent.id,targetEmail:consent.target_email,projectId:consent.project_id,reason,expiresAt,readOnly:true,viewKind:'same-cws-data'},'support_session',id);
    const row=await base.db.prepare('SELECT * FROM cws_support_sessions WHERE id=?').bind(id).first();
    return json({ok:true,session:supportSessionView(row)},201,{'Set-Cookie':supportCookie(id,context.request)});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
