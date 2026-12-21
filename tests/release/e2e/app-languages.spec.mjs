import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

function fixture(language){
 const state=JSON.parse(DEFAULT_STATE_JSON),department={id:'LANG-D',name:'Afdeling',code:'LANG',active:true};
 state.settings.tables.departments=[department];state.departments={order:[department.id],byId:{[department.id]:department}};
 state.settings.tables.employees=[{id:'LANG-E',name:'Uren',email:'local-admin@cws.test',dept:department.id,active:true,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0}];
 state.resources={order:['LANG-E'],byId:{'LANG-E':{...state.settings.tables.employees[0]}}};
 state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
 if(language)state.settings.preferences={...(state.settings.preferences||{}),language};
 state.projects={order:['LANG-P'],byId:{'LANG-P':{id:'LANG-P',nr:'LANG-001',name:'Opslaan',client:'Projecten',status:'Ingepland',start:'01-12-2026',needHours:16,deptHours:{'LANG-D':16}}},deptHours:[{projectId:'LANG-P',deptId:'LANG-D',hours:16}]};
 state.ganttV2={byProject:{'LANG-P':{rows:[{id:'LANG-F',type:'summary',name:'Kalender',level:0,department:'LANG-D'},{id:'LANG-T',type:'task',name:'Projecten',department:'LANG-D',parent:'LANG-F',level:1,progress:25,hours:16,manualHours:16,hoursMode:'manual',duration:2,colorKey:'c1'}],sched:{'LANG-T':{start:'2026-12-01',end:'2026-12-02',explicitRange:true,workdays:2}},revisions:[]}},ui:{projectId:'LANG-P'}};
 state.ui.week={year:2026,week:49};state.ui.departmentPlanningDate='2026-12-01';state.ui.lastTab='Alle';state.ui.activeProjectId='LANG-P';
 return state;
}
async function seed(request,baseURL,language){
 const headers={'X-CWS-Local-User-Email':'local-admin@cws.test',Origin:new URL(baseURL).origin},old=await request.get('/api/state?payload=raw-state',{headers});expect(old.ok()).toBe(true);const baseVersion=Number(old.headers()['x-cws-version']||0);
 const result=await request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state:fixture(language)}});expect(result.ok(),await result.text()).toBe(true);
}
async function open(page,lang='nl',app='projecten'){
 await page.goto('/index.html?app='+app+(lang?'&lang='+lang:''),{waitUntil:'domcontentloaded'});await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);return page.frameLocator('#appFrame');
}
const businessSnapshot=()=>{const s=CWS.getState();return JSON.stringify({projects:s.projects,gantt:s.ganttV2,tables:s.settings.tables,assignments:s.planningAssignments,allocations:s.allocations,roles:s.roles});};
test.beforeEach(async({request,baseURL})=>seed(request,baseURL));

