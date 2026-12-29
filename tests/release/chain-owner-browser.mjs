// node tests/release/chain-owner-browser.mjs. No external traffic or delivery: API and identity
// are deterministic fixtures. Integration tests separately exercise the server.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const base='https://planning.example';
const task=(id,title,status='pending')=>({id,title,status,start:'2027-01-05',end:'2027-01-07'});
const invite=()=>({id:'c01',companyName:'North',email:'guest@example.com',externalCompany:'Dak & Beplating',
  projectName:'Test <bouw> & montage',projectId:'p1',history:[],status:'pending',revision:1,deliveryStatus:'sent',
  tasks:[task('t1','Steiger'),task('t2','Montage'),task('t3','Toezicht'),{...task('t4','Verwijderd','review'),unavailable:true}]});
const manager=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/chain-planning.css">
<style>body{margin:0}iframe{width:100%;height:800px;border:none}</style><iframe id="appFrame" data-loaded-app="gantt" src="/layers/test.html"></iframe>
<script>
window.CWSCompany={get:()=>({companyId:'north',email:'user@example.com'}),fetch:(url,opt)=>fetch(url,opt)};
window.CWS={getCurrentUser:()=>({email:'user@example.com',role:'admin'}),getState:()=>({ganttV2:{byProject:{p1:{rows:[
 {id:'phase',type:'summary',name:'Hall'}, {id:'t1',parent:'phase'}, {id:'t3',parent:''},
 {id:'t2',parent:'phase'}, {id:'private',parent:'phase'}
]}}},projects:{byId:{p1:{name:'Project'},p2:{name:'Project two'}}}}),
  isStateReady:()=>true,hasPendingChanges:()=>false};
