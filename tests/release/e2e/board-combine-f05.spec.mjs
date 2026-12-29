import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test, expect} from '@playwright/test';
import {dayPlanningB0} from '../helpers/dayplanning-fixture.mjs';

const formula={source:'=A*B',refs:{A:'hours',B:'crew'}};
const sheet={
  view:'list',
  columns:[{id:'hours',name:'Uren'},{id:'crew',name:'Ploeg'},{id:'total',name:'Totaal',formula}],
  rows:[{id:'line',assignmentId:'N01',cells:{hours:{text:'2',style:{bold:true}},crew:'3'}}]
};

async function runPlanners({browser,request,baseURL},run){
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const admin='local-admin@cws.test';
  const identity=email=>({Origin:baseURL,'X-CWS-Local-User-Email':email});
  const read=async r=>{expect(r.ok(),await r.text()).toBe(true);return r.json();};
  const {company}=await read(await request.post('/api/platform',{headers:identity(admin),
    data:{name:'F05 '+crypto.randomUUID(),ownerEmail:admin,status:'active'}}));
  const headers={...identity(admin),'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const raw=await request.get('/api/state?payload=raw-state',{headers});
  await read(await request.put('/api/state',{headers,data:{baseVersion:Number(raw.headers()['x-cws-version']),state:dayPlanningB0()}}));
  await read(await request.post('/api/planboards',{headers,data:{
    action:'create',version:0,requestId:'create',boardId:'test',name:'Test',document:sheet}}));
  const stored=async()=> (await read(await request.get('/api/planboards?id=test',{headers}))).board;
  const contexts=[];
  async function planner(email){
    const context=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
    contexts.push(context);
    await read(await context.request.post('/api/companies',{headers:identity(email),data:{action:'select',companyId:company.id}}));
    const page=await context.newPage();
    await page.goto('/index.html?app=capaciteit-dagplanning');
    const frame=page.frameLocator('#appFrame');
    await openPlanboardMore(frame);
    await frame.getByRole('button',{name:'Bedrijfsplanborden',exact:true}).click();
    const d=frame.getByRole('dialog',{name:'Bedrijfsplanborden'});
    const action=name=>d.locator('[data-act="'+name+'"]');
    const cell=col=>d.locator('td[data-r="0"][data-c="'+col+'"]');
    const edit=async(col,value)=>{
      await cell(col).dblclick();
      await cell(col).locator('textarea').fill(value);
      await cell(col).locator('textarea').press('Enter');
      await expect(cell(col)).toHaveText(value);
    };
    const save=async()=>{
      const reply=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/planboards'));
      await action('save').click();
      const response=await reply;
      await expect(action('reload')).toBeEnabled();
      return response.status();
    };
    await expect(cell(2)).toHaveText('6');
    expect(await page.evaluate(()=>CWS.getCurrentUser().role)).toBe('planner');
    return {action,edit,save,cell,status:d.getByRole('status')};
  }
  try{
    const emails=['a','b'].map(id=>'planner-'+id+'@example.test');
    for(const email of emails)await read(await request.put('/api/users',{headers,data:{email,role:'planner',displayName:email,active:true}}));
    const [a,b]=await Promise.all(emails.map(planner));
    await run(a,b,stored);
  }finally{await Promise.all(contexts.map(c=>c.close()));}
}

test('F05: independent cell edits are saved automatically and preserve styles and formulas',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await Promise.all([a.edit(0,'4'),b.edit(1,'5')]);
    // save() returns the first response. The planner who received 409
    // must rebase the edit and submit it without a second click.
    const codes=await Promise.all([a.save(),b.save()]);
    expect([...codes].sort()).toEqual([200,409]);
    const draft=codes[0]===409?a:b;
    await expect(draft.cell(2)).toHaveText('20');
    await expect(draft.action('resolve-local')).toHaveCount(0);
    await expect(draft.action('save')).toBeDisabled();
    const result=await stored();
    expect(result.version).toBe(3);
    expect(result.document.rows[0]).toMatchObject({assignmentId:'N01',cells:{hours:{text:'4',style:{bold:true}},crew:'5'}});
    expect(result.document.columns[2].formula).toEqual(formula);
    await (draft===a?b:a).action('reload').click();
    await expect((draft===a?b:a).cell(2)).toHaveText('20');
  });
});

test('F05: a later change to the same cell requires a new decision before saving',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await Promise.all([a.edit(1,'4'),b.edit(1,'5')]);
    expect(await a.save()).toBe(200);
    expect(await b.save()).toBe(409);
    await expect(b.action('save')).toBeDisabled();
    await expect(b.action('resolve-local')).toBeEnabled();
    await expect(b.cell(1)).toHaveText('5');
    expect((await stored()).document.rows[0].cells.crew).toBe('4');
    // A third change arrives while the second planner considers the conflict.
    await a.edit(1,'8');
    expect(await a.save()).toBe(200);
    await b.action('resolve-local').click();
    await expect(b.cell(2)).toHaveText('10');
    await b.action('undo').click();
    await expect(b.cell(2)).toHaveText('8');
    await b.action('redo').click();
    await expect(b.cell(2)).toHaveText('10');
    expect(await b.save()).toBe(409);
    await expect(b.action('resolve-remote')).toBeEnabled();
    await expect(b.action('save')).toBeDisabled();
    await expect(b.cell(1)).toHaveText('5');
    expect((await stored()).document.rows[0].cells.crew).toBe('8');
    await b.action('resolve-remote').click();
    await expect(b.cell(1)).toHaveText('8');
    await expect(b.cell(2)).toHaveText('16');
    await expect(b.action('save')).toBeDisabled();
    expect((await stored()).version).toBe(3);
  });
});

test('F05: adding a row leaves the other planner in the standard conflict flow',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await a.action('row').click();
    await b.edit(1,'5');
    expect(await a.save()).toBe(200);
    expect(await b.save()).toBe(409);
    await expect(b.action('resolve-local')).toHaveCount(0);
    await expect(b.action('resolve-remote')).toHaveCount(0);
    await expect(b.action('save')).toBeDisabled();
    await expect(b.cell(1)).toHaveText('5');
    expect((await stored()).document.rows).toHaveLength(2);
  });
});
