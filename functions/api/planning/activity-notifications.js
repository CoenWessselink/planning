import {assertSameOrigin,canWriteState,errorResponse,httpError,json,optionsResponse} from '../_shared.js';
import {readJsonBody} from '../_validation.js';
import {notificationScope,activityParticipants,validateRecipients,activityInbox,NOTIFICATION_FIELDS,parseNotificationJson} from '../_activity_notifications.js';
const idValid=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(id);
const view=row=>({id:row.id,assignmentId:row.assignment_id,field:row.field,recipients:parseNotificationJson(row.recipients_json,[]),channel:row.channel,active:row.active===1,version:row.version});
export async function onRequestGet(context){try{
 const id=new URL(context.request.url).searchParams.get('id')||'',scope=await notificationScope(context,id);
 if(!id)return json({ok:true,channel:'in_app',messages:await activityInbox(scope),limited:true});
 if(!canWriteState(scope.user)&&scope.user.role!=='afdelingsplanner')
   return json({ok:true,channel:'in_app',participants:[],rules:[]});
 const participants=await activityParticipants(scope),rules=(await scope.db.prepare('SELECT * FROM cws_activity_notification_rules WHERE company_id=? AND assignment_id=? ORDER BY created_at,id').bind(scope.tenantId,id).all()).results||[];
 return json({ok:true,channel:'in_app',participants,rules:rules.map(view)});
}catch(error){return errorResponse(error);}}
export async function onRequestPut(context){try{
 assertSameOrigin(context.request,context.env||{});const body=await readJsonBody(context.request,16000);
 if(!idValid(body.id)||!idValid(body.assignmentId)||!NOTIFICATION_FIELDS.includes(body.field)||body.channel!=='in_app'||typeof body.active!=='boolean')throw httpError('Controleer de gebeurtenis, deelnemers en het kanaal.',400,'ACTIVITY_RULE_INVALID');
 const scope=await notificationScope(context,body.assignmentId,true);
 const old=await scope.db.prepare('SELECT * FROM cws_activity_notification_rules WHERE id=? AND company_id=?').bind(body.id,scope.tenantId).first();
 if(old&&old.assignment_id!==body.assignmentId)throw httpError('De meldingsregel hoort bij een ander werkpakket.',409,'ACTIVITY_RULE_CONFLICT');
 // An exact disable must still work when a recipient has left the company.
 // Any edit or reactivation always validates the current task permissions.
 const disabling=old&&old.active===1&&!body.active&&old.field===body.field&&old.recipients_json===JSON.stringify(body.recipients);
 const recipients=disabling?body.recipients:await validateRecipients(scope,body.recipients);
 if(!recipients.length)throw httpError('Kies minimaal één deelnemer.',400,'ACTIVITY_RECIPIENT_REQUIRED');
 const lastSql='(SELECT COALESCE(MAX(id),0) FROM audit_log WHERE tenant_id=?)';let command;
 if(old){
  if(body.version!==old.version)throw httpError('Deze meldingsregel is elders gewijzigd. Open de actuele instellingen opnieuw.',409,'ACTIVITY_RULE_VERSION_CONFLICT');
  const changed=old.field!==body.field||old.recipients_json!==JSON.stringify(recipients)||old.active!==(body.active?1:0);
  command=scope.db.prepare(`UPDATE cws_activity_notification_rules SET field=?,recipients_json=?,active=?,min_audit_id=CASE WHEN ? THEN ${lastSql} ELSE min_audit_id END,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND company_id=? AND version=?`).bind(body.field,JSON.stringify(recipients),body.active?1:0,changed?1:0,scope.tenantId,body.id,scope.tenantId,body.version);
 }else{
  if(body.version!==0)throw httpError('De meldingsregel bestaat niet meer.',409,'ACTIVITY_RULE_VERSION_CONFLICT');
  command=scope.db.prepare(`INSERT INTO cws_activity_notification_rules(id,company_id,assignment_id,field,recipients_json,channel,active,min_audit_id,created_by) SELECT ?,?,?,?,?,?,?,${lastSql},?`).bind(body.id,scope.tenantId,body.assignmentId,body.field,JSON.stringify(recipients),'in_app',body.active?1:0,scope.tenantId,scope.identity.email);
 }
 const audit=scope.db.prepare("INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json) SELECT ?,?,'activity_notification_rule_saved','planning_assignment',?,? WHERE changes()=1").bind(scope.tenantId,scope.identity.email,body.assignmentId,JSON.stringify({field:body.field,recipients,channel:'in_app',active:body.active}));
 const results=await scope.db.batch([command,audit]);
 if(!Number(results[0].meta?.changes??results[0].changes))throw httpError('Deze meldingsregel is elders gewijzigd.',409,'ACTIVITY_RULE_VERSION_CONFLICT');
 return json({ok:true});
}catch(error){return errorResponse(error);}}
export async function onRequestPost(context){try{
 assertSameOrigin(context.request,context.env||{});const body=await readJsonBody(context.request,16000),scope=await notificationScope(context,'',false,true);
 if(!Array.isArray(body.keys)||body.keys.length>100||body.keys.some(k=>typeof k!=='string'))throw httpError('Ongeldige meldingsselectie.',400,'ACTIVITY_READ_INVALID');
 const allowed=new Set((await activityInbox(scope)).map(message=>message.key));if(body.keys.some(key=>!allowed.has(key)))throw httpError('Een melding is niet meer beschikbaar.',404,'ACTIVITY_NOTIFICATION_NOT_FOUND');
 await scope.db.batch([...new Set(body.keys)].map(key=>scope.db.prepare('INSERT OR IGNORE INTO cws_activity_notification_reads(company_id,recipient_email,source_key) VALUES(?,?,?)').bind(scope.tenantId,scope.identity.email.toLowerCase(),key)));
 return json({ok:true});
}catch(error){return errorResponse(error);}}
export function onRequestOptions(context){return optionsResponse('GET,PUT,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET,PUT,POST,OPTIONS'});}
