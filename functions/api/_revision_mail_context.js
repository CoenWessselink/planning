/* Only the already-authorized publication supplies mail context. Never read a
 * different tenant's project with a coincidentally equal project ID. */
import {readActiveState} from './_state_storage.js';
const field=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,500):'';
export async function revisionMailContext(db,dispatch,{board=false,available}){
  const info=board?await db.prepare(`SELECT v.name AS title,c.name AS company_name,m.display_name,r.sequence,
      json_extract(v.document_json,'$.capture.stateVersion') AS source_version
    FROM cws_planboard_deliveries d JOIN cws_planboard_revisions r USING(company_id,board_id,sequence)
    JOIN cws_planboard_versions v ON v.company_id=r.company_id AND v.board_id=r.board_id AND v.version=r.board_version
    JOIN cws_companies c ON c.id=d.company_id LEFT JOIN cws_memberships m ON m.company_id=d.company_id AND m.email=d.actor
    WHERE d.id=? AND ${available}`).bind(dispatch.id).first():
    await db.prepare(`SELECT f.project_label AS title,c.name AS company_name,m.display_name,r.sequence_no AS sequence
    FROM cws_revision_dispatch d JOIN app_revisions r ON r.tenant_id=d.company_id AND r.project_id=d.project_id AND r.revision_id=d.revision_id
    JOIN cws_companies c ON c.id=d.company_id LEFT JOIN cws_memberships m ON m.company_id=d.company_id AND m.email=d.actor
    LEFT JOIN cws_files f ON f.id=r.pdf_file_id AND f.company_id=d.company_id AND f.project_id=d.project_id
    WHERE d.id=? AND ${available}`).bind(dispatch.id).first();
  if(!info)return null;
  let title=field(info.title);
  if(!board&&!title){
    const active=await readActiveState({prepare:db.prepare.bind(db),cwsTenantId:dispatch.company_id},{recover:false});
    title=field(active.state?.projects?.byId?.[dispatch.project_id]?.name)||field(dispatch.project_id);
  }
  const actor=field(dispatch.actor),name=field(info.display_name),sender=name&&name!==actor?name+' ('+actor+')':actor;
  return {kind:board?'board':'project',title,company:field(info.company_name),sender,
    revision:'R'+String(info.sequence).padStart(2,'0'),...(Number.isSafeInteger(info.source_version)&&info.source_version>0?{sourceVersion:info.source_version}:{})};
}
