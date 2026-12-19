import {listCompanyUsers} from './users.js';
import {departmentIndex} from './_department_scope.js';
import {readActiveState} from './_state_storage.js';
import {requireCompanyContext} from './_tenancy.js';
import {requireModule} from './_module_scope.js';
import {canWriteState,httpError} from './_shared.js';
export const NOTIFICATION_FIELDS=Object.freeze(['status','date','hours','employeeIds','resourceBookings','notes']);
const parse=(text,fallback)=>{try{return JSON.parse(text);}catch{return fallback;}};
export function activityVisible(user,row,state){
 if(!row||user.active===false||user.accessScope==='projects'||user.access_scope==='projects')return false;
 if(user.role!=='afdelingsplanner')return true;
 const index=departmentIndex(state),department=index.canonical(row.departmentId);
 return Boolean(department&&(user.departmentIds||[]).includes(department));
}
export function notificationChanges(changes,assignmentId,field){
 const prefix='planningAssignments.'+assignmentId+'.',fields=field==='status'?['status','releaseStatus','workStatus']:[field];
 // The state diff is calculated before audit values are shortened. A change
 // after the truncation point may have identical visible prefixes.
 return (changes||[]).filter(change=>fields.some(key=>change.path===prefix+key)&&
   (change.valueTruncated||JSON.stringify(change.oldValue)!==JSON.stringify(change.newValue)));
}
export async function notificationScope(context,assignmentId='',write=false,requireExpected=write){
 const scope=await requireCompanyContext(context,{requireExpectedCompany:requireExpected});
 if(scope.user.supportReadOnly)throw httpError('Taakmeldingen zijn alleen beschikbaar in uw eigen gebruikerssessie.',403,'ACTIVITY_NOTIFICATION_SUPPORT_FORBIDDEN');
 requireModule(scope.user,'capaciteit','afdelingsplanning','werkvoorraad','planbord');
 const {state}=await readActiveState(scope.db,{recover:true});
 const row=assignmentId?(state.planningAssignments||[]).find(row=>row.id===assignmentId):null;
 if(assignmentId&&!activityVisible(scope.user,row,state))throw httpError('Werkpakket niet beschikbaar.',404,'ACTIVITY_NOT_FOUND');
 if(write&&(!canWriteState(scope.user)&&scope.user.role!=='afdelingsplanner'||scope.user.supportReadOnly))throw httpError('Geen rechten om meldingen in te stellen.',403,'ACTIVITY_NOTIFICATIONS_FORBIDDEN');
 return {...scope,state,row};
}
export async function activityParticipants(scope,row=scope.row){
 const members=await listCompanyUsers(scope.db,scope.tenantId);
 return members.filter(member=>activityVisible(member,row,scope.state)).map(member=>({email:member.email.toLowerCase(),name:member.displayName||member.display_name||member.email}));
}
export async function validateRecipients(scope,values,row=scope.row){
 if(!Array.isArray(values)||values.length>20||values.some(v=>typeof v!=='string'))throw httpError('Kies maximaal twintig toegestane deelnemers.',400,'ACTIVITY_RECIPIENT_INVALID');
 const requested=[...new Set(values.map(value=>value.trim().toLowerCase()))],allowed=new Set((await activityParticipants(scope,row)).map(member=>member.email));
 if(requested.some(email=>!allowed.has(email)))throw httpError('Een gekozen deelnemer heeft geen toegang tot dit werkpakket.',403,'ACTIVITY_RECIPIENT_FORBIDDEN');
 return requested.sort();
}
export async function activityInbox(scope){
 const email=scope.identity.email.toLowerCase(),rowById=new Map((scope.state.planningAssignments||[]).map(row=>[row.id,row]));
 const rules=(await scope.db.prepare("SELECT * FROM cws_activity_notification_rules WHERE company_id=? AND active=1 AND EXISTS(SELECT 1 FROM json_each(recipients_json) WHERE lower(value)=?)").bind(scope.tenantId,email).all()).results||[];
 const events=(await scope.db.prepare("SELECT id,actor_email,action,entity_id,metadata_json,created_at FROM audit_log WHERE tenant_id=? AND action IN('state_saved','activity_comment') ORDER BY id DESC LIMIT 1000").bind(scope.tenantId).all()).results||[];
 const seen=(await scope.db.prepare('SELECT source_key FROM cws_activity_notification_reads WHERE company_id=? AND recipient_email=?').bind(scope.tenantId,email).all()).results||[],read=new Set(seen.map(row=>row.source_key)),messages=[];
 for(const event of events){
  const metadata=parse(event.metadata_json,{});
  if(event.action==='activity_comment'&&(metadata.mentions||[]).includes(email)){
   const row=rowById.get(event.entity_id);if(activityVisible(scope.user,row,scope.state))messages.push({key:'mention:'+event.id,kind:'mention',assignmentId:row.id,title:row.title||row.name||row.id,actor:event.actor_email,at:event.created_at,text:metadata.text,read:read.has('mention:'+event.id),channel:'in_app'});
  }
  if(event.action!=='state_saved')continue;
  for(const rule of rules){
   if(event.id<=rule.min_audit_id)continue;
   const row=rowById.get(rule.assignment_id);if(!activityVisible(scope.user,row,scope.state))continue;
   const changes=notificationChanges(metadata.changes,rule.assignment_id,rule.field);if(!changes.length)continue;
   const key='change:'+row.id+':'+rule.field+':'+event.id;
   if(messages.some(message=>message.key===key))continue;
   messages.push({key,kind:'change',assignmentId:row.id,title:row.title||row.name||row.id,actor:event.actor_email,at:event.created_at,field:rule.field,changedFields:[...new Set(changes.map(change=>change.path.split('.').at(-1)))],read:read.has(key),channel:'in_app'});
  }
 }
 return messages.sort((a,b)=>b.at.localeCompare(a.at)||a.key.localeCompare(b.key)).slice(0,100);
}
export const parseNotificationJson=parse;
