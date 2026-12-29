// Run only against an isolated local CWS --profile=e2e database.
import {chromium,webkit,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
import assert from 'node:assert/strict';
const port=Number(process.env.PORT||8917);
const baseURL='http://127.0.0.1:'+port;
const touch=process.env.R22_TOUCH;
const browser=touch==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
const errors=[];
try {
 let storageState;
 await internalCompanyStorage({baseURL},async s=>{storageState=s;});
 const ctx=await browser.newContext({hasTouch:!!touch,isMobile:!!touch,locale:'nl-NL',baseURL,storageState,viewport:{width:1440,height:950},extraHTTPHeaders:{'X-CWS-Local-User-Email':'local-admin@cws.test'}});
 const headers={Origin:baseURL};
 const read=()=>ctx.request.get('/api/state?payload=raw-state',{headers});
 const prior=await read();
 assert.ok(prior.ok(),String(prior.status()));
 const state=JSON.parse(DEFAULT_STATE_JSON);
 const dept={id:'Montage',name:'Montage',code:'M',active:true};
 state.settings.tables.departments=[dept];state.departments={order:['Montage'],byId:{Montage:dept}};
 state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
 const P='r22-hal';
 state.projects.order=[P,'r22-test'];
 for(const pid of state.projects.order)state.projects.byId[pid]={id:pid,nr:pid,name:pid===P?'Bedrijfshal Borne':'Test',status:'Ingepland',start:'01-12-2026',needHours:80,deptHours:{Montage:80}};
 const rows=[{id:'P1',name:'Montage fase 100',type:'task',level:0,department:'Montage',progress:100,duration:2},{id:'P2',name:'Montage fase 101',type:'task',level:0,department:'Montage',progress:30,duration:3}];
 state.ganttV2.byProject={[P]:{rows,sched:{P1:{start:'2026-12-01',end:'2026-12-02',workdays:2},P2:{start:'2026-12-03',end:'2026-12-07',workdays:3}},revisions:[]}};
 const baseVersion=Number(prior.headers()['x-cws-version']||0);
 const save=await ctx.request.put('/api/state',{headers:{...headers,'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(baseVersion)},data:{baseVersion,state}});
 assert.ok(save.ok(),(await save.text()).slice(0,200));
 for(const width of touch?[390]:[1440,390]){
 const p=await ctx.newPage();
 // Exercise the non-native CWS fullscreen path used on phones. Desktop uses native fullscreen.
 if(width===390)await p.addInitScript(()=>{Object.defineProperty(HTMLIFrameElement.prototype,'requestFullscreen',{value:undefined});});p.setDefaultTimeout(18000);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,220));});
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150));});
 await p.setViewportSize({width,height:width===390?844:950});
 const capture=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+width+'.png'});};
 try{
 await p.goto('/index.html?app=gantt',{waitUntil:'domcontentloaded'});
 const f=p.frameLocator('#appFrame'),el=x=>f.locator(x);
 await el('#tableRows tr[data-id]').first().waitFor({state:'attached'});
 const open=el('[data-open4d]:visible').first();
 await (touch?open.tap():open.click());
 await el('#fd-sample').waitFor();
 if(width===1440)await el('.fd-dialog input[type=checkbox]').check();
 await capture('start');
 await (touch?el('#fd-sample').tap():el('#fd-sample').click());
 await Promise.race([el('#fd-links').waitFor(),el('.fd-error:not(:empty)').waitFor().then(async()=>{throw Error(await el('.fd-error').innerText());})]);
 await p.waitForTimeout(500);
 console.log('loaded',width,await el('#cws4DHost').innerText());
 await capture('model');
 console.log('screen',await el('body').evaluate(b=>['#boardWrap','#cws4DHost','#ganttToolbar','#ganttDisplay','.gantt-shell'].map(s=>{const e=b.querySelector(s);return [s,e.parentElement.className,e.offsetHeight,e.offsetWidth,getComputedStyle(e).display];})));
 await expect(el('#boardWrap')).toBeVisible();
 await expect(el('#mobileAgenda')).toBeHidden();
 const cursorVisible=async()=>el('#cws4DDate').evaluate(line=>{
   const wrap=document.getElementById('boardWrap').getBoundingClientRect();
   const left=document.querySelector('.table-pane').getBoundingClientRect().right;
   const x=line.getBoundingClientRect().left;
   return !line.hidden && x>=left-1 && x<wrap.right;
 });
 if(width===390)await expect.poll(cursorVisible).toBe(true);
 const cal=el('.fd-nav input[type=date]');
 await cal.fill('2026-12-15');
 await expect.poll(cursorVisible).toBe(true);
 await cal.fill('2026-12-03');
 await cal.evaluate(input=>{
   // Reproduce a browser with no native date widget and no change event yet.
   input.type='text';
   input.value='2026-12-01';input.dispatchEvent(new Event('input',{bubbles:true}));
 });
 await expect(el('.fd-built')).toContainText(/^0 /);
 await cal.evaluate(input=>{
   input.value='2026-12-03';input.dispatchEvent(new Event('input',{bubbles:true}));
   input.value='2026-02-31';input.dispatchEvent(new Event('input',{bubbles:true}));
   input.dispatchEvent(new Event('blur'));input.type='date';
 });
 await expect(cal).toHaveValue('2026-12-03');
 assert.ok(parseInt(await el('.fd-built').innerText())>=15);
 await expect(el('.fd-active')).not.toContainText(/^0 /);
 await el('#tableRows tr[data-id="P1"] td[data-col="name"]').click();
 await expect(cal).toHaveValue('2026-12-01');
 await expect.poll(cursorVisible).toBe(true);
 const b=el('#boardWrap');
 const pos=await b.boundingBox();
 const start=await cal.inputValue();
 await (touch?p.touchscreen.tap(pos.x+pos.width*.85,pos.y+25):p.mouse.click(pos.x+pos.width*.85,pos.y+25));
 assert.notEqual(await cal.inputValue(),start);
 await el('#fd-links').click();
 await capture('map');
 await el('dialog.fd-dialog .fd-fields input[type=search]').fill('');
 if(width===1440){
 await el('.fd-plan summary').click();
 await expect(el('#fd-create')).toBeEnabled();
 await capture('plan');
 await el('#fd-create').click();
 await expect(el('.fd-dialog')).toHaveCount(0);
 await expect(el('#tableRows tr[data-id]').nth(2)).toBeAttached();
 console.log('created',await el('#tableRows tr[data-id]').count());
 await cal.fill('2027-01-30');
 await expect(el('.fd-built')).toContainText('74');
 await capture('finish');
 await p.waitForTimeout(650);
 await cal.fill('2026-12-03');
 await el('.fd-scale button').first().click();
 await p.waitForTimeout(600);
 await capture('steel');
 await el('.fd-corner button').nth(1).click();
 await p.waitForTimeout(400);
 await capture('grids');
 await el('.fd-corner button').first().click();
 await el('.fd-nav input[type=checkbox]').first().check();
 await expect(el('.fd-head')).toContainText('Gemelde voortgang');
 await expect(el('.fd-built')).toContainText('15');
 await el('.fd-nav input[type=checkbox]').first().uncheck();
 await el('.fd-split').focus();
 const h=await el('#cws4DHost').boundingBox();
 await p.keyboard.press('ArrowDown');
 assert.ok((await el('#cws4DHost').boundingBox()).height>h.height);
 await el('[data-view="table"]').click();
 await expect(el('#cws4DHost')).toBeHidden();
 await expect(el('#board')).toHaveClass(/table-only/);
 await (touch?open.tap():open.click());
 await expect(el('.fd-item')).toContainText('Bedrijfshal');
 await el('[data-view="both"]').click();
 await expect(el('#cws4DHost')).toBeHidden();
 await (touch?open.tap():open.click());
 await p.waitForTimeout(1000);
 }else{
 await el('.fd-dialog header button.btn').click();
 await p.setViewportSize({width:844,height:390});
 await p.waitForTimeout(500);
 await expect(el('#boardWrap')).toBeVisible();
 assert.ok((await el('#boardWrap').boundingBox()).height>90);
 await capture('rotated');
 if(touch)await expect.poll(cursorVisible).toBe(true);
 await p.setViewportSize({width:390,height:844});
 }
 await el('.fd-corner button').last().click();
 await expect(el('#cws4DHost')).toBeHidden();
 if(width===1440){
   await p.reload({waitUntil:'domcontentloaded'});
   await el('#tableRows tr[data-id]').nth(2).waitFor({state:'attached'});
   await (touch?open.tap():open.click());
   await expect(el('.fd-item')).toContainText('Bedrijfshal');
   await cal.fill('2027-01-30');
   await expect(el('.fd-built')).toContainText('74');
   // A saved real project must survive opening the example by accident.
   await el('.fd-actions button').nth(1).click();
   await el('dialog.fd-dialog input[type=file]').first().setInputFiles('assets/4d/Bedrijfshal.ifc');
   await el('#fd-load').click();
   await expect(el('dialog.fd-dialog')).toHaveCount(0);
   await p.waitForTimeout(100);
   await el('.fd-actions button').nth(1).click();
   await (touch?el('#fd-sample').tap():el('#fd-sample').click());
   await expect(el('.fd-error')).toContainText('lokale kopie');
   await el('.fd-dialog header button.btn').click();
   await el('.fd-actions button').last().click();
   await el('.fd-dialog footer button.btn').click();
   await expect(el('#cws4DHost')).toBeHidden();
 }
 await p.close();
 }catch(e){await capture('issue').catch(()=>{});const texts=await p.frameLocator('#appFrame').locator('.fd-error').allTextContents();console.log(texts);throw e;}
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
