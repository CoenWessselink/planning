import { assertSameOrigin,errorResponse,httpError,json,writeAudit } from './_shared.js';
import { cleanString,readJsonBody } from './_validation.js';
import { requireCompanyContext,requirePlatformContext } from './_tenancy.js';

const types=new Set(['export','switch','delete']);
const statuses=new Set(['requested','processing','waiting_customer','completed','withdrawn']);
const addDays=(value,days)=>new Date(Date.parse(value)+days*86400000).toISOString();
const view=row=>({id:row.id,companyId:row.company_id,companyName:row.company_name||null,type:row.request_type,description:row.description,status:row.status,createdBy:row.created_by,createdAt:row.created_at,targetAt:row.target_at,completedAt:row.completed_at,retrievalUntil:row.retrieval_until,outcome:row.outcome,billingReviewed:Boolean(row.billing_reviewed),providerFollowup:row.provider_followup||'',activeBilling:Number(row.active_billing||0)>0,updatedAt:row.updated_at});
export async function onRequestGet(context) {
  try {
    const url=new URL(context.request.url),platform=url.searchParams.get('scope')==='platform';
    const scope=platform?await requirePlatformContext(context):await requireCompanyContext(context,{admin:true,allowInactive:true});
    const offset=Number(url.searchParams.get('offset')||0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)throw httpError('Ongeldige pagina.',400,'DATA_REQUEST_PAGE_INVALID');
    const rows=await scope.db.prepare(`SELECT r.*,c.name AS company_name,(SELECT COUNT(*) FROM cws_billing_subscriptions s WHERE s.company_id=r.company_id AND s.mode='live' AND s.canceled_at IS NULL AND s.status IN('pending','creating','active','past_due','suspended')) AS active_billing FROM cws_data_requests r JOIN cws_companies c ON c.id=r.company_id ${platform?'':'WHERE r.company_id=?'} ORDER BY r.created_at DESC,r.id DESC LIMIT 101 OFFSET ?`).bind(...(platform?[]:[scope.tenantId]),offset).all();
    const items=rows.results||[];
    return json({ok:true,companyId:platform?null:scope.tenantId,requests:items.slice(0,100).map(view),hasMore:items.length>100,offset,platform});
  }catch(error){return errorResponse(error);}
}
export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const body=await readJsonBody(context.request,12000);
    const scope=await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});
    if(body.action==='withdraw') {
      const id=cleanString(body.id,{max:100,allowEmpty:false,field:'Verzoek'}),now=new Date().toISOString();
      const result=await scope.db.prepare("UPDATE cws_data_requests SET status='withdrawn',updated_at=?,updated_by=? WHERE id=? AND company_id=? AND status IN('requested','processing','waiting_customer') RETURNING *").bind(now,scope.identity.email,id,scope.tenantId).first();
      if(!result)throw httpError('Dit verzoek is niet beschikbaar of is al afgerond.',409,'DATA_REQUEST_NOT_OPEN');
      await writeAudit(scope.db,scope.identity.email,'data_request_withdrawn',{id},'data_request',id);
      return json({ok:true,request:view(result)});
    }
    if(body.action!=='create'||!types.has(body.type)||body.understood!==true)throw httpError('Kies het soort verzoek en bevestig dat alleen een verzoek wordt geregistreerd.',400,'DATA_REQUEST_CONFIRM_REQUIRED');
    const key=cleanString(body.requestId,{max:100,min:16,pattern:/^[a-zA-Z0-9_-]+$/,allowEmpty:false,field:'Verzoekkenmerk'});
    const description=cleanString(body.description||'',{max:6000,field:'Toelichting'});
    const existing=await scope.db.prepare('SELECT * FROM cws_data_requests WHERE company_id=? AND request_key=?').bind(scope.tenantId,key).first();
    if(existing) {
      if(existing.request_type!==body.type||existing.description!==description||existing.created_by!==scope.identity.email)throw httpError('Dit verzoekkenmerk is al gebruikt voor andere gegevens.',409,'DATA_REQUEST_CONFLICT');
      return json({ok:true,request:view(existing)});
    }
    const now=new Date().toISOString(),id=crypto.randomUUID();
    // The target is operationally earlier for deletion requests than the
    // normal one-calendar-month GDPR response deadline. No automatic purge.
    const target=addDays(now,body.type==='delete'?28:30);
    await scope.db.prepare('INSERT INTO cws_data_requests(id,company_id,request_key,request_type,description,created_by,created_at,target_at,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(id,scope.tenantId,key,body.type,description,scope.identity.email,now,target,now,scope.identity.email).run();
    await writeAudit(scope.db,scope.identity.email,'data_request_created',{id,type:body.type,targetAt:target},'data_request',id);
    return json({ok:true,request:view(await scope.db.prepare('SELECT * FROM cws_data_requests WHERE id=? AND company_id=?').bind(id,scope.tenantId).first())},201);
  }catch(error){return errorResponse(error);}
}
export async function onRequestPatch(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const scope=await requirePlatformContext(context),body=await readJsonBody(context.request,12000);
    const id=cleanString(body.id,{max:100,allowEmpty:false,field:'Verzoek'}),outcome=cleanString(body.outcome||'',{max:6000,field:'Terugkoppeling'});
    if(!statuses.has(body.status))throw httpError('Kies een geldige status.',400,'DATA_REQUEST_STATUS_INVALID');
    const previous=await scope.db.prepare('SELECT * FROM cws_data_requests WHERE id=?').bind(id).first();
    if(!previous)throw httpError('Verzoek niet gevonden.',404,'DATA_REQUEST_NOT_FOUND');
    if(['completed','withdrawn'].includes(previous.status))throw httpError('Een afgerond of ingetrokken verzoek kan niet worden overschreven. Registreer zo nodig een nieuw verzoek.',409,'DATA_REQUEST_CLOSED');
    if(body.status==='completed'&&(body.confirmed!==true||outcome.length<20))throw httpError('Beschrijf het gecontroleerde resultaat en bevestig de uitvoering. Een statuswijziging voert zelf geen migratie of verwijdering uit.',400,'DATA_REQUEST_COMPLETION_REQUIRED');
    const now=new Date().toISOString();
    let completed=body.status==='completed'?now:null;
    if(completed&&body.effectiveAt) {
      const value=Date.parse(body.effectiveAt);
      if(!Number.isFinite(value)||value<Date.parse(previous.created_at)||value>Date.now()+60000)throw httpError('De feitelijke afrondingsdatum moet tussen de aanvraagdatum en nu liggen.',400,'DATA_REQUEST_DATE_INVALID');
      completed=new Date(value).toISOString();
    }
    const billingReviewed=previous.request_type==='switch'&&Boolean(completed);
    const providerFollowup=cleanString(body.providerFollowup||'',{max:2000,field:'Betaalopvolging'});
    if(billingReviewed) {
      if(body.billingReviewed!==true)throw httpError('Controleer bij de overstap ook het stoppen van automatische verlenging en de vereiste afrekening.',400,'SWITCH_BILLING_REVIEW_REQUIRED');
      const active=await scope.db.prepare("SELECT COUNT(*) AS n FROM cws_billing_subscriptions WHERE company_id=? AND mode='live' AND canceled_at IS NULL AND status IN('pending','creating','active','past_due','suspended')").bind(previous.company_id).first();
      if(Number(active.n)>0&&providerFollowup.length<20)throw httpError('Er staat nog een automatisch abonnement actief. Stop dit in Betaalbeheer of leg een concrete providerstoring en de noodzakelijke opvolging vast; verschuif de echte overstapdatum niet.',409,'SWITCH_PAYMENT_FOLLOWUP_REQUIRED');
    }
    // A delayed administrative entry must not shorten the customer's retrieval
    // window. Record the real transition date and grant at least 30 more days.
    const retrieval=completed&&previous.request_type==='switch'?addDays(now,30):null;
    const result=await scope.db.prepare('UPDATE cws_data_requests SET status=?,outcome=?,completed_at=?,retrieval_until=?,billing_reviewed=?,provider_followup=?,updated_at=?,updated_by=? WHERE id=? AND status=? AND updated_at=? RETURNING *')
      .bind(body.status,outcome,completed,retrieval,billingReviewed?1:0,providerFollowup,now,scope.identity.email,id,previous.status,previous.updated_at).first();
    if(!result)throw httpError('Dit verzoek is ondertussen gewijzigd. Herlaad het overzicht.',409,'DATA_REQUEST_CHANGED');
    await scope.db.prepare("INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json) VALUES(?,?,?,?,?,?)")
      .bind(previous.company_id,scope.identity.email,'data_request_updated','data_request',id,JSON.stringify({status:body.status,retrievalUntil:retrieval})).run();
    return json({ok:true,request:view(result)});
  }catch(error){return errorResponse(error);}
}
