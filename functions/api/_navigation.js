// Navigation metadata never authorizes a user or selects a company. Every
// destination still passes through Access and the normal tenant checks.
export const SUPPORTED_LANGUAGES = Object.freeze(['nl', 'de', 'en']);
export function language(value, fallback = 'nl') {
  return SUPPORTED_LANGUAGES.includes(value) ? value : fallback;
}
export function requestLanguage(request) {
  const url = new URL(request.url);
  const explicit = url.searchParams.get('lang');
  if (SUPPORTED_LANGUAGES.includes(explicit)) return explicit;
  const saved = /(?:^|;\s*)cws_language=(nl|de|en)(?:;|$)/.exec(request.headers.get('Cookie') || '')?.[1];
  return language(saved);
}
export function safeAppPath(value, fallback = '/beheer/') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return fallback;
  // Reject encoded path separators and traversal before URL normalization.
  // Encoded values in a legitimate query (for example an invitation) remain
  // data and must not accidentally discard the customer's return route.
  const rawPath = value.split(/[?#]/, 1)[0];
  if (/%(?:2f|5c|25|2e)/i.test(rawPath) || rawPath.split('/').some(part => part === '.' || part === '..')) return fallback;
  try {
    const url = new URL(value, 'https://navigation.invalid');
    if (url.origin !== 'https://navigation.invalid' || !/^\/(?:app|beheer|uitnodiging|betalen|revisie|planning-delen|ketenplanning|materiaalplanning)(?:\/|$)/.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}
