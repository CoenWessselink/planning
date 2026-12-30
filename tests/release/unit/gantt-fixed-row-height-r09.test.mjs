import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const PAPERS=[['A4',297,210],['A3',420,297],['A2',594,420],['A1',841,594],['A0',1189,841]];
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(count){
  return {project:{id:'fixed-height',name:'Vaste regelhoogte'},rows:[
    {id:'PH',name:'Productiefase',type:'summary',level:0,department:'Productie',labels:{before:'Begin fase',inside:'Fase',after:'Einde fase'}},
    ...Array.from({length:count},(_,index)=>({id:'T'+index,name:'Werkregel '+index,type:'task',parent:'PH',level:1,department:'Productie',color:'#176be8',start:'2026-12-01',end:'2026-12-14',workdays:10}))
  ]};
}
function renderer(source){
  const document={readyState:'complete',addEventListener(){},getElementById:id=>['boardWrap','chartPane','tableRows'].includes(id)?{}:null};
  const window={location:{origin:'https://planning.example.test'},CWS:{getState:()=>({settings:{calendar:{}}})},CWSCompany:{get:()=>({companyId:'co_test',company:{name:'Testbedrijf'}})},CWS_GANTT_PRINT_SOURCE:{getBwsPrintModel:()=>copy(source)}};
  window.parent=window;
  vm.runInContext(fs.readFileSync(new URL('../../../js/core/gantt-r02-print.js',import.meta.url),'utf8'),vm.createContext({window,document,Date,Map,Set,Math,URL,console}));
  return window.CWS_BWS_A3_PRINT;
}
function rectangles(html){
  return [...html.matchAll(/<rect\b([^>]*)>/g)].map(([,attributes])=>Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,key,value])=>[key,value])));
}

for(const [paper,width,height] of PAPERS)test(`${paper}: small and ordinary Gantt rows stay 8 mm; dense plans only shrink into one page`,()=>{
  const measurements=[];
  for(const tasks of [1,8,160]){
    const source=fixture(tasks),before=JSON.stringify(source),api=renderer(source),model=api.buildPrintModel();
    // Deliberately pass old multipage settings: these cannot change the user's
    // one-sheet contract or remove any source row to achieve the fixed height.
    const html=api.buildPrintHtml(model,{paper,layout:'pages',maxRows:1,maxDays:1,scale:'week'});
    assert.equal((html.match(/<section class="gantt-print-page"/g)||[]).length,1);
    assert.equal((html.match(/data-print-cell="name"/g)||[]).length,tasks+1);
    assert.equal((html.match(/data-task-bar=/g)||[]).length,tasks);
    const [{range}]=api.printPages(model,{paper,scale:'week'});
    assert.ok(range.start<'2026-11-24'&&range.end>'2026-12-21','include both phase labels beyond the calendar week margins');
    assert.ok(html.includes('data-range-start="'+range.start+'"')&&html.includes('data-range-end="'+range.end+'"'));
    const rects=rectangles(html),rows=rects.filter(rect=>rect.stroke==='#555'&&Number(rect.x)===4);
    assert.equal(rows.length,tasks+2,'every task, the phase and the blank final row remain');
    const physicalScale=Math.min(width/420,height/297),mm=Number(rows[0].height)*physicalScale;
    for(let i=0;i<rows.length;i++){
      assert.ok(Math.abs(Number(rows[i].height)*physicalScale-mm)<1e-8,'all table rows have the same physical height');
      if(i)assert.ok(Math.abs(Number(rows[i].y)-Number(rows[i-1].y)-Number(rows[i-1].height))<1e-8,'rows stay contiguous');
    }
    measurements.push(mm);
    if(tasks<160){
      assert.ok(Math.abs(mm-8)<1e-8,`${tasks} tasks must remain 8 mm, got ${mm}`);
      assert.match(html,/data-label-summary="1"/,'the fixture includes real phase text within the fixed-height row');
      const points=[...html.matchAll(/<text\b[^>]*font-size="([\d.e+-]+)"[^>]*>([^<]+)<\/text>/g)].map(([,font])=>Number(font)*physicalScale*72/25.4);
      assert.ok(Math.min(...points)>=7,`${tasks} tasks: every ordinary label, including the phase, remains at least 7 pt`);
    }
    else assert.ok(mm>0&&mm<8,'only the dense plan needs a smaller row height');
    for(const rect of rects){
      assert.ok(Number(rect.x)>=0&&Number(rect.x)+Number(rect.width)<=420.001);
      assert.ok(Number(rect.y)>=0&&Number(rect.y)+Number(rect.height)<=297.001,'including the last row, both calendars and legend');
    }
    assert.equal(JSON.stringify(source),before,'printing never changes the source planning');
  }
  assert.ok(Math.abs(measurements[0]-measurements[1])<1e-8,'a small project does not stretch to use the page height');
});
