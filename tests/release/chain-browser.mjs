// node tests/release/chain-browser.mjs. No external traffic or delivery: API and identity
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
<iframe id="appFrame" data-loaded-app="gantt" src="/layers/test.html"></iframe>
<script>
window.CWSCompany={get:()=>({companyId:'north',email:'user@example.com'}),fetch:(url,opt)=>fetch(url,opt)};
window.CWS={getCurrentUser:()=>({email:'user@example.com',role:'admin'}),getState:()=>({projects:{byId:{p1:{name:'Project'}}}}),
  isStateReady:()=>true,hasPendingChanges:()=>false};
</script><script src="/js/core/locale.js"></script><script src="/js/core/chain-planning.js"></script><script src="/js/core/project-access.js"></script>`;
const frame=`<!doctype html><meta charset="utf-8"><script>window.CWS_GanttFrameAPI={getProjectId:()=>'p1',selectProject:()=>{},getUi:()=>({selectedRows:['t2']})};</script>
<div class="gantt-shell"><table id="tableRows"><tr data-id="t2"><td><div class="taskcell">Montage</div></td></tr></table></div>`;
const errors=[];
async function fixture(width,asManager=false){
  const page=await browser.newPage({viewport:{width,height:830}});
  page.setDefaultTimeout(4500);page.on('pageerror',err=>errors.push(err.message));
  const state={invite:invite(),targets:[],posts:[],code:200};
  if(asManager){
    state.invite.status='counter';Object.assign(state.invite.tasks[1],{status:'counter',
      proposedStart:'2027-01-12',proposedEnd:'2027-01-14',deltaDays:5,reason:'Kraan bezet',
      impacts:[{...task('t3','Toezicht'),oldStart:'2027-01-04',oldEnd:'2027-01-06'}]});
  }
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin!==base)return route.abort();
    if(path==='/api/chain-planning'){
      if(state.code!==200)return route.fulfill({status:state.code,json:{ok:false,error:'Denied'}});
      if(req.method()==='POST'){
        const data=req.postDataJSON();state.posts.push(data);state.invite.revision++;
        return route.fulfill({json:{ok:true,deliveryStatus:'sent',inviteUrl:'https://planning.example/ketenplanning/?inviteId=c01'}});
      }
      const data=asManager?{project:{name:'Test',id:'p1'},tasks:state.invite.tasks.slice(0,3),invites:[state.invite]}:
        url.searchParams.has('inbox')?{invites:[{...state.invite,tasks:[]}]}:state;
      return route.fulfill({json:{ok:true,...data}});
    }
    if(path==='/app/')return route.fulfill({contentType:'text/html',body:manager});
    if(path==='/layers/test.html')return route.fulfill({contentType:'text/html',body:frame});
    const file=path==='/ketenplanning/'?'portal/chain.html':path.slice(1);
    if(!/^(?:css|js|portal)\/[\w./-]+\.(?:html|css|js)$/.test(file))return route.abort();
    return route.fulfill({contentType:file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript',body:await readFile(new URL('../../'+file,import.meta.url))});
  });
  return {page,state};
}
const responsePage=(page,l)=>page.goto(base+'/ketenplanning/?inviteId=c01&lang='+l);
const fit=async(page,selector)=>assert(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'overflow at '+selector);
try {
  for(const [lang,width] of [['nl',375],['en',1200],['de',320]]){
    const {page,state}=await fixture(width);
    await responsePage(page,lang);
    const rows=page.locator('[data-reply]');
    await rows.first().waitFor();
    assert.equal(await rows.count(),3);
    assert.equal(await page.locator('h1').textContent(),state.invite.projectName);
    assert.equal(await page.locator('#chainImport').count(),0);
    await page.locator('.chain-import>summary').click();
    const urls=await page.locator('.chain-import a').evaluateAll(nodes=>nodes.map(a=>a.href));
    assert.equal(urls.length,2);
    assert.equal(urls[0],'https://www.cws-planning.com/betalen/?lang='+lang);
    const trial=new URL(urls[1]);
    assert.equal(trial.origin+trial.pathname,'https://www.cws-planning.com/inloggen/');
    assert.equal(trial.searchParams.get('next'),'/beheer/?trial=1&guided=1&lang='+lang);
    assert.equal(await page.locator('a.chain-link').getAttribute('href'),'/ketenplanning/?lang='+lang);
    await rows.nth(0).selectOption('accepted');
    await rows.nth(1).selectOption('counter');
    await page.locator('[data-start]:visible').fill('2027-01-12');
    await page.locator('[data-end]:visible').fill('2027-01-14');
    await rows.nth(2).selectOption('rejected');
    await page.locator('#chainResponses button[type=submit]').click();
    assert.equal(state.posts.length,0);
    await page.locator('[data-rix="2"] textarea').fill('Kraan bezet');
    await fit(page,'main');await fit(page,'#chainResponses');
    await page.locator('#chainResponses button[type=submit]').click();
    await page.locator('#chainNotice:not([hidden])').waitFor();
    assert.equal(state.posts[0].action,'respond');
    assert.deepEqual(state.posts[0].responses.map(r=>r.status),['accepted','counter','rejected']);
    assert.equal(state.posts[0].responses[1].end,'2027-01-14');
    assert.equal(state.posts[0].lang,lang);
    state.invite.tasks[0].status='accepted';state.targets=[{companyId:'own',name:'Own',projects:[{id:'p2',name:'Doel'}]}];
    await page.reload();await page.locator('.chain-import>summary').click();
    await page.locator('#chainImport select[name=project]').selectOption('p2');
    await page.locator('#chainImport button').click();
    await page.locator('#chainNotice:not([hidden])').waitFor();
    assert.equal(state.posts[1].action,'import');assert.equal(state.posts[1].targetProjectId,'p2');
    state.code=403;await page.reload();
    await page.locator('[data-chain-login=code]').waitFor();assert.equal(await page.locator('[data-reply]').count(),0);
    const methods=await page.locator('[data-chain-login]').evaluateAll(nodes=>nodes.map(a=>a.href));
    assert.equal(methods.length,4);
    for(const [index,url] of methods.entries()){
      const dest=new URL(url);assert.equal(dest.origin+dest.pathname+dest.search,'https://www.cws-planning.com/inloggen/');
      assert(dest.hash.startsWith('#cws-open?'));
      const params=new URLSearchParams(dest.hash.slice('#cws-open?'.length));
      assert.equal(params.get('method'),['code','mail','google','passkey'][index]);
      assert.equal(params.get('next'),'/ketenplanning/?lang='+lang+'&inviteId=c01');
    }
    state.code=200;
    await page.goto(base+'/ketenplanning/?lang='+lang);
    await page.locator('.chain-row').click();
    await page.locator('[data-reply]').first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get('inviteId'),'c01');
    await page.close();
    console.log(lang,width,'guest, counter, decline, purchase, import, signed-out access OK');
  }
  const {page,state}=await fixture(1000,true);
  await page.goto(base+'/app/?app=gantt&projectId=p1&sharedCompany=north&chain=c01');
  await page.locator('[data-action=review]').waitFor();
  assert.match(await page.locator('.chain-dialog').innerText(),/5 werkdagen/);
  const gantt=page.frameLocator('#appFrame');
  await gantt.locator('[data-chain-mark]').waitFor();
  await page.locator('[data-action=close]').click();
  await gantt.locator('[data-chain-mark]').click();
  await page.locator('[data-action=review]').click();
  await page.locator('[name=decision]').selectOption('rejected');
  await page.locator('[name=reason]').fill('Kraan bezet');
  await page.locator('[data-review] button[type=submit]').click();
  await page.locator('[data-action=invite]').waitFor();
  assert.equal(state.posts[0].responses[0].taskId,'t2');
  await page.locator('[data-action=invite]').click();
  await page.locator('[name=email]').fill('other@example.com');
  assert.equal(await page.locator('[name=tasks]:checked').count(),1);
  await page.locator('[data-invite-form] button[type=submit]').click();
  await page.locator('.chain-notice input[readonly]').waitFor();
  assert.deepEqual(state.posts[1].taskIds,['t2']);
  await page.setViewportSize({width:350,height:680});await fit(page,'.chain-body');
  await page.locator('[data-action=close]').click();
  await gantt.locator('[data-chain-filter=counter]').click();
  await page.locator('[data-filter=counter][aria-pressed=true]').waitFor();
  await page.close();
  assert.deepEqual(errors,[]);
  console.log('Gantt invitation deep link, status button, review, selection, sharing, filter OK');
}finally{await browser.close();}
