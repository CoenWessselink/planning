// The root project still owns every task. A parent link grants no access to
// the workspace, the original invitation or a different branch of this tree.
import {httpError} from './_shared.js';
import {allowed,closed,refresh,settingsOf,sourceGate,statusOf,invalid,stale,currentInvite,commit,missing} from './_chain.js';

export function partnerName(row){
  return [row.external_company,row.display_name].find(s=>s&&!s.includes('@'))||'Partner';
}

export function inheritedSettings(parent,body){
  const {permissions,mailActions,respondBy}=settingsOf(parent);
  if(!permissions.reshare)throw httpError('Verder delen is niet toegestaan.',403,'CHAIN_FORBIDDEN');
  const rights=body.permissions??{};
  if(typeof rights!=='object'||Array.isArray(rights)||
    Object.entries(rights).some(([k,v])=>k!=='reshare'||typeof v!=='boolean')||
    ['expiresAt','contextTaskIds','message','respondBy','mailActions','projectId','parentId'].some(k=>Object.hasOwn(body,k)))invalid();
  const ids=new Set(JSON.parse(parent.tasks_json).filter(t=>!t.unavailable).map(t=>t.id));
  if(!Array.isArray(body.taskIds)||body.taskIds.some(id=>!ids.has(id)))invalid();
  return {permissions:{...permissions,reshare:rights.reshare===true},mailActions,respondBy,contextTaskIds:[],message:''};
}

export function narrows(previous,next,oldEnd,newEnd){
  return Object.keys(previous.permissions).some(key=>previous.permissions[key]&&!next.permissions[key])||
    previous.mailActions&&!next.mailActions||!!newEnd&&(!oldEnd||newEnd<oldEnd);
}

// Use one recursive set inside the write batch. Descendants created after a
// manager opened the page are covered too. Never traverse another project.
const subtree=`WITH RECURSIVE branch(id) AS (
  SELECT id FROM cws_chain WHERE id=? AND company_id=? AND project_id=?
  UNION SELECT c.id FROM cws_chain c JOIN branch b ON b.id=c.parent_id
    WHERE c.company_id=? AND c.project_id=?
)`;
const branchArgs=r=>[r.id,r.company_id,r.project_id,r.company_id,r.project_id];

export function revokeBranch(db,row,ts,author,includeSelf=true){
  const where='id IN (SELECT id FROM branch) AND revoked_at IS NULL'+(includeSelf?'':' AND id<>?');
  const args=includeSelf?[]:[row.id];
  const event=JSON.stringify([{action:'revoke',status:'revoked',at:ts,...author}]);
  return [
    db.prepare(`${subtree} INSERT INTO cws_chain_events(invite_id,revision,events_json)
      SELECT id,revision+1,? FROM cws_chain WHERE ${where}`).bind(...branchArgs(row),event,...args),
    db.prepare(`${subtree} UPDATE cws_chain SET revoked_at=?,revision=revision+1,remind_at=NULL,
      changed_at=NULL,changed_revision=NULL WHERE ${where}`).bind(...branchArgs(row),ts,...args)
  ];
}

export async function revokeChild(db,parent,body,gates,ts){
  const row=await db.prepare(`SELECT * FROM cws_chain WHERE id=? AND parent_id=? AND company_id=? AND project_id=?`)
    .bind(body.childId,parent.id,parent.company_id,parent.project_id).first();
  if(!row)missing();
  if(closed(row)||row.revision!==body.childRevision)stale();
  const author={actor:parent.email,actorName:parent.display_name,actorCompany:parent.external_company,actorRole:'guest'};
  await commit(db,[...gates,currentInvite(row)],revokeBranch(db,row,ts,author));
}

// A guest only needs status and task labels for their branch. No contact
// addresses, comments, histories, proposals, import data or contextual tasks.
export async function guestBranch(db,row,source){
  const {results}=await db.prepare(`${subtree} SELECT i.* FROM cws_chain i JOIN branch b ON i.id=b.id
    WHERE i.id<>? AND i.revoked_at IS NULL AND (i.expires_at IS NULL OR julianday(i.expires_at)>julianday('now'))
    ORDER BY i.created_at,i.id`).bind(...branchArgs(row),row.id).all();
  const children=[];
  for(let child of results){
    if(!await allowed(db,sourceGate(child)))continue;
    child=await refresh(db,{...child,company_name:row.company_name},source);
    const tasks=JSON.parse(child.tasks_json).map(({id,title,status})=>({id,title,status}));
    children.push({id:child.id,parentId:child.parent_id,revision:child.revision,
      externalCompany:child.external_company.includes('@')?'':child.external_company,
      displayName:child.display_name.includes('@')?'':child.display_name,
      taskCount:tasks.length,status:statusOf(tasks),tasks});
  }
  return children;
}
