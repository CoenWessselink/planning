import {productMailShell,productTextMail} from './_product_mail.js';
export const planningMail=(title,body)=>productMailShell('planning',title,body);
export const plainPlanningMail=(title,text)=>productTextMail('planning',title,text);

export function customerMailUrl(raw) {
  // This is the previous production app host. Preview and test origins retain
  // their own destination and can never send the user to a production tenant.
  const url = new URL(raw);
  if (url.origin === 'https://planning-cop.pages.dev') url.hostname = 'app.cws-planning.com';
  return url.href;
}
