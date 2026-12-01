import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {normalizeEmail,readJsonBody} from './_validation.js';
import {requirePlatformContext,scopedDatabase,memberView,COMPANY_ROLES} from './_tenancy.js';
import {updateCompanyMember} from './users.js';
import {readActiveState} from './_state_storage.js';
import {departmentIndex} from './_department_scope.js';

export async function onRequestGet(context){
  try{
    const {db}=await requirePlatformContext(context),url=new URL(context.request.url),q=String(url.searchParams.get('q')||'').trim().toLowerCase().slice(0,200),email=url.searchParams.get('email'),companyId=url.searchParams.get('companyId'),role=url.searchParams.get('role'),active=url.searchParams.get('active');
    const where=[],args=[];
    if(q){where.push('(instr(lower(m.email),?)>0 OR instr(lower(m.display_name),?)>0 OR instr(lower(c.name),?)>0)');args.push(q,q,q);}
    if(email){where.push('lower(m.email)=lower(?)');args.push(normalizeEmail(email));}
    if(companyId){where.push('m.company_id=?');args.push(companyId);}
    if(role){if(!COMPANY_ROLES.includes(role))throw httpError('Ongeldige rol.',400,'ROLE_INVALID');where.push('m.role=?');args.push(role);}
    if(active!==null){if(!['0','1'].includes(active))throw httpError('Ongeldige accountstatus.',400,'ACTIVE_INVALID');where.push('m.active=?');args.push(Number(active));}
    const rows=await db.prepare(`SELECT m.*,c.name AS company_name,c.status AS company_status FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY lower(m.email),c.name LIMIT 1001`).bind(...args).all();
    let departments=[];
    if(companyId){const state=await readActiveState(scopedDatabase(db,companyId),{recover:false});const index=departmentIndex(state.state||{});departments=[...index.ids].map(id=>({id,name:id}));}
    return json({ok:true,users:(rows.results||[]).slice(0,1000).map(r=>({...memberView(r),companyId:r.company_id,companyName:r.company_name,companyStatus:r.company_status})),hasMore:(rows.results||[]).length>1000,departments});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPut(context){
  try{
    assertSameOrigin(context.request,context.env||{});const {db,identity}=await requirePlatformContext(context),body=await readJsonBody(context.request,16000);
    const companyId=String(body.companyId||''),email=normalizeEmail(body.email);
    if(!await db.prepare('SELECT email FROM cws_memberships WHERE company_id=? AND lower(email)=lower(?)').bind(companyId,email).first())throw httpError('Lidmaatschap niet gevonden. Voeg nieuwe gebruikers via een uitnodiging toe.',404,'MEMBERSHIP_NOT_FOUND');
    const user=await updateCompanyMember(scopedDatabase(db,companyId),companyId,identity.email,body);
    return json({ok:true,user:{...user,active:Boolean(user.active)}});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,PUT,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,PUT,OPTIONS'});}
