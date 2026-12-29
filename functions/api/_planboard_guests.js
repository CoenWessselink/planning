import {PLANBOARD_PACKAGE_SQL} from './_module_scope.js';
import {httpError, normalizeEmail} from './_validation.js';
import {json} from './_shared.js';

const missing = () => httpError('Planbord niet gevonden.',404,'BOARD_NOT_FOUND');
const denied = () => httpError('U heeft alleen leesrechten voor het gedeelde planbord.',403,'BOARD_READ_ONLY');

function requireBoardAdmin(scope) {
  if(scope.supportSession || scope.user.accessScope!=='company' || scope.user.role!=='admin')
    throw httpError('Alleen een bedrijfsbeheerder mag dit bord delen.',403,'ADMIN_REQUIRED');
}

// Recheck the actor and subscription in the statement changing the grant.
const adminGate = `EXISTS(SELECT 1 FROM cws_memberships m JOIN cws_companies c ON c.id=m.company_id
  WHERE m.company_id=? AND m.email=? COLLATE NOCASE AND m.active=1 AND m.access_scope='company' AND m.role='admin'
    AND c.status='active' AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
    AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
      (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
    AND ${PLANBOARD_PACKAGE_SQL})`;

export async function listBoardGuests(scope,id) {
  requireBoardAdmin(scope);
  const {db,tenantId}=scope;
  if(!await db.prepare('SELECT 1 FROM cws_planboard_versions WHERE company_id=? AND board_id=? AND version=1').bind(tenantId,id).first())
    throw missing();
  const members=await db.prepare('SELECT s.email FROM cws_planboard_guest_views s JOIN cws_eligible_planboard_guests g ON g.company_id=s.company_id AND g.email=s.email WHERE s.company_id=? AND s.board_id=? ORDER BY s.email').bind(tenantId,id).all();
  const eligible=await db.prepare('SELECT email FROM cws_eligible_planboard_guests WHERE company_id=? ORDER BY email').bind(tenantId).all();
  return json({ok:true,members:members.results,eligible:eligible.results});
}

export async function changeBoardGuest(scope,id,action,value) {
  requireBoardAdmin(scope);
  const {db,tenantId,identity:{email:actor}}=scope;
  const email=normalizeEmail(value);
  const grant=action==='grant-view';
  const mutation=grant
    ? db.prepare(`INSERT INTO cws_planboard_guest_views(company_id,board_id,email,granted_by)
        SELECT v.company_id,v.board_id,g.email,? FROM cws_planboard_versions v
        JOIN cws_eligible_planboard_guests g ON g.company_id=v.company_id AND g.email=? COLLATE NOCASE
        WHERE v.company_id=? AND v.board_id=? AND v.version=1 AND ${adminGate}
        ON CONFLICT(company_id,board_id,email) DO NOTHING`)
      .bind(actor,email,tenantId,id,tenantId,actor)
    : db.prepare(`DELETE FROM cws_planboard_guest_views WHERE company_id=? AND board_id=? AND email=? AND ${adminGate}`)
      .bind(tenantId,id,email,tenantId,actor);
  const audit=db.prepare(`INSERT INTO audit_log(tenant_id,actor_email,action,entity_type,entity_id,metadata_json)
    SELECT ?,?,?,'planboard',?,? WHERE changes()>0`).bind(tenantId,actor,
      grant?'planboard_guest_granted':'planboard_guest_revoked',id,JSON.stringify({targetEmail:email}));
  const [result]=await db.batch([mutation,audit]);
  if(grant&&!result.meta.changes) {
    // An already-active grant is an idempotent retry.
    const exists=await db.prepare(`SELECT 1 FROM cws_planboard_guest_views s
      JOIN cws_eligible_planboard_guests g ON g.company_id=s.company_id AND g.email=s.email
      WHERE s.company_id=? AND s.board_id=? AND s.email=? AND ${adminGate}`)
      .bind(tenantId,id,email,tenantId,actor).first();
    if(!exists)throw httpError('Planbord of actieve projectgast niet beschikbaar.',409,'BOARD_GUEST_UNAVAILABLE');
  }
  return json({ok:true});
}

export async function readGuestBoards(scope,query,id) {
  if(query.has('history') || query.has('version') || query.has('members')) throw denied();
  const {db,tenantId}=scope,email=scope.supportSession?.target_email||scope.identity.email;
  // Keep the grant check and data read in the same SQLite snapshot, also for
  // a direct URL or an already open secondary pane after access was revoked.
  const columns='v.board_id AS boardId,v.name,v.version,v.locked,v.created_at AS updatedAt';
  const sql=`SELECT ${columns}${id?',v.document_json':''}
    FROM cws_planboard_guest_views s JOIN cws_eligible_planboard_guests g
      ON g.company_id=s.company_id AND g.email=s.email
    JOIN cws_planboard_versions v ON v.company_id=s.company_id AND v.board_id=s.board_id
    WHERE s.company_id=? AND s.email=? AND EXISTS(SELECT 1 FROM cws_companies c WHERE c.id=s.company_id AND ${PLANBOARD_PACKAGE_SQL}) ${id?'AND s.board_id=?':''}
      AND v.version=(SELECT max(last.version) FROM cws_planboard_versions last
        WHERE last.company_id=s.company_id AND last.board_id=s.board_id)
    ORDER BY v.name,v.board_id`;
  const statement=db.prepare(sql).bind(tenantId,email,...(id?[id]:[]));
  if(!id) {
    const {results}=await statement.all();
    return json({ok:true,boards:results.map(row=>({...row,locked:Boolean(row.locked)}))});
  }
  const row=await statement.first();
  if(!row) throw missing();
  const {document_json,...metadata}=row;
  return json({ok:true,board:{...metadata,locked:Boolean(row.locked),document:JSON.parse(document_json),canUndo:false,canRedo:false}});
}