for(const language of ['nl','de','en'])test(`all Planning modules retain ${language}, customer data and canonical values`,async({page},testInfo)=>{
 test.setTimeout(180000);await page.setViewportSize({width:1440,height:960});const errors=[];page.on('pageerror',error=>errors.push(error.stack||error.message));const f=await open(page,language);
 await expect(page.locator('html')).toHaveAttribute('lang',language);await expect(page.locator('[data-cws-language]')).toHaveValue(language);
 await expect(page.locator('#moduleTitle')).toHaveText({nl:'Projecten',de:'Projekte',en:'Projects'}[language]);await expect(f.locator('#rows')).toContainText('Opslaan');await expect(f.locator('#rows')).toContainText('Projecten');
 expect(await f.locator('#rows .select-badge option').evaluateAll(nodes=>nodes.map(n=>n.value))).toEqual(['In te plannen','Ingepland','Gereed']);
 const before=await page.evaluate(businessSnapshot),apps=await page.evaluate(()=>Object.keys(Router.appFrames)),coverage=[];
 for(const app of apps){await page.evaluate(app=>Router.loadApp(app),app);await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app',app);const frame=page.frames().find(frame=>frame.parentFrame());await frame.waitForTimeout(80);await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('lang',language);coverage.push({app,language:await frame.evaluate(()=>CWSLocale.get()),missing:await frame.evaluate(()=>CWSLocale.missing())});}
 expect(await page.evaluate(businessSnapshot)).toBe(before);expect(errors).toEqual([]);expect(coverage.filter(item=>item.language!==language||item.missing.length)).toEqual([]);await testInfo.attach('language-coverage',{body:JSON.stringify(coverage,null,2),contentType:'application/json'});
});

test('mobile selector reloads the active module safely and persists language without changing project data',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await open(page,'en','capaciteit');const before=await page.evaluate(businessSnapshot),selector=page.locator('#mobileSheet select');
 await expect(page.locator('html')).toHaveAttribute('data-mobile-mode','view');
 await page.locator('#mobileTop [data-mobile-action=navigation]').click();
 await expect(selector).toBeVisible();await expect(selector).toHaveValue('en');const box=await page.locator('#mobileSheet label:has(select)').boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);expect(box.height).toBeGreaterThanOrEqual(40);
 await selector.selectOption('de');await expect(page).toHaveURL(/lang=de/);await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','capaciteit');await expect(page.frameLocator('#appFrame').locator('html')).toHaveAttribute('lang','de');expect(await page.evaluate(businessSnapshot)).toBe(before);
 await page.locator('#mobileTop [data-mobile-action=navigation]').click();await page.locator('#mobileSheet [data-mobile-action=help]').click();await expect(page.locator('.cws-modal')).toContainText('Hilfe');await expect(page.locator('.cws-modal')).toContainText('Projekte, Aufgaben und Ressourcen durchsuchen');await page.locator('.cws-modal-hdr').getByRole('button',{name:'Schließen',exact:true}).click();
 await page.screenshot({path:testInfo.outputPath('planning-de-mobile.png'),fullPage:true});await open(page,'','projecten');await page.locator('#mobileTop [data-mobile-action=navigation]').click();await expect(selector).toHaveValue('de');await expect(page.locator('#moduleTitle')).toHaveText('Projekte');
});

test('an unfinished project form is preserved and the language changes after its explicit close',async({page})=>{
 const frame=await open(page,'nl');await frame.locator('#newProject').click();await frame.locator('#npName').fill('Opslaan & Projecten <klant>');await page.locator('[data-cws-language]').selectOption('de');await expect(page.locator('[data-cws-language]')).toHaveValue('nl');await expect(frame.locator('#npName')).toHaveValue('Opslaan & Projecten <klant>');await expect(frame.locator('#npBackdrop')).toBeVisible();await frame.locator('#npCancel').click();
 await page.locator('[data-cws-language]').selectOption('de');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('[data-cws-language]')).toHaveValue('de');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');const translated=page.frameLocator('#appFrame');await translated.locator('#newProject').click();await expect(translated.locator('#npBackdrop')).toContainText('Projektname');await expect(translated.locator('#npName')).toHaveAttribute('placeholder','Neuer Auftrag');
});

test('language settings use the same supported selector and print preview retains language and customer text',async({page})=>{
 const f=await open(page,'de','instellingen');const before=await page.evaluate(()=>JSON.stringify(CWS.getState().projects));await f.locator('[data-settings-view="tables"]').click();await f.locator('[data-settings-group="Geavanceerd"] > summary').click();await f.locator('[data-setting-id="algemeen"]').click();const language=f.locator('[data-preference="language"]');await expect(language).toHaveValue('de');await expect(language.locator('option')).toHaveText(['Nederlands','Deutsch','English']);await language.selectOption('en');await f.locator('.cws-modal-ftr').getByRole('button',{name:'Speichern',exact:true}).click();
 await expect(page.locator('[data-cws-language]')).toHaveValue('en');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');expect(await page.evaluate(()=>JSON.stringify(CWS.getState().projects))).toBe(before);
 await page.evaluate(()=>Router.loadApp('projecten'));await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','projecten');const projects=page.frameLocator('#appFrame');await projects.locator('#printBtn').click();await expect(projects.locator('#cwsPrintDialog')).toBeVisible();await expect(projects.locator('#cwsPrintConfirm')).toBeEnabled();const preview=projects.frameLocator('#cwsPrintPreview');await expect(preview.locator('html')).toHaveAttribute('lang','en');await expect(preview.locator('body')).toContainText('Opslaan');await expect(preview.locator('body')).toContainText('Project name');
});

