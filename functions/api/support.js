import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,writeAudit} from './_shared.js';
import {readJsonBody,cleanString,normalizeEmail} from './_validation.js';
import {identityContext,requireCompanyContext,scopedDatabase} from './_tenancy.js';
import {inboxNotificationStatement,scheduleInboxNotification} from './_inbox.js';

export const SUPPORT_STATUSES=['open','in_progress','waiting','resolved'];
const view=r=>({id:r.id,companyId:r.company_id,companyName:r.company_name,subject:r.subject,description:r.description,status:r.status,priority:r.priority,assigneeEmail:r.assignee_email,createdBy:r.created_by,createdAt:r.created_at,updatedAt:r.updated_at});
async function access(context){const base=await identityContext(context);return base.isPlatformAdmin?{...base,tenantId:null}:requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:context.request.method!=='GET'});}
export async function onRequestGet(context){
  try{
    const a=await access(context),url=new URL(context.request.url),companyId=a.tenantId||url.searchParams.get('companyId')||'';
    const ticketId=url.searchParams.get('id');
    if(ticketId){
      const row=await a.db.prepare(`SELECT t.*,c.name AS company_name FROM cws_support_tickets t JOIN cws_companies c ON c.id=t.company_id WHERE t.id=?${companyId?' AND t.company_id=?':''}`).bind(...[ticketId,...(companyId?[companyId]:[])]).first();
      if(!row)throw httpError('Supportticket niet gevonden.',404,'SUPPORT_NOT_FOUND');
      const notes=await a.db.prepare(`SELECT * FROM cws_support_notes WHERE ticket_id=?${a.isPlatformAdmin?'':' AND internal=0'} ORDER BY created_at,id`).bind(row.id).all();
      return json({ok:true,ticket:view(row),notes:notes.results||[],isPlatformAdmin:a.isPlatformAdmin});
    }
    const query=String(url.searchParams.get('q')||'').trim().toLowerCase().slice(0,200),status=String(url.searchParams.get('status')||'');
    if(status&&!SUPPORT_STATUSES.includes(status))throw httpError('Ongeldig supportfilter.',400,'SUPPORT_STATUS_INVALID');
    const where=[],args=[];
    if(companyId){where.push('t.company_id=?');args.push(companyId);}
    if(query){where.push("(instr(lower(t.subject),?)>0 OR instr(lower(c.name),?)>0 OR instr(lower(t.description),?)>0)");args.push(query,query,query);}
    if(status){where.push('t.status=?');args.push(status);}
    const rows=await a.db.prepare(`SELECT t.*,c.name AS company_name FROM cws_support_tickets t JOIN cws_companies c ON c.id=t.company_id ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY t.updated_at DESC,t.id LIMIT 501`).bind(...args).all();
    return json({ok:true,tickets:(rows.results||[]).slice(0,500).map(view),hasMore:(rows.results||[]).length>500,isPlatformAdmin:a.isPlatformAdmin});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env||{});const a=await access(context),body=await readJsonBody(context.request,24000);
    const companyId=a.tenantId||cleanString(body.companyId,{max:80,field:'Bedrijf',allowEmpty:false});
    if(!await a.db.prepare('SELECT id FROM cws_companies WHERE id=?').bind(companyId).first())throw httpError('Bedrijf niet gevonden.',404,'COMPANY_NOT_FOUND');
    const subject=cleanString(body.subject,{max:200,field:'Onderwerp',allowEmpty:false}),description=cleanString(body.description,{max:10000,field:'Omschrijving',allowEmpty:false});
    if(body.priority!==undefined&&!['low','normal','high'].includes(body.priority))throw httpError('Ongeldige prioriteit.',400,'SUPPORT_PRIORITY_INVALID');
    const priority=body.priority||'normal';
    const id=crypto.randomUUID();
    await a.db.batch([
      a.db.prepare('INSERT INTO cws_support_tickets(id,company_id,subject,description,priority,created_by) VALUES(?,?,?,?,?,?)').bind(id,companyId,subject,description,priority,a.identity.email),
      inboxNotificationStatement(a.db,context.env||{},'support',id)
    ]);
    await writeAudit(scopedDatabase(a.db,companyId),a.identity.email,'support_ticket_created',{subject,priority},'support_ticket',id);
    await scheduleInboxNotification(context,a.db,`support:${id}`);
    return json({ok:true,ticket:view(await a.db.prepare('SELECT * FROM cws_support_tickets WHERE id=?').bind(id).first())},201);
  }catch(e){return errorResponse(e);}
}
export async function onRequestPatch(context){
  try{
    assertSameOrigin(context.request,context.env||{});const a=await access(context),body=await readJsonBody(context.request,24000);
    const row=await a.db.prepare(`SELECT * FROM cws_support_tickets WHERE id=?${a.tenantId?' AND company_id=?':''}`).bind(...[String(body.id||''),...(a.tenantId?[a.tenantId]:[])]).first();
    if(!row)throw httpError('Supportticket niet gevonden.',404,'SUPPORT_NOT_FOUND');
    if(!a.isPlatformAdmin&&(body.status!==undefined||body.assigneeEmail!==undefined||body.internal===true))throw httpError('Alleen supportbeheer kan de behandeling of interne notities wijzigen.',403,'PLATFORM_ADMIN_REQUIRED');
    const status=body.status??row.status;
    if(!SUPPORT_STATUSES.includes(status))throw httpError('Ongeldige supportstatus.',400,'SUPPORT_STATUS_INVALID');
    const assignee=body.assigneeEmail===undefined?row.assignee_email:body.assigneeEmail?normalizeEmail(body.assigneeEmail):'';
    if(body.assigneeEmail!==undefined&&assignee&&!String(context.env?.CWS_PLATFORM_ADMIN_EMAILS||'').split(/[\s,;]+/).map(x=>x.toLowerCase()).includes(assignee))throw httpError('Kies een ingestelde platformbeheerder als behandelaar.',400,'SUPPORT_ASSIGNEE_INVALID');
    const note=body.note===undefined?'':cleanString(body.note,{max:10000,field:'Notitie'}),statements=[];
    const setters=['updated_at=?'],values=[new Date().toISOString()];
    if(body.status!==undefined){setters.push('status=?');values.push(status);}
    if(body.assigneeEmail!==undefined){setters.push('assignee_email=?');values.push(assignee);}
    // A customer's reply must not restore a status or owner read before a
    // support operator concurrently changed it.
    statements.push(a.db.prepare('UPDATE cws_support_tickets SET '+setters.join(',')+' WHERE id=?').bind(...values,row.id));
    const noteId=note?crypto.randomUUID():null;
    if(note)statements.push(a.db.prepare('INSERT INTO cws_support_notes(id,ticket_id,body,internal,created_by) VALUES(?,?,?,?,?)').bind(noteId,row.id,note,a.isPlatformAdmin&&body.internal!==false?1:0,a.identity.email));
    if(note&&!a.isPlatformAdmin)statements.push(inboxNotificationStatement(a.db,context.env||{},'support_reply',noteId));
    await a.db.batch(statements);
    await writeAudit(scopedDatabase(a.db,row.company_id),a.identity.email,'support_ticket_updated',{oldStatus:row.status,newStatus:status,assigneeEmail:assignee,noteAdded:Boolean(note),internal:a.isPlatformAdmin&&body.internal!==false},'support_ticket',row.id);
    if(note&&!a.isPlatformAdmin)await scheduleInboxNotification(context,a.db,`support_reply:${noteId}`);
    return json({ok:true});
  }catch(e){return errorResponse(e);}
}
export function onRequestOptions(){return optionsResponse('GET,POST,PATCH,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,POST,PATCH,OPTIONS'});}
