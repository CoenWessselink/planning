import {test,expect} from '@playwright/test';
import {internalCompanyStorage} from '../helpers/internal-company.mjs';

test.use({storageState:internalCompanyStorage});

// The only dates on a normal sheet are in the heading. The bars are plain
// coloured CSS boxes, independent of the CWS exporter and its SVG markup.
function schedule({undated=false,explicit=false,weeks=false,partial=false,split=false}={}) {
  const scale=weeks?['W52 2026','W53 2026','W01 2027','W02 2027','W03 2027','W04 2027','W05 2027','W06 2027']:
    partial?['28-12','29-12','30-12','31-12','01-01-2027','02-01','03-01','04-01']:
    undated?['ma','di','wo','do','vr','za','zo','ma']:
    ['28-12-2026','29-12-2026','30-12-2026','31-12-2026','01-01-2027','02-01-2027','03-01-2027','04-01-2027'];
  const tasks=[
    ['Opmeten',0,1,'#2756b3'],
    ['Tekenwerk',1,3,'#c5481e'],
    ['Productie',3,4,'#118040'],
    ['Oplevering',7,1,'#783cc0']
  ];
  return `<!doctype html><style>
    @page{size:1510px 580px;margin:0}
    body{margin:32px;font:18px Arial}
    section{display:grid;grid-template-columns:108px 184px ${explicit?'126px 126px ':''}repeat(8,110px);height:84px;align-items:center;position:relative}
    section div{height:100%;display:grid;align-items:center;border:1px solid #718398;text-align:center}
    section:first-child{font-weight:bold;font-size:16px}
    i{position:absolute;height:34px;border-radius:4px}
  </style>
  <section>${['Taak-ID','Taak',...(explicit?['Startdatum','Einddatum']:[]),...scale].map(t=>'<div>'+t+'</div>').join('')}</section>
  ${tasks.map(([name,offset,days,colour],i)=>`<section><div>A${i+1}</div><div>${name}</div>
    ${explicit?'<div>14-01-2027</div><div>15-01-2027</div>':''}${'<div></div>'.repeat(8)}
    ${split&&i===1?'<i style="left:402px;width:110px;background:#c5481e"></i><i style="left:622px;width:110px;background:#c5481e"></i>':
      `<i style="left:${292+(explicit?252:0)+110*offset}px;width:${110*days}px;background:${colour}"></i>`}
  </section>`).join('')}`;
}

async function readSchedule(page,options) {
  const source=await page.context().newPage();
  await source.setContent(schedule(options));
  const pdf=await source.pdf({preferCSSPageSize:true,printBackground:true});
  await source.close();

  await page.goto('/index.html?app=gantt');
  await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
  await page.locator('#workspaceImport').click();
  await expect(page.locator('.cws-smart-import[open] [data-si-file]')).toBeAttached();
  return page.evaluate(async data=>{
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'Planner.pdf',{type:'application/pdf'});
    const {sheets}=await CWSImportPDF.read(file);
    try {
      if(sheets.length!==1)throw Error('Expected a single sheet from the PDF');
      const [sheet]=sheets;
      const {mapping,headerRow}=CWSSmartImportModel.recognize(sheet);
      const fields=Object.entries(mapping);
      if(sheet.pdfTimeline?.conflicts){
        for(const row of sheet.rows.slice(1)){
          if(!fields.filter(([,field])=>['start','end'].includes(field)).every(([k])=>row.ocrReviewRequired.includes(+k)))throw Error('Missing date review');
        }
      }
      const cell=(row,name)=>row.values[fields.find(([,field])=>field===name)?.[0]];
      const date=(row,name)=>{
        const value=cell(row,name);
        if(!value)return null;
        return CWSSmartImportModel.date(value).value||'invalid';
      };
      return sheet.rows.filter(row=>row.rowNo>headerRow).map(row=>[
        cell(row,'task'),date(row,'start'),date(row,'end')
      ]);
    } finally {
      await CWSSmartImportImages.release();
    }
  },pdf.toString('base64'));
}

test('External PDF bars map to inclusive calendar dates at both edges and across New Year',async({page})=>{
  expect(await readSchedule(page)).toEqual([
    ['Opmeten','2026-12-28','2026-12-28'],
    ['Tekenwerk','2026-12-29','2026-12-31'],
    ['Productie','2026-12-31','2027-01-03'],
    ['Oplevering','2027-01-04','2027-01-04']
  ]);
});

test('Weekday names alone give no absolute start or end dates for PDF bars',async({page})=>{
  expect(await readSchedule(page,{undated:true})).toEqual([
    ['Opmeten',null,null],['Tekenwerk',null,null],['Productie',null,null],['Oplevering',null,null]
  ]);
});

test('Explicit PDF dates take precedence over conflicting graphical bars',async({page})=>{
  expect(await readSchedule(page,{explicit:true})).toEqual(
    ['Opmeten','Tekenwerk','Productie','Oplevering'].map(name=>[name,'2027-01-14','2027-01-15'])
  );
});

test('ISO week columns cover the whole final week, including a 53-week year',async({page})=>{
  expect(await readSchedule(page,{weeks:true})).toEqual([
    ['Opmeten','2026-12-21','2026-12-27'],['Tekenwerk','2026-12-28','2027-01-17'],
    ['Productie','2027-01-11','2027-02-07'],['Oplevering','2027-02-08','2027-02-14']
  ]);
});

test('A later year anchor resolves shorter labels across New Year',async({page})=>{
  expect(await readSchedule(page,{partial:true})).toEqual([
    ['Opmeten','2026-12-28','2026-12-28'],['Tekenwerk','2026-12-29','2026-12-31'],
    ['Productie','2026-12-31','2027-01-03'],['Oplevering','2027-01-04','2027-01-04']
  ]);
});

test('Separate bars are never silently merged into a continuous schedule',async({page})=>{
  const rows=await readSchedule(page,{split:true});
  expect(rows[1]).toEqual(['Tekenwerk',null,null]);
  expect(rows[2]).toEqual(['Productie','2026-12-31','2027-01-03']);
});
