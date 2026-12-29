// Run from the repository root. Real parent invite form and planboard sharing
// dialog, local identity and server responses, no board writes or invitations.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 for(const [lang,button] of [['nl','Partner uitnodigen'],['en','Invite partner'],['de','Partner einladen']]){
  const page=await browser.newPage();
  page.setDefaultTimeout(2500);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>route.abort());
  await page.setContent('<iframe id="appFrame" data-loaded-app="planbord"></iframe>');
  const frame=page.frames()[1];
  await page.evaluate(lang=>{
   window.calls=[];
   const ids=['a','b','guest','hidden','removed','missing','closed'];
   const projects=Object.fromEntries(ids.map(id=>[id,{name:'Project '+id}]));
   projects.closed.deleted=true;
   const models=Object.fromEntries(ids.filter(id=>id!=='missing').map(id=>[id,{rows:[{id:'work'}],
     sched:{work:{start:'2027-01-05',end:'2027-01-06'}}}]));
   const state={projects:{byId:projects},ganttV2:{byProject:models},
     planningAssignments:ids.map(id=>({id:'job-'+id,projectId:id,deleted:id==='removed',title:'Private booking'}))};
   window.account={role:'admin',accessScope:'company'};
   window.CWSLocale={get:()=>lang};
   window.CWS={getCurrentUser:()=>account,getState:()=>state};
   window.CWS_ProjectAccess={canManage:id=>id!=='guest'};
   window.CWSCompany={get:()=>({companyId:'north',email:'manager@example.com'}),
    moduleAllowed:id=>id==='gantt',fetch:async(url,opts)=>{
     calls.push([url,opts.method||'GET']);
     return Response.json({ok:true,project:{id:'b',name:'Project b'},invites:[],
       tasks:[{id:'work',title:'Shared task',start:'2027-01-05',end:'2027-01-06'}]});
    }};
  },lang);
  await page.addScriptTag({path:'js/core/chain-planning.js'});
  await frame.evaluate(lang=>{
    const i18n={};
    window.CWSLocale={register:entries=>Object.assign(i18n,entries),t:key=>i18n[key]?.[lang]||key};
  },lang);
  await frame.addScriptTag({path:'js/core/planboard-sharing.js'});
  await frame.evaluate(()=>{
    const board={name:'Board',boardId:'z',version:2,document:{
      rows:['a','a','b','guest','hidden','removed','missing','closed','unknown'].map(id=>({
        assignmentId:'job-'+id,hidden:id==='hidden',cells:{text:'Private board text'}}))}};
    window.show=()=>CWSBoardSharing.open(board,async(url,body)=>{
      if(body||url!=='?id=z&members=1')throw Error('Unexpected board operation');
      return {members:[],eligible:[]};
    },()=>true);
    show();
  });
  const select=frame.locator('#pb-chain-project'), invite=frame.getByRole('button',{name:button,exact:true});
  assert.deepEqual(await select.locator('option').evaluateAll(options=>options.map(o=>o.value)),['','a','b']);
  assert.ok(await invite.isDisabled());
  await select.selectOption('b');
  await page.evaluate(()=>account.accessScope='projects');
  await invite.click();
  assert.equal(await select.count(),0);
  assert.deepEqual(await page.evaluate(()=>calls),[]);
  await page.evaluate(()=>account.accessScope='company');
  await frame.evaluate(()=>{document.querySelector('dialog').close();show();});
  await select.selectOption('b');
  await invite.click();
  await page.locator('[data-invite-form]').waitFor();
  assert.deepEqual(await page.evaluate(()=>calls),[['/api/chain-planning?lang='+lang+'&projectId=b','GET']]);
  assert.doesNotMatch(await page.locator('[data-invite-form]').innerText(),/Private board|Private booking/);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Planboard to Gantt invitations passed in NL, EN and DE');
}finally{await browser.close();}
