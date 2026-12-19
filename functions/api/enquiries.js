import { assertSameOrigin, errorResponse, httpError, json, optionsResponse } from './_shared.js';
import { requirePlatformContext, trialView } from './_tenancy.js';
import { cleanString, normalizeEmail, readJsonBody } from './_validation.js';
import { inboxNotificationStatement, scheduleInboxNotification } from './_inbox.js';

export async function onRequestPost(context) {
  try {
    assertSameOrigin(context.request, context.env || {});
    const body = await readJsonBody(context.request, 16000);
    if (String(body.website || '').trim()) return json({ok:true,id:'received'},202);
    const db = context.env.DB;
    if (!db) throw httpError('Het contactformulier is tijdelijk niet beschikbaar.',503,'CONTACT_UNAVAILABLE');
    const name=cleanString(body.name,{max:120,field:'Naam',allowEmpty:false});
    const company=cleanString(body.company||'',{max:140,field:'Bedrijf'});
    const email=normalizeEmail(body.email);
    const message=cleanString(body.message,{max:6000,field:'Bericht',allowEmpty:false});
    const interest=cleanString(body.interest||'Contact',{max:100,field:'Onderwerp'});
    const now=Math.floor(Date.now()/1000),hour=Math.floor(now/3600);
    const ip=context.request.headers.get('CF-Connecting-IP') || 'local';
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${hour}:${ip}`));
    const bucket=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    const rate=await db.prepare(`INSERT INTO cws_enquiry_rate(bucket,count,expires_at) VALUES(?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<8 RETURNING count`).bind(bucket,now+7200).first();
    if (!rate) throw httpError('Er zijn meerdere aanvragen ontvangen. Probeer het later opnieuw.',429,'CONTACT_RATE_LIMIT');
    const id=crypto.randomUUID();
    await db.batch([
      db.prepare('INSERT INTO cws_enquiries(id,name,company,email,interest,message) VALUES(?,?,?,?,?,?)').bind(id,name,company,email,interest,message),
      inboxNotificationStatement(db,context.env||{},'contact',id),
      db.prepare('DELETE FROM cws_enquiry_rate WHERE expires_at<?').bind(now)
    ]);
    await scheduleInboxNotification(context,db,`contact:${id}`);
    return json({ok:true,id},201);
  } catch(error) { return errorResponse(error); }
}
const pageSize=100;
function pageAfter(params,key) {
  const values=params.getAll(key);
  if (!values.length) return '';
  if (values.length!==1 || !/^[a-zA-Z0-9._:-]{1,120}$/.test(values[0])) {
    throw httpError('Ongeldige pagina.',400,'ENQUIRY_PAGE_INVALID');
  }
  return values[0];
}
function demoAccess(row) {
  if (!row.grant_issued_at) return null;
  const iso=seconds=>new Date(seconds*1000).toISOString();
  const issued={grantIssuedAt:iso(row.grant_issued_at),grantExpiresAt:iso(row.grant_expires_at)};
  if (row.activated_at==null) return {...issued,status:'grant_issued'};
  return {...issued,status:row.ends_at*1000>Date.now()?'active':'expired',
    startsAt:iso(row.activated_at),endsAt:iso(row.ends_at),mailStatus:row.mail_status};
}

export async function onRequestGet(context) {
  try {
    const {db}=await requirePlatformContext(context);
    const params=new URL(context.request.url).searchParams;
    const after=pageAfter(params,'after'), trialAfter=pageAfter(params,'trialAfter');
    // Stable cursors keep older leads accessible even as new requests arrive.
    // Trials are separate workspaces, never infer an owner by matching email.
    const result=await db.prepare(`SELECT e.*,r.grant_issued_at,r.grant_expires_at,
      a.activated_at,a.ends_at,a.mail_status FROM cws_enquiries e
      LEFT JOIN cws_demo_requests r ON r.enquiry_id=e.id
      LEFT JOIN cws_demo_activations a ON a.enquiry_id=e.id
      ${after?'WHERE (e.created_at,e.id)<(SELECT created_at,id FROM cws_enquiries WHERE id=?)':''}
      ORDER BY e.created_at DESC,e.id DESC LIMIT ?`).bind(...(after?[after]:[]),pageSize+1).all();
    const trials=await db.prepare(`SELECT c.id,c.name,c.created_at,c.contact_email,c.trial_enabled,c.trial_starts_at,c.trial_ends_at,c.billing_status,
      (SELECT m.email FROM cws_memberships m WHERE m.company_id=c.id AND m.role='admin' AND m.active=1 ORDER BY m.created_at,m.email LIMIT 1) AS owner_email,
      (SELECT m.display_name FROM cws_memberships m WHERE m.company_id=c.id AND m.role='admin' AND m.active=1 ORDER BY m.created_at,m.email LIMIT 1) AS owner_name
      FROM cws_companies c WHERE c.trial_enabled=1
      ${trialAfter?'AND (c.created_at,c.id)<(SELECT created_at,id FROM cws_companies WHERE id=?)':''}
      ORDER BY c.created_at DESC,c.id DESC LIMIT ?`).bind(...(trialAfter?[trialAfter]:[]),pageSize+1).all();
    const next=rows=>rows.length>pageSize?rows[pageSize-1].id:null;
    return json({
      ok:true, next:{after:next(result.results),trialAfter:next(trials.results)},
      enquiries:result.results.slice(0,pageSize).map(row=>{
        const access=demoAccess(row);
        return {id:row.id,name:row.name,company:row.company,email:row.email,interest:row.interest,message:row.message,
          status:row.status,createdAt:row.created_at,updatedAt:row.updated_at,...(access?{demoAccess:access}:{})};
      }),
      trialRegistrations:trials.results.slice(0,pageSize).map(row=>({
        companyId:row.id,company:row.name,contactName:row.owner_name||'',contactEmail:row.owner_email||row.contact_email,
        createdAt:row.created_at,trial:trialView(row),billingStatus:row.billing_status
      }))
    });
  } catch(error) { return errorResponse(error); }
}
export async function onRequestPatch(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db}=await requirePlatformContext(context);
    const body=await readJsonBody(context.request,2000);
    if(!['new','contacted','closed'].includes(body.status))throw httpError('Ongeldige aanvraagstatus.',400,'CONTACT_STATUS_INVALID');
    const id=cleanString(body.id,{max:80,field:'Aanvraag',allowEmpty:false});
    const result=await db.prepare('UPDATE cws_enquiries SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING id').bind(body.status,id).first();
    if(!result)throw httpError('Aanvraag niet gevonden.',404,'CONTACT_NOT_FOUND');
    return json({ok:true,id,status:body.status});
  } catch(error) { return errorResponse(error); }
}
export function onRequestOptions(){return optionsResponse('GET,POST,PATCH,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,PATCH,OPTIONS'});}
