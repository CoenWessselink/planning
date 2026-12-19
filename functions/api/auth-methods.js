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

// Only a standalone entry can leave the protected app handoff. Access owns
// the signed continuation for invitations, checkout and other deep links.
function standaloneCodeUrl(request, env, loginUrl) {
  const enabled = env?.CWS_SIGN_IN_CODE_ENABLED;
  if (!loginUrl || (enabled !== true && enabled !== 'true')) return null;
  const query = new URL(request.url).searchParams;
  if (query.getAll('next').length !== 1 || query.get('next') !== '/app/' ||
      [...query.keys()].some(key => key !== 'next' && key !== 'lang')) return null;
  return 'https://account.cws-planning.com/account/code?lang=en&product=planning';
}

export async function onRequestGet(context) {
  try {
    const methods = configuredLoginMethods(context.env?.CWS_ACCESS_LOGIN_METHODS);
    const loginUrl = loginDestination(context.request, context.env);
    const signInCodeUrl = standaloneCodeUrl(context.request, context.env, loginUrl);
    if (signInCodeUrl && !methods.some(method => method.type === 'onetimepin')) {
      methods.push({type:'onetimepin', ...METHODS.onetimepin});
    }
    return json({
      ok: true,
      provider: 'cloudflare-access',
      ...(context.env?.CWS_PUBLIC_URL==='https://www.cws-planning.com' &&
          context.env?.CWS_APP_URL==='https://planning-cop.pages.dev' ? {sessionCheck:true} : {}),
      selection: 'cloudflare-access',
      loginUrl,
      ...(signInCodeUrl ? {signInCodeUrl} : {}),
      // This also applies inside a signed handoff, where we never supply
      // an account shortcut or send the return URL to the identity site.
      ...(loginUrl && methods.some(m => m.type === 'cws-password') &&
          [true, 'true'].includes(context.env?.CWS_SIGN_IN_CODE_ENABLED) ? {cwsCodeEnabled:true} : {}),
      methods,
      methodsConfigured: methods.length > 0,
      available: Boolean(loginUrl)
    });
  } catch (error) { return errorResponse(error); }
}

export function onRequestOptions() { return optionsResponse('GET,OPTIONS'); }
export function onRequest() { return json({ ok: false, error: 'Method not allowed.' }, 405, { Allow: 'GET,OPTIONS' }); }