test('URL preference overrides saved preference and legacy company language is used only without either',async({page,request,baseURL})=>{
 await seed(request,baseURL,'Deutsch');await open(page,'','projecten');await expect(page.locator('[data-cws-language]')).toHaveValue('de');await expect(page.locator('#moduleTitle')).toHaveText('Projekte');await open(page,'nl');await expect(page.locator('[data-cws-language]')).toHaveValue('nl');await expect(page.locator('#moduleTitle')).toHaveText('Projecten');
});


test('task editor and Gantt print localize authored labels while preserving customer data and status values',async({page})=>{
 const f=await open(page,'de','gantt');const before=await page.evaluate(businessSnapshot);
 await f.locator('.bar[data-id="LANG-T"]').dblclick();await expect(f.locator('#modalBack')).toHaveClass(/show/);await expect(f.locator('#modalTitle')).toHaveText('Aufgabe bearbeiten');await expect(f.locator('#mName')).toHaveValue('Projecten');// A task without a stored status must retain the translated empty choice.
 await expect(f.locator('#mStatus')).toHaveValue('');
 await expect(f.locator('#mStatus option')).toHaveText(['Status nicht festgelegt','Nicht begonnen','In Bearbeitung','Abgeschlossen','Hinweise','Gesperrt','Nicht zutreffend']);expect(await f.locator('#mStatus option').evaluateAll(nodes=>nodes.map(n=>n.value))).toEqual(['','Niet gestart','In uitvoering','Gereed','Aandacht','Geblokkeerd','N.v.t.']);await f.locator('#modalClose').click();
 const frame=page.frames().find(frame=>frame.parentFrame());await frame.evaluate(()=>CWS_GanttFrameAPI.printA3());await expect(f.locator('#cwsPrintConfirm')).toBeEnabled();const preview=f.frameLocator('#cwsPrintPreview');await expect(preview.locator('html')).toHaveAttribute('lang','de');await expect(preview.locator('svg')).toContainText('Bauablaufplan');await expect(preview.locator('svg')).toContainText('Zeile');await expect(preview.locator('svg')).toContainText('Dezember');await expect(preview.locator('svg')).toContainText('Opslaan');await expect(preview.locator('svg')).toContainText('Projecten');await expect(f.locator('#cwsPrintDialog')).toContainText('Querformat');expect(await page.evaluate(businessSnapshot)).toBe(before);expect(await frame.evaluate(()=>CWSLocale.missing())).toEqual([]);
});

test('explicit static text bindings refresh language and never overwrite replacement customer text',async({page})=>{
 await open(page,'nl');const result=await page.evaluate(async()=>{const root=document.createElement('section');root.innerHTML=`<p data-cws-i18n-node='{"0":"Opslaan"}'>Opslaan</p><p data-cws-i18n-node='{"0":"Projecten"}'>Projecten</p>`;document.body.append(root);CWSLocale.apply(root);const [fixed,customer]=root.querySelectorAll('p');customer.textContent='Opslaan & Projecten <klant>';await CWSLocale.setAsync('de',{updateUrl:false});const first=[fixed.textContent,customer.textContent];await CWSLocale.setAsync('en',{updateUrl:false});const second=[fixed.textContent,customer.textContent];root.remove();return {first,second};});expect(result).toEqual({first:['Speichern','Opslaan & Projecten <klant>'],second:['Save','Opslaan & Projecten <klant>']});
});
