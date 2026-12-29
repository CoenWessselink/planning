// Run with node tests/release/chain-guest-r19.mjs. All requests are local fixtures.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const origin='https://planning.example';
const task=(id,title,start,end)=>({id,title,status:'pending',start,end});
const invite={id:'c01',lang:'nl',projectName:'Bedrijfshal Noord',projectId:'p1',displayName:'Milan Smit',
  email:'guest@example.com',companyName:'Noord Bouwgroep',externalCompany:'Tasche Staalbouw',
  message:'Kun je de staalmontage in week 36 en 37 inplannen?',respondBy:'2027-08-27',
  status:'pending',revision:1,history:[],permissions:{comment:true,respond:true,counter:true,print:true},
  tasks:[task('a','Transport staal','2027-09-02','2027-09-03'),task('b','Montage staalconstructie','2027-09-06','2027-09-17')],
  contextTasks:[task('roof','Dakmontage','2027-09-20','2027-09-24')]};
const link=origin+'/ketenplanning/?inviteId=c01&lang=nl&task=b&revision=1&choice=counter';
const requests=[],errors=[];
let conflict=true;
try{
  const page=await browser.newPage({viewport:{width:1500,height:1000}});
  page.setDefaultTimeout(4500);page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin!==origin)return route.abort();
    if(path==='/api/chain-planning'){
      if(req.method()==='POST'){
        const data=req.postDataJSON();requests.push(data);
        if(data.action==='simulate'){
          if(conflict)return route.fulfill({status:409,json:{ok:false,code:'CHAIN_SCHEDULE_CONFLICT'}});
          return route.fulfill({json:{ok:true,changes:data.changes,impacts:[{...invite.contextTasks[0],
            oldStart:'2027-09-20',oldEnd:'2027-09-24',start:'2027-09-27',end:'2027-10-01',deltaDays:5}]}});
        }
        invite.revision++;
        if(data.action==='comment')invite.history.push({...data,actorName:invite.displayName,actorCompany:invite.externalCompany,at:new Date().toISOString()});
        return route.fulfill({json:{ok:true,deliveryStatus:'sent',revision:invite.revision}});
      }
      return route.fulfill({json:{ok:true,invite,targets:[]}});
    }
    if(path==='/assets/website/cws-logo.svg')return route.fulfill({contentType:'image/svg+xml',body:await readFile(new URL('../..'+path,import.meta.url))});
    const file=path==='/ketenplanning/'?'portal/chain.html':path.slice(1);
    if(!/^(?:css|js|portal)\/[\w./-]+\.(?:html|css|js)$/.test(file))return route.abort();
    return route.fulfill({contentType:file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript',body:await readFile(new URL('../../'+file,import.meta.url))});
  });
  const reply=page.locator('[data-rix="1"] [data-reply]');
  await page.goto(link);await reply.waitFor();
  assert.equal(await reply.inputValue(),'counter');assert.equal(requests.length,0);
  assert.match(await page.locator('#guestIdentity').textContent(),/Milan Smit.*Tasche Staalbouw/);
  assert.equal(await page.locator('.ct-task').count(),3);
  assert.equal(await page.locator('[data-reply]').count(),2);
  await page.locator('[data-rix="1"] [data-start]').fill('2027-09-13');
  await page.locator('[data-rix="1"] [data-end]').fill('2027-09-24');
  await page.locator('[data-action="simulate"]').click();
  await page.waitForFunction(()=>document.querySelector('#simulateResult').textContent.includes('kalender'));
  conflict=false;
  await page.locator('[data-action="simulate"]').click();
  await page.locator('.ct-band.ct-effect').waitFor();
  assert(await page.locator('.ct-lane').evaluateAll(lanes=>lanes.every(lane=>lane.clientHeight>=40)),'Timeline rows clipped');
  assert.match(await page.locator('#simulateResult').textContent(),/Dakmontage/);
  assert.deepEqual(requests[1].changes,[{id:'b',start:'2027-09-13',end:'2027-09-24'}]);
  await page.fill('#standaloneNote','Kraan beschikbaar vanaf week 37.');
  if(process.env.CHAIN_CAPTURE)await page.screenshot({path:process.env.CHAIN_CAPTURE,fullPage:true});
  await page.locator('#guestComment button').click();
  await page.locator('.chain-history').waitFor();
  assert.equal(requests[2].action,'comment');assert.equal(requests[2].taskId,'b');
  assert.match(await page.locator('.chain-history').textContent(),/Kraan beschikbaar/);
  assert.equal(await reply.inputValue(),'counter');
  await page.locator('#chainResponses button[type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('#chainNotice').textContent.includes('opgeslagen'));
  assert.equal(requests[3].revision,2);assert.equal(requests[3].responses[0].start,'2027-09-13');
  await page.goto(link);await reply.waitFor();
  assert.equal(await reply.inputValue(),'');assert.match(await page.locator('#chainNotice').textContent(),/verouderd/);
  await page.setViewportSize({width:350,height:750});
  for(const lang of ['nl','en','de']){
    await page.goto(link.replace('=nl','='+lang).replace('revision=1','revision=3'));
    await reply.waitFor();assert.equal(await reply.inputValue(),'counter');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' overflow');
  }
  invite.permissions={respond:false,counter:false,print:false,comment:false};
  await page.goto(link);await page.locator('.ct-task').first().waitFor();
  assert.equal(await page.locator('[data-reply],#guestComment,[data-action=print],#chainResponses button').count(),0);
  assert.equal(requests.length,4);assert.deepEqual(errors,[]);
  console.log('R19 guest mail selection, simulation retry, comments, impact, permissions and mobile passed');
}finally{await browser.close();}
