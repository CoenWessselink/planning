import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';
test.use({storageState:internalCompanyStorage});
test('compare saved board publications after a third unsent edit',async({page,request,baseURL},info)=>{
  const post=async(path,data)=>{
    const res=await request.post(path,{data,headers:{Origin:baseURL}});
    expect(res.ok(),await res.text()).toBe(true);return res.json();
  };
  const id=crypto.randomUUID(),name='Montage vergelijking '+id.slice(0,4);
  for(const [index,text] of ['Oost','West','Later'].entries()){
    const updated=await post('/api/planboards',{action:index?'save':'create',boardId:id,name,version:index,requestId:crypto.randomUUID(),
      document:{view:'list',columns:[{id:'hal',name:'Hal'}],rows:[{id:'area',cells:{hal:text}}]}});
    if(index<2)await post('/api/planboard-revisions',{action:'publish',boardId:id,version:updated.board.version,
      presentation:{scope:'full-board',view:'list'},originalRecipients:[],pdfFileId:null,sendEmail:false,requestId:crypto.randomUUID()});
  }
  await page.goto('/index.html?app=planbord');
  const f=page.frameLocator('#appFrame');
  await f.getByRole('button',{name:'Bedrijfsplanborden'}).click();
  const board=f.getByRole('dialog',{name:'Bedrijfsplanborden'});
  await board.locator('select').first().selectOption(id);
  await expect(board.getByRole('gridcell').first()).toHaveText('Later');
  await board.locator('[data-act=revisions]').click();
  const dialog=f.locator('dialog.pb-revisions'),compare=dialog.getByRole('combobox',{name:'Vergelijken met'});
  await compare.selectOption('1');
  const section=dialog.locator('.pb-revision-compare');
  await expect(section).toContainText('R01 → R02');
  await expect(section).toContainText('Oost');
  await expect(section).toContainText('West');
  await expect(section).not.toContainText('Later');
  await section.evaluate(el=>el.scrollIntoView({block:'center'}));
  await dialog.screenshot({path:info.outputPath('compare.png')});
});
