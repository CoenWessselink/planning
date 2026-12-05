import { errorResponse, json, optionsResponse } from './_shared.js';
import { isLocalRequest } from './_auth.js';
import { safeAppPath, requestLanguage } from './_navigation.js';

const METHODS = Object.freeze({
  onetimepin: { label: 'E-mailcode', icon: 'mail' },
  google: { label: 'Google', icon: 'google' },
  'google-apps': { label: 'Google Workspace', icon: 'google' },
  azureAD: { label: 'Microsoft', icon: 'microsoft' },
  oidc: { label: 'Bedrijfsaccount', icon: 'building' },
  saml: { label: 'Bedrijfsaccount', icon: 'building' },
  passkeys: { label: 'Passkey', icon: 'key' }
});

// This list is presentation metadata, never an authorization policy. Configure
// only methods that have been tested and enabled in the actual Access app.
export function configuredLoginMethods(value) {
  if (!value) return [];
  let entries;
  try { entries = typeof value === 'string' ? JSON.parse(value) : value; }
  catch (_) { return []; }
  if (!Array.isArray(entries)) return [];
  const methods = [];
  const seen = new Set();
  for (const entry of entries.slice(0, 12)) {
    if (!entry || entry.enabled !== true || !Object.hasOwn(METHODS, entry.type)) continue;
    const password = entry.type === 'oidc' && entry.purpose === 'cws-password';
    const type = password ? 'cws-password' : entry.type;
    const defaults = password ? { label: 'CWS-wachtwoord', icon: 'lock' } : METHODS[type];
    const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, 64) : defaults.label;
    if (!label || /[<>\u0000-\u001f]/.test(label) || seen.has(type + ':' + label)) continue;
    seen.add(type + ':' + label);
    methods.push({ type, label, icon: defaults.icon });
  }
  return methods;
}

export function loginDestination(request, env = {}) {
  const local = isLocalRequest(request) && String(env.CWS_LOCAL_AUTH_BYPASS).toLowerCase() === 'true';
  const raw = env.CWS_APP_URL || (local ? new URL(request.url).origin : '');
  let app;
  try { app = new URL(raw); } catch (_) { return null; }
  if ((app.protocol !== 'https:' && !(local && app.protocol === 'http:' && isLocalRequest(new Request(app))))
    || app.username || app.password || app.search || app.hash || app.pathname !== '/') return null;

  const query = new URL(request.url).searchParams;
  const target = new URL(safeAppPath(query.get('next') || '/beheer/'), app.origin);
  if (query.has('lang') || requestLanguage(request) !== 'nl') target.searchParams.set('lang', requestLanguage(request));
  return target.href;
}

export async function onRequestGet(context) {
  try {
    const methods = configuredLoginMethods(context.env?.CWS_ACCESS_LOGIN_METHODS);
    const loginUrl = loginDestination(context.request, context.env);
    return json({
      ok: true,
      provider: 'cloudflare-access',
      selection: 'cloudflare-access',
      loginUrl,
      methods,
      methodsConfigured: methods.length > 0,
      available: Boolean(loginUrl)
    });
  } catch (error) { return errorResponse(error); }
}

export function onRequestOptions() { return optionsResponse('GET,OPTIONS'); }
export function onRequest() { return json({ ok: false, error: 'Method not allowed.' }, 405, { Allow: 'GET,OPTIONS' }); }
