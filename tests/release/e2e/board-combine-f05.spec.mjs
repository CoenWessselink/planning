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

// save() reports the first POST. A 409 for independent changes leads to
// an automatic retry, so also check the final version and persisted state.
test('F05: two planners automatically combine independent cells and preserve formulas',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await Promise.all([a.edit(0,'4'),b.edit(1,'5')]);
    const codes=await Promise.all([a.save(),b.save()]);
    expect([...codes].sort()).toEqual([200,409]);
    const merged=codes[0]===409?a:b;
    await expect(merged.status).toContainText('v3');
    await expect(merged.action('save')).toBeDisabled();
    await expect(merged.action('resolve-local')).toHaveCount(0);
    await expect(merged.cell(2)).toHaveText('20');
    const result=await stored();
    expect(result.version).toBe(3);
    expect(result.document.rows[0]).toMatchObject({assignmentId:'N01',cells:{hours:{text:'4',style:{bold:true}},crew:'5'}});
    expect(result.document.columns[2].formula).toEqual(formula);
    for(const editor of [a,b]){
      await editor.action('reload').click();
      await expect(editor.cell(2)).toHaveText('20');
    }
  });
});

test('F05: a later change to the same cell still conflicts after combining',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await Promise.all([a.edit(0,'4'),b.edit(1,'5')]);
    expect(await a.save()).toBe(200);
    expect(await b.save()).toBe(409);
    await expect(b.status).toContainText('v3');
    await expect(b.cell(2)).toHaveText('20');
    await a.edit(1,'8');
    expect(await a.save()).toBe(409);
    await expect(a.status).toContainText('Kies per cel');
    await expect(a.action('resolve-remote')).toBeEnabled();
    await expect(a.action('save')).toBeDisabled();
    await expect(a.cell(1)).toHaveText('8');
    expect((await stored()).document.rows[0].cells.crew).toBe('5');
    await a.action('resolve-local').click();
    await expect(a.cell(2)).toHaveText('32');
    await a.action('undo').click();
    await expect(a.cell(2)).toHaveText('20');
    await a.action('redo').click();
    await expect(a.cell(2)).toHaveText('32');
    expect((await stored()).version).toBe(3);
    expect(await a.save()).toBe(200);
    const result=await stored();
    expect(result.version).toBe(4);
    expect(result.document.rows[0].cells.crew).toBe('8');
  });
});

test('F05: an independent row and a cell edit survive the automatic retry',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await a.action('row').click();
    await b.edit(1,'5');
    expect(await a.save()).toBe(200);
    expect(await b.save()).toBe(409);
    await expect(b.status).toContainText('v3');
    await expect(b.action('resolve-local')).toHaveCount(0);await expect(b.action('resolve-remote')).toHaveCount(0);
    await expect(b.action('save')).toBeDisabled();
    await expect(b.cell(1)).toHaveText('5');
    const result=await stored();
    expect(result.version).toBe(3);
    expect(result.document.rows).toHaveLength(2);
    expect(result.document.rows[0]).toMatchObject({id:'line',assignmentId:'N01',cells:{crew:'5'}});
  });
});

test('F05: accepting a conflicting remote value performs no extra write',async({browser,request,baseURL})=>{
  await runPlanners({browser,request,baseURL},async(a,b,stored)=>{
    await Promise.all([a.edit(1,'7'),b.edit(1,'9')]);
    expect(await a.save()).toBe(200);
    expect(await b.save()).toBe(409);
    await expect(b.action('save')).toBeDisabled();
    await expect(b.cell(1)).toHaveText('9');
    await b.action('resolve-remote').click();
    await expect(b.cell(1)).toHaveText('7');
    await expect(b.cell(2)).toHaveText('14');
    await expect(b.action('save')).toBeDisabled();
    expect((await stored()).version).toBe(2);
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
