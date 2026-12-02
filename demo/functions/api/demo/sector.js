import {demoError, isDemoSector} from '../../_demo_core.js';
import {assertDemoOrigin, demoDatabase, demoErrorResponse, demoJson, demoSessionResponse, readDemoJson, requireDemoSession} from '../../_gateway.js';

export async function onRequestPost(context) {
  try {
    assertDemoOrigin(context);
    const session = await requireDemoSession(context);
    const body = await readDemoJson(context.request, 1024);
    if (!isDemoSector(body.sector)) throw demoError('Kies Staalbouwer, Aannemer of Projectontwikkelaar.', 400, 'DEMO_SECTOR_INVALID');
    const now = Math.floor(Date.now() / 1000);
    const row = await demoDatabase(context).prepare('UPDATE demo_sessions SET selected_sector=?,updated_at=? WHERE id=? AND expires_at>? RETURNING id,selected_sector,expires_at')
      .bind(body.sector, now, session.id, now).first();
    if (!row) throw demoError('Je demosessie is verlopen. Vraag de demo opnieuw aan.', 401, 'DEMO_SESSION_REQUIRED');
    return demoSessionResponse(row);
  } catch (error) { return demoErrorResponse(error); }
}
export function onRequest() { return demoJson({ok: false, error: 'Method not allowed.'}, 405, {Allow: 'POST'}); }
