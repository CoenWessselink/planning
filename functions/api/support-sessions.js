import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit} from './_shared.js';
import {readJsonBody,cleanString} from './_validation.js';
import {identityContext,requireCompanyContext,scopedDatabase,supportCookie,supportSessionView} from './_tenancy.js';

const nowIso=()=>new Date().toISOString();
export async function onRequestGet(context){
  try{
    const base=await identityContext(context);
    if(base.supportSessionId){
      const current=await base.db.prepare(`SELECT s.*,co.name AS company_name,c.revoked_at,c.expires_at AS consent_expires_at,m.role AS grantor_role,m.active AS grantor_active
        FROM cws_support_sessions s JOIN cws_companies co ON co.id=s.company_id JOIN cws_support_consents c ON c.id=s.consent_id
        LEFT JOIN cws_memberships m ON m.company_id=c.company_id AND lower(m.email)=lower(c.granted_by)
        WHERE s.id=? AND lower(s.actor_email)=lower(?)`).bind(base.supportSessionId,base.identity.email).first();
      const expired=!base.isPlatformAdmin||!current||Boolean(current.ended_at)||current.expires_at<=nowIso()||Boolean(current.revoked_at)||current.consent_expires_at<=nowIso()||current.grantor_role!=='admin'||!Number(current.grantor_active);
      return json({ok:true,session:supportSessionView(current),expired});
    }
    const companyId=new URL(context.request.url).searchParams.get('companyId');
    const selected=base.isPlatformAdmin&&companyId?companyId:(await requireCompanyContext(context,{admin:true,allowInactive:true})).tenantId;
    const consents=await base.db.prepare('SELECT * FROM cws_support_consents WHERE company_id=? ORDER BY created_at DESC LIMIT 100').bind(selected).all();
    const sessions=await base.db.prepare(`SELECT s.*,co.name AS company_name,c.revoked_at,c.expires_at AS consent_expires_at,m.role AS grantor_role,m.active AS grantor_active
      FROM cws_support_sessions s JOIN cws_companies co ON co.id=s.company_id
      JOIN cws_support_consents c ON c.id=s.consent_id AND c.company_id=s.company_id
      LEFT JOIN cws_memberships m ON m.company_id=c.company_id AND lower(m.email)=lower(c.granted_by)
      WHERE s.company_id=? ORDER BY s.created_at DESC,s.id DESC LIMIT 100`).bind(selected).all();
    return json({ok:true,companyId:selected,consents:consents.results||[],sessions:(sessions.results||[]).map(supportSessionView)});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});
    const base=await identityContext(context),body=await readJsonBody(context.request,12000);
    if(body.action==='end'){
      const row=base.supportSessionId?await base.db.prepare('SELECT * FROM cws_support_sessions WHERE id=? AND lower(actor_email)=lower(?)').bind(base.supportSessionId,base.identity.email).first():null;
      if(row&&!row.ended_at){
        await base.db.prepare('UPDATE cws_support_sessions SET ended_at=? WHERE id=? AND lower(actor_email)=lower(?)').bind(nowIso(),row.id,base.identity.email).run();
        await writeAudit(scopedDatabase(base.db,row.company_id),base.identity.email,'support_session_ended',{sessionId:row.id},'support_session',row.id);
      }
      return json({ok:true},200,{'Set-Cookie':supportCookie('',context.request)});
    }
    if(base.supportSessionId)throw httpError('Beëindig eerst de actieve supportsessie.',403,'SUPPORT_READ_ONLY');
    if(body.action==='grant'||body.action==='revoke'){
      const {db,tenantId,identity,company}=await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});
      if(body.action==='revoke'){
        const row=await db.prepare('SELECT id FROM cws_support_consents WHERE id=? AND company_id=?').bind(String(body.id||''),tenantId).first();
        if(!row)throw httpError('Toestemming niet gevonden.',404,'SUPPORT_CONSENT_NOT_FOUND');
        await db.prepare('UPDATE cws_support_consents SET revoked_at=? WHERE id=? AND company_id=?').bind(nowIso(),row.id,tenantId).run();
        await writeAudit(db,identity.email,'support_consent_revoked',{consentId:row.id},'support_consent',row.id);
        return json({ok:true});
      }
      if(body.confirmed!==true||body.confirmation!==`TOESTEMMING ${company.name}`)throw httpError('Bevestig de tijdelijke alleen-lezen-toegang met de bedrijfsnaam.',400,'SUPPORT_CONSENT_CONFIRM_REQUIRED');
      const reason=cleanString(body.reason,{max:2000,field:'Reden',allowEmpty:false});
      const minutes=Number(body.minutes);
      if(!Number.isInteger(minutes)||minutes<15||minutes>1440)throw httpError('Kies een toestemming van 15 minuten tot maximaal 24 uur.',400,'SUPPORT_DURATION_INVALID');
      const id=crypto.randomUUID(),expiresAt=new Date(Date.now()+minutes*60000).toISOString();
      await db.prepare('INSERT INTO cws_support_consents(id,company_id,granted_by,reason,expires_at) VALUES(?,?,?,?,?)').bind(id,tenantId,identity.email,reason,expiresAt).run();
      await writeAudit(db,identity.email,'support_consent_granted',{consentId:id,reason,expiresAt,readOnly:true},'support_consent',id);
      return json({ok:true,consent:{id,companyId:tenantId,reason,expiresAt}},201);
    }
    if(body.action!=='start')throw httpError('Onbekende supporthandeling.',400,'ACTION_INVALID');
    if(!base.isPlatformAdmin)throw httpError('Alleen de platformbeheerder kan een supportsessie starten.',403,'PLATFORM_ADMIN_REQUIRED');
    const companyId=cleanString(body.companyId,{max:80,field:'Bedrijf',allowEmpty:false});
    const reason=cleanString(body.reason,{max:2000,field:'Reden',allowEmpty:false});
    if(body.confirm!=='READ_ONLY')throw httpError('Bevestig de alleen-lezen-supportsessie.',400,'SUPPORT_CONFIRM_REQUIRED');
    const consent=await base.db.prepare(`SELECT c.* FROM cws_support_consents c JOIN cws_memberships m ON m.company_id=c.company_id AND lower(m.email)=lower(c.granted_by)
      WHERE c.id=? AND c.company_id=? AND c.revoked_at IS NULL AND c.expires_at>? AND m.role='admin' AND m.active=1`).bind(String(body.consentId||''),companyId,nowIso()).first();
    if(!consent)throw httpError('Een geldige toestemming van de bedrijfsbeheerder ontbreekt.',403,'SUPPORT_CONSENT_REQUIRED');
    const id=crypto.randomUUID(),expiresAt=new Date(Math.min(Date.now()+30*60000,Date.parse(consent.expires_at))).toISOString();
    await base.db.prepare('INSERT INTO cws_support_sessions(id,company_id,consent_id,actor_email,reason,expires_at) VALUES(?,?,?,?,?,?)').bind(id,companyId,consent.id,base.identity.email,reason,expiresAt).run();
    await writeAudit(scopedDatabase(base.db,companyId),base.identity.email,'support_session_started',{sessionId:id,consentId:consent.id,reason,expiresAt,readOnly:true},'support_session',id);
    return json({ok:true,session:{id,companyId,reason,expiresAt,readOnly:true}},201,{'Set-Cookie':supportCookie(id,context.request)});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,OPTIONS'});}
