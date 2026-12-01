import { COMPANY_MODULES } from './_module_scope.js';
import { assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit } from './_shared.js';
import { cleanString,normalizeEmail,readJsonBody } from './_validation.js';
import { requirePlatformContext,companyView,provisionCompany,scopedDatabase,COMPANY_STATUSES } from './_tenancy.js';
import { listCompanyUsers } from './users.js';
export async function onRequestGet(context) {
  try {
    const {db,identity}=await requirePlatformContext(context);
    const rows=await db.prepare(`SELECT c.*,(SELECT COUNT(*) FROM cws_memberships m WHERE m.company_id=c.id AND m.active=1) AS active_users,
      (SELECT COUNT(*) FROM cws_invitations i WHERE i.company_id=c.id AND i.status='pending' AND i.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) AS pending_invites
      FROM cws_companies c ORDER BY c.created_at DESC,c.id LIMIT 1000`).all();
    const companies=(rows.results||[]).map(r=>({...companyView(r),activeUsers:Number(r.active_users),pendingInvites:Number(r.pending_invites)}));
    const companyId=new URL(context.request.url).searchParams.get('companyId');
    let detail={};
    if(companyId){const company=companies.find(c=>c.id===companyId);if(!company)throw httpError('Bedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');detail={company,users:await listCompanyUsers(scopedDatabase(db,companyId),companyId)};}
    return json({ok:true,companies,summary:{total:companies.length,active:companies.filter(c=>c.status==='active').length,pending:companies.filter(c=>c.status==='pending').length,paused:companies.filter(c=>c.status==='paused').length},user:{email:identity.email},...detail});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity}=await requirePlatformContext(context);
    const body=await readJsonBody(context.request,16000);
    const company=await provisionCompany(db,{name:body.name,ownerEmail:body.ownerEmail||identity.email,ownerName:body.ownerName,contactEmail:body.contactEmail,status:body.status||'pending'});
    await writeAudit(scopedDatabase(db,company.id),identity.email,'platform_company_created',{ownerEmail:body.ownerEmail||identity.email,status:company.status},'company',company.id);
    return json({ok:true,company:companyView(company)},201);
  }catch(e){return errorResponse(e);}
}
export async function onRequestPatch(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity}=await requirePlatformContext(context);
    const body=await readJsonBody(context.request,16000);
    const id=cleanString(body.companyId,{max:80,field:'Bedrijf',allowEmpty:false});
    const company=await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(id).first();
    if(!company)throw httpError('Bedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');
    const status=body.status===undefined?company.status:body.status;
    if(!COMPANY_STATUSES.includes(status))throw httpError('Ongeldige bedrijfsstatus.',400,'COMPANY_STATUS_INVALID');
    const name=body.name===undefined?company.name:cleanString(body.name,{max:140,field:'Bedrijfsnaam',allowEmpty:false});
    const contact=body.contactEmail===undefined?company.contact_email:normalizeEmail(body.contactEmail);
    const seats=body.seatLimit===undefined?company.seat_limit:body.seatLimit===null?null:Number(body.seatLimit);
    if(seats!==null&&(!Number.isInteger(seats)||seats<1||seats>100000))throw httpError('Ongeldige gebruikerslimiet.',400,'SEAT_LIMIT_INVALID');
    const active=await db.prepare('SELECT COUNT(*) AS n FROM cws_memberships WHERE company_id=? AND active=1').bind(id).first();
    if(seats!==null&&seats<Number(active.n))throw httpError('De limiet is lager dan het aantal actieve gebruikers.',409,'SEAT_LIMIT_BELOW_USAGE');
    const modules=body.moduleIds===undefined?company.module_ids_json:JSON.stringify(body.moduleIds);
    if(body.moduleIds!==undefined&&(!Array.isArray(body.moduleIds)||body.moduleIds.length>30||body.moduleIds.some(x=>typeof x!=='string'||(x!=='*'&&!COMPANY_MODULES.includes(x)))))throw httpError('Ongeldige modulekeuze.',400,'MODULES_INVALID');
    const plan=body.planKey===undefined?company.plan_key:cleanString(body.planKey,{max:80,field:'Pakket',allowEmpty:false});
    await db.prepare('UPDATE cws_companies SET name=?,status=?,contact_email=?,seat_limit=?,module_ids_json=?,plan_key=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(name,status,contact,seats,modules,plan,id).run();
    await writeAudit(scopedDatabase(db,id),identity.email,'platform_company_updated',{fields:Object.keys(body),oldStatus:company.status,newStatus:status},'company',id);
    return json({ok:true,company:companyView(await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(id).first())});
  }catch(e){return errorResponse(e);}
}
export const onRequestPut=onRequestPatch;
export function onRequestOptions(){return optionsResponse('GET,POST,PATCH,PUT,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,PATCH,PUT,OPTIONS'});}
