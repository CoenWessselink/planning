import {test, expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});

test.beforeEach(async({page})=>{
  await page.goto('/api/health');
  await page.setContent('<html lang="nl"><body></body></html>');
  for(const name of ['planboard-fields','planboard-excel','free-board-print'])
    await page.addScriptTag({url:'/js/core/'+name+'.js'});
});

test('Excel round trip keeps column labels, long project numbers, and trailing empty or hidden rows',async({page})=>{
  const result=await page.evaluate(async()=>{
    const columns=['14-12-2026','+12','1,50'].map((name,i)=>({id:'c'+i,name}));
    const rows=[{id:'a',cells:{c0:'12345678901234567',c1:'1900-02-28',c2:'007'}},{id:'b',cells:{}},{id:'c',hidden:true,cells:{}}];
    const bytes=CWSBoardExcel.write({name:'Werkweek',document:{columns,rows,frozenRow:'c'}});
    const {document:d}=await (await CWSBoardExcel.open(bytes)).sheet(0);
    return {names:d.columns.map(c=>c.name),values:d.columns.map(c=>CWSBoardFields.reader(d)(d.rows[0],c.id)),hidden:d.rows.map(r=>!!r.hidden),frozen:d.rows.findIndex(r=>r.id===d.frozenRow)};
  });
  expect(result).toEqual({names:['14-12-2026','+12','1,50'],values:['12345678901234567','1900-02-28','007'],hidden:[false,false,true],frozen:2});
});

test('a removed reference and a tiny numeric result produce valid, distinct Excel cell types',async({page})=>{
  const result=await page.evaluate(async()=>{
    const columns=['Uren','Kosten','Totaal'].map(id=>({id,name:id}));
    columns[1].formula=CWSBoardFields.formula('=A*2',columns);
    columns[2].formula=CWSBoardFields.formula('=1/10000000',columns);
    columns.shift();
    const bytes=CWSBoardExcel.write({name:'Rekenen',document:{columns,rows:[{id:'a',cells:{}}]}});
    // Stored ZIP parts allow direct verification of the formula and cached result.
    const xml=new TextDecoder().decode(bytes).match(/<worksheet [\s\S]*?<\/worksheet>/)[0];
    const {document:d}=await (await CWSBoardExcel.open(bytes)).sheet(0);
    return {xml,values:d.columns.map(c=>CWSBoardFields.reader(d)(d.rows[0],c.id))};
  });
  expect(result.xml).not.toContain('#REF2!');
  expect(result.xml).toMatch(/<c r="B2" s="\d+"><f>1\/10000000<\/f><v>1e-7<\/v>/);
  expect(result.values).toEqual(['#REF!','1e-7']);
});

test('a filtered merge prints the same remaining values as the unmerged grid',async({page})=>{
  await page.evaluate(()=>{
    const columns=[{id:'werk',name:'Werk'}],rows=['Kop','Geheim','Montage'].map(id=>({id,cells:{werk:id}}));
    const document={columns,rows,merges:[{rows:rows.map(r=>r.id),columns:['werk']}]};
    CWSFreeBoardPrint({board:{name:'Werk',document},filtered:new Set(['Kop','Montage']),selection:[0,0,2,0],display:CWSBoardFields.reader(document)});
  });
  const doc=page.frameLocator('dialog iframe');
  await expect(doc.locator('tbody tr')).toHaveCount(2);
  expect(await doc.locator('tbody td').allTextContents()).toEqual(['Kop','Montage']);
  await expect(doc.locator('tbody')).not.toContainText('Geheim');
});

test('printing a Ctrl selection includes all picked cells and leaves the gaps blank',async({page,request,baseURL})=>{
  const id=crypto.randomUUID();
  const res=await request.post('/api/planboards',{headers:{Origin:baseURL},data:{
    action:'create',boardId:id,name:'Afdruk '+id.slice(0,8),version:0,requestId:crypto.randomUUID(),
    document:{view:'list',groupColumns:['hal'],columns:[{id:'hal',name:'Hal'},{id:'crew',name:'Ploeg'}],rows:[
      {id:'a',cells:{hal:'Oost',crew:{text:'Privé 1',comment:'Notitie 1'}}},
      {id:'b',cells:{hal:'Privé 2',crew:'Montage'}}
    ]}
  }});
  expect(res.ok(),await res.text()).toBe(true);
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.locator('[data-board]').selectOption(id);
  await board.getByRole('gridcell',{name:'Oost'}).click();
  await board.getByRole('gridcell',{name:'Montage'}).click({modifiers:['Control']});
  await board.locator('[data-act=print]').click();
  const preview=f.locator('dialog.pb-output'),doc=preview.frameLocator('iframe');
  await expect(doc.locator('tbody')).toContainText('Privé 1');
  await preview.locator('[name=scope]').selectOption('selection');
  await expect(doc.locator('tbody')).not.toContainText('Privé');
  await expect(doc.locator('tbody td')).toHaveText(['Oost','','','Montage']);
  await expect(preview.locator('[name=group]')).toBeHidden();
  await preview.locator('summary').click();
  await preview.locator('[data-cols] input').first().uncheck();
  await expect(doc.locator('tbody td')).toHaveText(['Montage']);
  await preview.locator('[name=scope]').selectOption('visible');
  await expect(doc.locator('tbody')).toContainText('Notitie 1');
});

test('one formatting rule keeps its nonadjacent rows and columns after sorting and Excel interchange',async({page})=>{
  const result=await page.evaluate(async()=>{
    const columns=['Links','Midden','Rechts'].map(id=>({id,name:id}));
    const rows=Array.from({length:132},(_,i)=>({id:'r'+i,cells:{Links:'1',Midden:'1',Rechts:'1'}}));
    const rule={id:'rule',rows:rows.filter((_,i)=>!(i%2)).map(r=>r.id),columns:['Links','Rechts'],operator:'equals',value:'1',style:{color:'#bbddff'}};
    const bytes=CWSBoardExcel.write({name:'Sortering',document:{columns,rows,conditionalFormats:[rule]}});
    const {document:d}=await (await CWSBoardExcel.open(bytes)).sheet(0);
    const style=CWSBoardFields.styleReader(d);
    return {rules:d.conditionalFormats.length,colors:d.rows.slice(0,2).map(row=>d.columns.map(col=>style(row,col.id).color||''))};
  });
  expect(result).toEqual({rules:1,colors:[['#bbddff','','#bbddff'],['','','']]});
});
