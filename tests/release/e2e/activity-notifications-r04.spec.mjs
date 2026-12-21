import {test,expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';
async function openMobileInbox(page){
 await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
 await page.locator('#mobileTop [data-mobile-action=navigation]').click();
 await page.locator('#mobileSheet [data-mobile-action=alerts]').click();
}
const owner='notification-owner@cws.test',reader='notification-reader@cws.test';
const scoped=(baseURL,email,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
for(const labels of [
 {lang:'nl',mention:'Deelnemer noemen',event:'Gebeurtenis / kolom',recipients:'Ontvangers',save:'Regel opslaan',saved:'Meldinginstellingen opgeslagen.',disable:'Uitschakelen',mentioned:'Je bent genoemd',hours:'Uren gewijzigd',channel:'Kanaal: melding in CWS',mark:'Als gelezen markeren',read:'Gelezen',open:'Taak openen',close:'Sluiten'},
 {lang:'en',mention:'Mention a participant',event:'Event / column',recipients:'Recipients',save:'Save rule',saved:'Notification settings saved.',disable:'Disable',mentioned:'You were mentioned',hours:'Hours changed',channel:'Channel: notification in CWS',mark:'Mark as read',read:'Read',open:'Open task',close:'Close'},
 {lang:'de',mention:'Teilnehmer erwähnen',event:'Ereignis / Spalte',recipients:'Empfänger',save:'Regel speichern',saved:'Meldungseinstellungen gespeichert.',disable:'Deaktivieren',mentioned:'Sie wurden erwähnt',hours:'Stunden geändert',channel:'Kanal: Meldung in CWS',mark:'Als gelesen markieren',read:'Gelesen',open:'Aufgabe öffnen',close:'Schließen'}
])test('chosen participant in '+labels.lang+' sees one mention and one hours event in the real inbox, can read and open the task, with no edit rights',async({page,context,request,browser,baseURL},info)=>{
 await page.setViewportSize({width:1440,height:1100});
 const created=await request.post('/api/platform',{headers:scoped(baseURL,'local-admin@cws.test'),data:{name:'In-app notices '+crypto.randomUUID(),ownerEmail:owner,status:'active'}});expect(created.status(),await created.text()).toBe(201);const id=(await created.json()).company.id;
 const before=await request.get('/api/state?payload=raw-state',{headers:scoped(baseURL,owner,id)});
 const seeded=await request.put('/api/state',{headers:scoped(baseURL,owner,id),data:{state:dayPlanningB0(),baseVersion:Number(before.headers()['x-cws-version'])}});expect(seeded.ok(),await seeded.text()).toBe(true);
 const member=await request.put('/api/users',{headers:scoped(baseURL,owner,id),data:{email:reader,displayName:'Gekozen deelnemer',role:'viewer'}});expect(member.ok(),await member.text()).toBe(true);
 await context.setExtraHTTPHeaders({'X-CWS-Local-User-Email':owner});expect((await context.request.post('/api/companies',{headers:scoped(baseURL,owner),data:{action:'select',companyId:id}})).ok()).toBe(true);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/index.html?app=capaciteit-dagplanning&lang='+labels.lang);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const frame=page.frameLocator('#appFrame');await expect(frame.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
 await frame.locator('.dp-block[data-assignment-id="N03"]').last().dblclick();const drawer=frame.getByTestId('dp-assignment-dialog');await drawer.locator('[data-activity-tab=comments]').click();
 await drawer.getByRole('listbox',{name:labels.mention,exact:true}).selectOption(reader);await drawer.locator('[data-activity-comment-input]').fill('Controleer de maatvoering vóór montage.');await drawer.locator('[data-activity-comment-post]').click();await expect(drawer.locator('[data-activity-comments]')).toContainText('@'+reader);
 await expect(drawer.getByRole('listbox',{name:labels.mention,exact:true})).toHaveValues([]);
 await drawer.locator('[data-activity-comment-input]').fill('Tweede reactie zonder gerichte vermelding.');
 await drawer.locator('[data-activity-comment-post]').click();
 await expect(drawer.locator('[data-activity-comments]')).toContainText('Tweede reactie zonder gerichte vermelding.');
 await expect(drawer.locator('[data-activity-comments]').getByText('@'+reader,{exact:true})).toHaveCount(1);
 await drawer.getByRole('combobox',{name:labels.event,exact:true}).selectOption('hours');await drawer.getByRole('listbox',{name:labels.recipients,exact:true}).selectOption(reader);await drawer.getByRole('button',{name:labels.save,exact:true}).click();await expect(drawer.locator('[data-activity-notifications]')).toContainText(labels.saved);await expect(drawer.getByRole('button',{name:labels.disable,exact:true})).toHaveCount(1);
 await drawer.locator('[data-activity-tab=general]').click();await drawer.locator('[name=hours]').fill('2');await drawer.getByTestId('dp-save').click();await expect(drawer).toHaveCount(0);
 const recipient=await browser.newContext({viewport:{width:390,height:844},extraHTTPHeaders:{'X-CWS-Local-User-Email':reader}});
 try{
  expect((await recipient.request.post(baseURL+'/api/companies',{headers:scoped(baseURL,reader),data:{action:'select',companyId:id}})).ok()).toBe(true);const inboxPage=await recipient.newPage();inboxPage.on('pageerror',error=>errors.push(error.message));
  await inboxPage.goto(baseURL+'/index.html?app=capaciteit-dagplanning&lang='+labels.lang);await expect(inboxPage.locator('body')).toHaveAttribute('data-cws-ready','true');await openMobileInbox(inboxPage);const inbox=inboxPage.locator('[data-task-notification-inbox]');await expect(inbox.locator('article')).toHaveCount(2);await expect(inbox).toContainText(labels.mentioned);await expect(inbox).toContainText(labels.hours);await expect(inbox).toContainText(labels.channel);
  await inbox.getByRole('button',{name:labels.mark,exact:true}).first().click();await expect(inbox.getByText(labels.read,{exact:true})).toHaveCount(1);
  await info.attach('mobile-task-notifications',{body:await inboxPage.screenshot({path:info.outputPath('mobile-task-notifications-'+labels.lang+'.png')}),contentType:'image/png'});
  await inbox.getByRole('button',{name:labels.open,exact:true}).first().click();const recipientFrame=inboxPage.frameLocator('#appFrame'),details=recipientFrame.getByTestId('dp-assignment-dialog');await expect(details).toBeVisible();await expect(details.getByTestId('dp-save')).toHaveCount(0);await details.locator('[data-activity-tab=comments]').click();await expect(details.locator('[data-activity-comment-post]')).toHaveCount(0);await expect(details.locator('[data-activity-comments]')).toContainText('Controleer de maatvoering');await details.getByRole('button',{name:labels.close,exact:true}).click();
  await openMobileInbox(inboxPage);await expect(inbox.locator('article')).toHaveCount(2);await expect(inbox.getByText(labels.read,{exact:true})).toHaveCount(1);expect(errors).toEqual([]);
 }finally{await recipient.close();}
});
