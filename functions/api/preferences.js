import {assertSameOrigin, errorResponse, httpError, json, optionsResponse} from './_shared.js';
import {requireCompanyContext} from './_tenancy.js';
import {readJsonBody} from './_validation.js';

function invalid() { throw httpError('Ongeldige scherminstellingen.', 400, 'PREFERENCES_INVALID'); }
function conflict() { throw httpError('De scherminstellingen zijn gewijzigd.', 409, 'VERSION_CONFLICT'); }

const SCREEN = /^[a-z][a-z0-9-]{0,63}$/;
const KEYS = new Set([
  'lastProjectId', 'departmentId', 'columns', 'widths', 'order', 'filters',
  'sort', 'zoom', 'splitters', 'ganttPosition', 'boardLayout', 'favorites',
  'templates', 'language', 'printSettings',
]);

function safeValue(value, depth = 0) {
  if (depth > 16) return false;
  if (value === null || typeof value !== 'object') return true;
  return Object.entries(value).every(([key, child]) =>
    !['__proto__', 'prototype', 'constructor'].includes(key) && safeValue(child, depth + 1));
}

async function preferences(db, company, email, screen, input) {
  if (!screen || !SCREEN.test(screen)) invalid();
  const key = [company, email, screen];
  if (input === undefined) {
    const row = await db.prepare(
      'SELECT version, settings_json FROM cws_screen_preferences WHERE company_id=? AND user_email=? AND screen=?'
    ).bind(...key).first();
    return {screen, version: row?.version ?? 0, settings: row ? JSON.parse(row.settings_json) : {}};
  }
  if (!input || Object.keys(input).some(k => !['version', 'settings'].includes(k))) invalid();
  const {version, settings} = input;
  if (!Number.isSafeInteger(version) || version < 0 ||
      !settings || Array.isArray(settings) || typeof settings !== 'object' ||
      !Object.keys(settings).every(k => KEYS.has(k)) || !safeValue(settings)) invalid();
  const value = JSON.stringify(settings);
  // A reset writes an empty document and advances the version, preventing stale resurrections.
  const result = version === 0
    ? await db.prepare(`INSERT INTO cws_screen_preferences(company_id,user_email,screen,version,settings_json)
                       VALUES(?,?,?,1,?) ON CONFLICT(company_id,user_email,screen) DO NOTHING`)
        .bind(...key, value).run()
    : await db.prepare(`UPDATE cws_screen_preferences SET version=version+1,settings_json=?
                       WHERE company_id=? AND user_email=? AND screen=? AND version=?`)
        .bind(value, ...key, version).run();
  if (result.meta.changes !== 1) conflict();
  return {screen, version: version + 1, settings};
}

export async function onRequest(context) {
  try {
    const {request} = context;
    if (request.method === 'OPTIONS') return optionsResponse('GET,PUT,OPTIONS', request);
    if (!['GET', 'PUT'].includes(request.method)) return json({ok:false}, 405, {Allow:'GET,PUT,OPTIONS'});
    const writing = request.method === 'PUT';
    if (writing) assertSameOrigin(request, context.env);
    const {db, tenantId, identity, supportSession} = await requireCompanyContext(context, {requireExpectedCompany:writing});
    if (supportSession) throw httpError('Persoonlijke instellingen vereisen een eigen account.', 403, 'PERSONAL_ACCOUNT_REQUIRED');
    const screen = new URL(request.url).searchParams.get('screen');
    const input = writing ? await readJsonBody(request, 65536) : undefined;
    return json({ok:true, ...await preferences(db, tenantId, identity.email, screen, input)});
  } catch (error) { return errorResponse(error); }
}
