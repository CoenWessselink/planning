import { assertSameOrigin,errorResponse,httpError,json,optionsResponse,responseHeaders,writeAudit } from './_shared.js';
import { cleanString,normalizeEmail,readJsonBody } from './_validation.js';
import { requireCompanyContext,companyView,parseJson } from './_tenancy.js';
import { listCompanyUsers } from './users.js';
import { readActiveState,readCommittedState } from './_state_storage.js';

export async function cleanCompanySettings(db,tenantId,input,previous={}) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw httpError('Ongeldige bedrijfsinstellingen.',400,'COMPANY_SETTINGS_INVALID');
  const settings={...previous};
  for(const key of ['website','phone','address','postalCode','city','country','vatNumber','registrationNumber','invoiceEmail','logoFileId','accentColor','displayName','locale']) {
    if(input[key]===undefined)continue;
    const value=cleanString(input[key],{max:key==='website'?500:200,field:key});
    if(key==='locale'&&value&&!['nl-NL','nl-BE','en-GB','de-DE','fr-FR'].includes(value))throw httpError('Kies een ondersteunde regio.',400,'LOCALE_INVALID');
    if(key==='displayName'&&value.length>140)throw httpError('De weergavenaam is te lang.',400,'DISPLAY_NAME_INVALID');
    if(key==='invoiceEmail'&&value)normalizeEmail(value);
    if(key==='website'&&value&&!/^https?:\/\//i.test(value))throw httpError('Website moet met https:// beginnen.',400,'WEBSITE_INVALID');
    if(key==='accentColor'&&value&&!/^#[0-9a-f]{6}$/i.test(value))throw httpError('Ongeldige kleur.',400,'COLOR_INVALID');
    if(key==='logoFileId'&&value){
      const file=await db.prepare('SELECT id,content_type,size_bytes,audience,project_id FROM cws_files WHERE company_id=? AND id=?').bind(tenantId,value).first();
      if(file&&(file.audience!=='company'||file.project_id))throw httpError('Kies voor het bedrijfslogo een bedrijfsbreed bestand zonder projectkoppeling.',400,'LOGO_ACCESS_INVALID');
      if(!file||!/^image\/(png|jpeg|webp)$/.test(file.content_type))throw httpError('Kies een bedrijfsafbeelding.',400,'LOGO_INVALID');
      if(Number(file.size_bytes)>2*1024*1024)throw httpError('Kies een bedrijfslogo van maximaal 2 MB.',400,'LOGO_TOO_LARGE');
    }
    settings[key]=value;
  }
  return settings;
}
// Stream bounded database pages. Revision snapshots can be large; collecting
// every revision and audit row in memory would exceed a Worker isolate budget.
function companyExportResponse(db,tenantId,company,state) {
  async function* rows(sql,bindings,pageSize=100,map=value=>value) {
    let offset=0,first=true;
    while(true){
      const result=await db.prepare(sql+' LIMIT ? OFFSET ?').bind(...bindings,pageSize,offset).all();
      const items=result.results||[];
      for(const row of items){yield (first?'':',')+JSON.stringify(map(row));first=false;}
      if(items.length<pageSize)break;offset+=items.length;
    }
  }
  async function* body() {
    const head={format:'cws-company-export-v2',exportedAt:new Date().toISOString(),company:companyView(company),state:state.state,stateVersion:state.version,filesEmbedded:false,
      fileInstructions:'Download de oorspronkelijke bestanden afzonderlijk via downloadUrl in de bestandenlijst; de JSON bevat de metadata, geen bestandsbytes. Beheerders behouden hiervoor toegang als het abonnement is verlopen.',
      exportScope:'Deze export bevat alleen gegevens van dit bedrijf. Authenticatiegeheimen en interne platformnotities zijn uitgesloten. Wijzigingen tijdens het downloaden kunnen in verschillende onderdelen op verschillende momenten zijn verwerkt.'};
    yield JSON.stringify(head).slice(0,-1)+',"users":[';
    if(tenantId==='internal'){
      yield* rows("SELECT u.email,u.display_name,u.role,u.active,u.created_at,COALESCE((SELECT json_group_array(department_id) FROM app_user_departments d WHERE lower(d.user_email)=lower(u.email)),'[]') AS department_ids_json,COALESCE(m.access_scope,'company') AS access_scope FROM app_users u LEFT JOIN cws_memberships m ON m.company_id='internal' AND lower(m.email)=lower(u.email) UNION ALL SELECT email,display_name,role,active,created_at,department_ids_json,access_scope FROM cws_memberships m WHERE company_id='internal' AND NOT EXISTS(SELECT 1 FROM app_users u WHERE lower(u.email)=lower(m.email)) ORDER BY email",[]);
    }else{
      yield* rows('SELECT email,display_name,role,active,department_ids_json,access_scope,created_at FROM cws_memberships WHERE company_id=? ORDER BY email',[tenantId]);
    }
    yield '],"projectMembers":[';
    yield* rows('SELECT project_id,email,display_name,role,scope_kind,department_ids_json,expires_at,external_company,revision_updates,revision_forward,active,created_by,updated_by,created_at,updated_at FROM cws_project_members WHERE company_id=? ORDER BY project_id,email',[tenantId]);
    yield '],"revisions":[';
    yield* rows('SELECT * FROM app_revisions WHERE tenant_id=? ORDER BY project_id,revision_id',[tenantId],5);
    yield '],"revisionDeliveries":[';
    yield* rows(`SELECT project_id,revision_id,actor,recipient,forwarded_by,automatic,created_at,expires_at,notify,mail_status,
      mail_attempts,mail_attempted_at,mail_next_attempt_at,acknowledged_at,revoked_at
      FROM cws_revision_dispatch WHERE company_id=? ORDER BY project_id,revision_id,created_at,id`,[tenantId]);
    yield '],"planboardVersions":[';
    yield* rows(`SELECT board_id,version,operation,name,locked,document_json,undo_json,redo_json,created_at,created_by
      FROM cws_planboard_versions WHERE company_id=? ORDER BY board_id,version`,[tenantId],5);
    yield '],"planboardGuestAccess":[';
    yield* rows(`SELECT board_id,email,granted_by,granted_at FROM cws_planboard_guest_views
      WHERE company_id=? ORDER BY board_id,email`,[tenantId]);
    yield '],"planboardRevisions":[';
    yield* rows(`SELECT board_id,sequence,board_version,pdf_file_id,presentation_json,original_recipients_json,created_by,created_at
      FROM cws_planboard_revisions WHERE company_id=? ORDER BY board_id,sequence`,[tenantId],5);
    yield '],"planboardDeliveries":[';
    yield* rows(`SELECT board_id,sequence,actor,recipient,(request_id IS NULL) AS original_delivery,
      created_at,expires_at,notify,mail_status,mail_attempts,mail_attempted_at,mail_next_attempt_at,acknowledged_at,revoked_at,workboard_project_recipient
      FROM cws_planboard_deliveries WHERE company_id=? ORDER BY board_id,sequence,created_at,id`,[tenantId]);
    yield '],"workboardSources":[';
    yield* rows('SELECT board_id,version,actor,state_version,kind,source_json,created_at FROM cws_workboard_sources WHERE company_id=? ORDER BY board_id,version',[tenantId],20);
    yield '],"boardParticipants":[';
    yield* rows('SELECT board_id,email,role,invitation_id,scope_json,expires_at,active,membership_required,granted_by,created_at,updated_at FROM cws_board_participants WHERE company_id=? ORDER BY board_id,email',[tenantId]);
    yield '],"boardInvitations":[';
    yield* rows('SELECT id,board_id,first_version,email,display_name,role,scope_json,expires_at,access_expires_at,status,delivery_status,personal_message,language,created_by,created_at,accepted_at,revoked_at FROM cws_board_invitations WHERE company_id=? ORDER BY board_id,created_at,id',[tenantId]);
    yield '],"staffRequests":[';
    yield* rows(`SELECT assignment_id,revision,project_id,department_id,planning_version,outcome,actor,reason,created_at
      FROM cws_staff_requests WHERE company_id=? ORDER BY assignment_id,revision`,[tenantId]);
    yield '],"savedPlanningVersions":[';
    const saved=(await db.prepare("SELECT version,created_at,created_by FROM app_state_commits WHERE tenant_id=? AND state_key='main' ORDER BY version").bind(tenantId).all()).results||[];
    for(let i=0;i<saved.length;i++) {
      const version=await readCommittedState(db,Number(saved[i].version));
      yield (i?',':'')+JSON.stringify({...saved[i],state:version.state});
    }
    yield '],"audit":[';
    yield* rows('SELECT * FROM audit_log WHERE tenant_id=? ORDER BY id',[tenantId]);
    yield '],"files":[';
    yield* rows('SELECT id,name,content_type,size_bytes,sha256,project_id,project_label,revision,category,audience,reader_emails_json,metadata_version,created_by,created_at,updated_by,updated_at FROM cws_files WHERE company_id=? ORDER BY id',[tenantId],100,row=>({...row,downloadUrl:`/api/files?id=${encodeURIComponent(row.id)}&exit=1&companyId=${encodeURIComponent(tenantId)}`}));
    yield '],"invitations":[';
    yield* rows('SELECT id,email,display_name,role,department_ids_json,status,delivery_status,expires_at,created_by,created_at,accepted_at,personal_message,project_id,project_role,scope_kind,access_expires_at,external_company FROM cws_invitations WHERE company_id=? ORDER BY created_at,id',[tenantId]);
    yield '],"billingProfile":[';
    yield* rows('SELECT billing_json,updated_at FROM cws_billing_profiles WHERE company_id=?',[tenantId]);
    yield '],"orders":[';
    yield* rows('SELECT id,created_by,plan_snapshot_json,seller_snapshot_json,billing_json,currency,amount_cents,tax_cents,total_cents,mode,sequence_type,terms_version,consent_at,status,paid_at,access_from,access_until,fulfillment_status,refunded_cents,chargeback_cents,created_at,updated_at FROM cws_billing_orders WHERE company_id=? ORDER BY created_at,id',[tenantId]);
    yield '],"subscriptions":[';
    yield* rows('SELECT id,mode,plan_id,plan_snapshot_json,seller_snapshot_json,billing_json,status,access_until,next_payment_date,canceled_at,updated_at FROM cws_billing_subscriptions WHERE company_id=? ORDER BY id',[tenantId]);
    yield '],"invoices":[';
    yield* rows('SELECT id,order_id,kind,mode,amount_cents,tax_cents,total_cents,snapshot_json,issued_at FROM cws_billing_invoices WHERE company_id=? ORDER BY id',[tenantId],100,row=>({...row,downloadUrl:`/api/billing/invoice?id=${row.id}`}));
    yield '],"contracts":[';
    yield* rows('SELECT id,order_id,attempt_no,package_version,package_sha256,snapshot_json,accepted_by,accepted_at FROM cws_legal_acceptances WHERE company_id=? ORDER BY accepted_at,id',[tenantId],5);
    yield '],"supportConsents":[';
    yield* rows('SELECT id,granted_by,target_email,project_id,reason,expires_at,revoked_at,created_at FROM cws_support_consents WHERE company_id=? ORDER BY created_at,id',[tenantId]);
    yield '],"supportSessions":[';
    yield* rows('SELECT id,consent_id,actor_email,target_email,project_id,reason,expires_at,ended_at,created_at FROM cws_support_sessions WHERE company_id=? ORDER BY created_at,id',[tenantId]);
    yield '],"supportTickets":[';
    yield* rows('SELECT id,subject,description,status,priority,created_by,created_at,updated_at FROM cws_support_tickets WHERE company_id=? ORDER BY created_at,id',[tenantId]);
    yield '],"supportReplies":[';
    yield* rows('SELECT n.id,n.ticket_id,n.body,n.created_by,n.created_at FROM cws_support_notes n JOIN cws_support_tickets t ON t.id=n.ticket_id WHERE t.company_id=? AND n.internal=0 ORDER BY n.created_at,n.id',[tenantId]);
    yield '],"dataRequests":[';
    yield* rows('SELECT id,request_type,description,status,created_by,created_at,target_at,completed_at,retrieval_until,outcome,billing_reviewed,provider_followup,updated_at FROM cws_data_requests WHERE company_id=? ORDER BY created_at,id',[tenantId]);
    yield '],"exportComplete":true}';
  }
  const iterator=body(),encoder=new TextEncoder();
  return new Response(new ReadableStream({async pull(controller){try{const next=await iterator.next();if(next.done)controller.close();else controller.enqueue(encoder.encode(next.value));}catch(e){controller.error(e);}},async cancel(){await iterator.return?.();}}),{status:200,headers:responseHeaders({'Content-Type':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="cws-${company.slug}-export.json"`})});
}
export async function onRequestGet(context) {
  try {
    const {db,user,tenantId,company,isPlatformAdmin}=await requireCompanyContext(context,{allowInactive:true});
    const url=new URL(context.request.url);
    const exportRequested=url.searchParams.get('action')==='export';
    if(exportRequested) {
      // Resource-free exports also support normal browser navigation. Pin the
      // displayed company in the link so opening it in a new tab cannot export
      // a different company after the shared selection cookie changes.
      const expectedCompany=url.searchParams.get('companyId');
      if(expectedCompany!==null&&expectedCompany!==tenantId)throw httpError('De bedrijfsomgeving is gewijzigd. Open de export opnieuw vanuit het juiste bedrijf.',409,'COMPANY_CONTEXT_CHANGED');
      if(user.role!=='admin')throw httpError('Alleen een beheerder kan bedrijfsgegevens exporteren.',403,'ADMIN_REQUIRED');
      const state=await readActiveState(db,{recover:false});
      return companyExportResponse(db,tenantId,company,state);
    }
    return json({ok:true,company:companyView(company),user:{email:user.email,role:user.role,displayName:user.display_name,departmentIds:user.departmentIds},isPlatformAdmin,...(user.role==='admin'?{users:await listCompanyUsers(db,tenantId)}:{})});
  }catch(e){return errorResponse(e);}
}
export async function onRequestPatch(context) {
  try {
    assertSameOrigin(context.request,context.env||{});
    const {db,identity,tenantId,company}=await requireCompanyContext(context,{admin:true,allowInactive:true,requireExpectedCompany:true});
    const body=await readJsonBody(context.request,16000);
    const name=body.name===undefined?company.name:cleanString(body.name,{max:140,field:'Bedrijfsnaam',allowEmpty:false});
    const contact=body.contactEmail===undefined?company.contact_email:normalizeEmail(body.contactEmail);
    const settings=body.settings===undefined?parseJson(company.settings_json):await cleanCompanySettings(db,tenantId,body.settings,parseJson(company.settings_json));
    // Keep the profile merge tied to the snapshot the request actually read.
    // A selected logo must also remain a public-to-this-company image at the
    // exact write, even if a document editor changed its ACL in the meantime.
    const logo=body.settings?.logoFileId?settings.logoFileId:'';
    const result=await db.prepare(`UPDATE cws_companies SET name=?,contact_email=?,settings_json=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND name=? AND contact_email=? AND settings_json=?
      AND (?='' OR EXISTS(SELECT 1 FROM cws_files f WHERE f.company_id=cws_companies.id AND f.id=? AND f.audience='company' AND COALESCE(f.project_id,'')='' AND f.content_type IN ('image/png','image/jpeg','image/webp') AND f.size_bytes<=2097152))`)
      .bind(name,contact,JSON.stringify(settings),tenantId,company.name,company.contact_email,company.settings_json,logo,logo).run();
    if(!Number(result.meta?.changes??result.changes))throw httpError('De bedrijfsgegevens of het gekozen logo zijn intussen gewijzigd. Herlaad voordat je opnieuw opslaat.',409,'COMPANY_SETTINGS_CHANGED');
    await writeAudit(db,identity.email,'company_updated',{fields:Object.keys(body)},'company',tenantId);
    return json({ok:true,company:companyView(await db.prepare('SELECT * FROM cws_companies WHERE id=?').bind(tenantId).first())});
  }catch(e){return errorResponse(e);}
}
export const onRequestPut=onRequestPatch;
export function onRequestOptions(){return optionsResponse('GET,PATCH,PUT,OPTIONS');}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,PATCH,PUT,OPTIONS'});}