</script><link rel="stylesheet" href="/css/chain-timeline.css"><script src="/js/core/gantt-hierarchy.js"></script><script src="/js/core/chain-timeline.js"></script><script src="/js/core/chain-gantt.js"></script><script src="/js/core/locale.js"></script><script src="/js/core/chain-planning.js"></script><script src="/js/core/project-access.js"></script>`;
const frame=`<!doctype html><meta charset="utf-8"><script>window.CWS_GanttFrameAPI={getProjectId:()=>'p1',selectProject:()=>{},getUi:()=>({selectedRows:['t2']})};</script>
<link rel="stylesheet" href="/css/gantt-mobile-complete.css"><body class="r02-gantt">
<div class="gantt-shell"><table id="tableRows"><tr data-id="t2"><td><div class="taskcell">Montage</div></td></tr></table></div>`;
const errors=[];
async function fixture(width){
  const page=await browser.newPage({viewport:{width,height:830}});
  page.setDefaultTimeout(4500);page.on('pageerror',err=>errors.push(err.message));
  const state={invite:{...invite(),expiresAt:'2099-01-05T14:15:16.123Z'},posts:[]};
  {
    state.invite.status='counter';Object.assign(state.invite.tasks[1],{status:'counter',
      proposedStart:'2027-01-12',proposedEnd:'2027-01-14',deltaDays:5,reason:'Kraan bezet',
      impacts:[{...task('t3','Toezicht'),oldStart:'2027-01-04',oldEnd:'2027-01-06'}]});
  }
  state.other={...structuredClone(state.invite), id:'c02', email:'other-partner@example.test',
    externalCompany:'Trial Contractor',displayName:'Partner C',tasks:[
      {...state.invite.tasks[0],status:'counter',proposedStart:'2027-01-15',proposedEnd:'2027-01-17',deltaDays:8}
    ]};
  state.sub={...state.invite,id:'c03',parentId:'c01',externalCompany:'Montage <img src=x>',email:'sub@example.test',
    status:'accepted',tasks:[task('t2','Montage','accepted')]};
  state.crane={...state.sub,id:'c04',parentId:'c03',externalCompany:'Kraan & Transport',email:'crane@example.test',
    status:'pending',tasks:[task('t2','Montage')]};
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin!==base)return route.abort();
    if(path==='/api/chain-planning'){
      if(req.method()==='POST'){
        const data=req.postDataJSON();state.posts.push(data);
        if(data.action==='simulate')return route.fulfill({json:{ok:true,impactCount:0,impacts:[],changes:data.changes,
          capacity:{conflictCount:2,shortageHours:4,unassignedHours:0}}});
        state.invite.revision++;
        return route.fulfill({json:{ok:true,deliveryStatus:'sent',inviteUrl:'https://planning.example/ketenplanning/?inviteId=c01'}});
      }
      if(url.searchParams.get('projectId')==='p2'){
        return route.fulfill({json:{ok:true,project:{name:'Project two',id:'p2'},tasks:state.invite.tasks.slice(0,1),invites:[],version:6}});
      }
      const data={companyName:'North',project:{name:'Test',id:'p1'},tasks:state.invite.tasks.slice(0,3),invites:[state.invite,state.other,state.crane,state.sub],version:5};
      return route.fulfill({json:{ok:true,...data}});
    }
    if(path==='/app/')return route.fulfill({contentType:'text/html',body:manager});
    if(path==='/layers/test.html')return route.fulfill({contentType:'text/html',body:frame});
    const file=path.slice(1);
    if(!/^(?:css|js|portal)\/[\w./-]+\.(?:html|css|js)$/.test(file))return route.abort();
    return route.fulfill({contentType:file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript',body:await readFile(new URL('../../'+file,import.meta.url))});
  });
  return {page,state};
}
const fit=async(page,selector)=>assert(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'overflow at '+selector);
try{
for(const [lang,width] of [['nl',1440],['en',890],['de',320],['nl',390]]){
 const {page,state}=await fixture(width);
 await page.goto(base+'/app/?lang='+lang);
 const fr=page.frameLocator('#appFrame');
 const tree=fr.locator('#chainProjectTree'),toggle=fr.locator('.chain-tree-toggle');
 await toggle.click();
 assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 assert.deepEqual(await tree.locator('[data-chain-party]').evaluateAll(nodes=>nodes.map(el=>el.dataset.chainParty)),['c01','c03','c04','c02']);
 assert.equal(await tree.locator('img').count(),0);
 await fit(fr,'#chainProjectTree');
 assert(await tree.locator('.chain-tree-row').evaluateAll(nodes=>nodes.every(el=>el.clientHeight>=el.scrollHeight-1)));
 await tree.locator('[data-chain-party="c04"]').click();
 await page.locator('.chain-tree-wrap[open]').waitFor();
 await fit(page,'.chain-body');await fit(page,'.chain-tree');
 assert.match(await page.locator('.chain-invite[open]').innerText(),/Kraan & Transport/);
 assert.equal(await page.locator('.chain-invite[open] [data-action=permissions]').count(),0);
 await page.locator('.chain-tree [data-chain-party="c01"]').click();
 await page.locator('.chain-invite[open] [data-action=revoke]').click();
 await page.locator('[data-cascade]').waitFor();
 await page.locator('[data-action=close]').click();
 await toggle.click();
 assert.equal(await tree.isVisible(),false);
 await fr.locator('[data-ct-open]').click();
 await page.locator('.ct-filters select').first().selectOption('c02');
 await page.emulateMedia({media:'print'});
 assert.equal(await page.locator('.ct-task:visible').count(),1);
 assert.equal(await page.locator('.ct-party').innerText(),state.other.externalCompany);
 assert.equal(await page.locator('.ct-filters:visible').count(),0);
 await page.emulateMedia({media:'screen'});
 await page.locator('.ct-top button').click();
 await fr.locator('[data-chain-invite]').click();
 await page.locator('[name=choosePhase]').selectOption('0');
 assert.deepEqual(await page.locator('[name=tasks]:checked').evaluateAll(nodes=>nodes.map(n=>n.value)),['t1','t2']);
 await page.locator('[name=tasks][value="t1"]').uncheck();
 await page.locator('[name=contact]').selectOption('1');
 assert.equal(await page.locator('[name=email]').inputValue(),state.other.email);
 assert.equal(await page.locator('[name=displayName]').inputValue(),state.other.displayName);
 await page.locator('[name=contact]').selectOption('');
 assert.equal(await page.locator('[name=externalCompany]').inputValue(),'');
 await page.locator('[name=email]').fill('user2@example.com');
 await page.locator('[name=displayName]').fill('New colleague');
 await page.locator('[name=message]').fill('<hello> & test');
 await page.locator('[name=respondBy]').fill('2027-01-03');
 await page.locator('[name=remaining]').check();
 await page.locator('[name=comment]').uncheck();
 await page.locator('[name=print]').check();
 await fit(page,'.chain-body');await fit(page,'.ch-editor');
 await page.locator('[data-action=preview-mail]').click();
 assert.match(await page.locator('.ch-sample').innerText(),/<hello> & test/);
 await page.locator('[data-action=resume]').click();
 await page.locator('[data-action=preview-guest]').click();
 await fit(page,'.chain-body');
 await page.locator('[data-action=resume]').click();
 await page.locator('[data-invite-form] button[type=submit]').click();
 await page.locator('[data-action=scenario]').waitFor();
 assert.deepEqual(state.posts[0].permissions,{print:true,comment:false,counter:true,respond:true,reshare:true});
 assert.deepEqual(state.posts[0].taskIds,['t2']);
 assert.deepEqual(state.posts[0].contextTaskIds,['t1','t3']);
 assert.equal(state.posts[0].respondBy,'2027-01-03');
 await page.locator('[data-action=scenario]').click();
 await page.locator('[data-calculate]').click();
 await page.locator('[data-calculate]:enabled').waitFor();
 assert.equal(state.posts[1].action,'simulate');
 assert.equal(state.posts[1].expectedVersion,5);
 assert.equal(state.posts[1].changes.length,2);
 assert.match(await page.locator('.ch-simulation-load').innerText(),/4/);
 await page.locator('[data-action=back]').click();
 const first=page.locator('details.chain-invite').first();
 assert.equal(await page.locator('details.chain-invite').count(),4);
 if(!await first.evaluate(e=>e.open))await first.locator('summary').first().click();
 await first.locator('[data-action=permissions]').click();
 assert.equal(await page.locator('[name=reshare]').isChecked(),false);
 await page.locator('[name=counter]').uncheck();
 await page.locator('[data-invite-form] button[type=submit]').click();
 await first.waitFor();
 if(!await first.evaluate(e=>e.open))await first.locator('summary').first().click();
 await first.locator('[data-action=comment]').first().click();
 await page.locator('[name=note]').fill('No change intended.');
 await page.locator('[data-owner-comment] button[type=submit]').click();
 await page.locator('[data-action=invite]').waitFor();
 assert.equal(state.posts[2].action,'permissions');assert.equal(state.posts[2].permissions.counter,false);
 assert.equal(state.posts[2].expiresAt,state.invite.expiresAt);
 assert.equal(state.posts[3].action,'comment');assert.equal(state.posts[3].note,'No change intended.');
 // A single toolbar can remain mounted when a different project is selected.
 if(width===1440){
   const residue=await page.evaluate(()=>{
     const doc=document.querySelector('#appFrame').contentDocument;
     const bar=doc.querySelector('#pa-project-toolbar');
     doc.defaultView.CWS_GanttFrameAPI.getProjectId=()=>'p2';
     window.CWSChain.attach({doc,bar,app:'gantt',id:'p2',manage:true});
     return doc.querySelectorAll('.chain-strip,#chainProjectTree,[data-chain-mark],[data-ct-open]').length;
   });
   assert.equal(residue,0);
   assert.equal(await page.locator('.chain-dialog[open]').count(),0);
   await fr.locator('[data-chain-invite]').click();
   await page.locator('[name=email]').waitFor();
   assert.equal(await page.locator('#chainTitle').innerText(),'Project two');
   await page.locator('[data-action=close]').click();
   await fr.locator('[data-chain-open]').click();
   await page.locator('[data-action=invite]').waitFor();
   assert.equal(await page.locator('#chainTitle').innerText(),'Project two');
 }
 await page.close();
 console.log(lang,width,'OK');
}
assert.deepEqual(errors,[]);
}finally{await browser.close();}
