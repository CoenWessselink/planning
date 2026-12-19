import {productMailShell,productTextMail} from './_product_mail.js';
import {safeAppPath} from './_navigation.js';
export const planningMail=(title,body)=>productMailShell('planning',title,body);
export const plainPlanningMail=(title,text)=>productTextMail('planning',title,text);

export function companySetupUrl(publicOrigin,companyId,lang) {
  const login = new URL('/inloggen/',publicOrigin);
  const next = '/beheer/?' + new URLSearchParams({tab:'instellingen',expectedCompany:companyId,lang});
  if (['https://www.cws-planning.com','https://www.cws-planning.nl'].includes(login.origin)) {
    login.hash = 'cws-open?' + new URLSearchParams({next});
  } else {
    login.searchParams.set('next',next);
    login.searchParams.set('lang',lang);
  }
  return login.href;
}

export function customerMailUrl(raw) {
  const url = new URL(raw);
  const production = ['https://planning-cop.pages.dev','https://app.cws-planning.com','https://app.cws-planning.nl'].includes(url.origin);
  // Preview/test links stay in their own environment. The fragment keeps the
  // recipient's invitation/revision identifiers out of public HTTP requests.
  const path = url.pathname + url.search + url.hash;
  if(url.origin==='https://planning-cop.pages.dev')url.hostname='app.cws-planning.com';
  if (!production || url.username || url.password || safeAppPath(path, '') !== path) return url.href;
  const chooser = new URL('/inloggen/', 'https://www.cws-planning.com');
  chooser.hash = 'cws-open?' + new URLSearchParams({next:path});
  return chooser.href;
}
