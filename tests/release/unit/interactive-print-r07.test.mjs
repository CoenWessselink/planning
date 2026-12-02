import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../../../js/core/interactive_planning.js',import.meta.url),'utf8');
function harness(){
  let email='planner-a@example.test',now=Date.parse('2026-12-01T10:00:00Z');
  const configs=[],toasts=[];
  class ReportDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const document={body:{dataset:{module:'afdelingsplanning-maand'}},addEventListener(){},createElement(){throw new Error('Opening a preview must not create native print output');}};
  const window={CWS:{getCurrentUser:()=>({email}),getState(){throw new Error('Report rendering must use its captured body');},setState(){throw new Error('Printing must not write business data');}},UI:{openPrintPreview:async config=>{configs.push(config);return config;},toast:message=>toasts.push(message)}};window.parent=window;
  const context=vm.createContext({window,document,URL,Date:ReportDate,location:{origin:'https://planning.example.test',href:'https://planning.example.test/layers/afdelingsplanning-maand.html',pathname:'/layers/afdelingsplanning-maand.html'},console});
  vm.runInContext(source,context);
  return {api:window.CWS_InteractivePlanning,window,configs,toasts,setUser:value=>{email=value;},setTime:value=>{now=Date.parse(value);}};
}

test('interactive reports open the shared workflow with a fixed calendar, scope and metadata snapshot',async()=>{
  const h=harness(),days=Array.from({length:35},(_,i)=>`<article class="cp-day${i===24?' nonwork':''}" data-day-date="${i}">Dag ${i+1}</article>`).join('');
  let content=`<section class="cp-month">${days}</section><p>Ada Planner · eigen selectie</p>`;
  const options={paper:'A3 landscape',subtitle:'Engineering · December 2026',extraCss:'<style>.report-note{color:#176be8}</style>'};
  await h.api.printHtml('Maand & planning',{toString:()=>content},options);
  assert.equal(h.configs.length,1);const config=h.configs[0],initial=config.render(config.defaults);
  assert.equal(config.key,'afdelingsplanning-maand');assert.equal(config.description,'Engineering · December 2026');
  assert.deepEqual(Array.from(config.fields[0].options,value=>value.value),['A4','A3','A2','A1','A0']);
  assert.deepEqual(Array.from(config.fields[1].options,value=>value.value),['landscape','portrait']);
  assert.match(initial,/<h1>Maand &amp; planning<\/h1>/);assert.equal((initial.match(/<article class="cp-day/g)||[]).length,35);
  assert.match(initial,/\.cp-day\.nonwork\{/);assert.match(initial,/\.cp-week-print thead\{display:table-header-group\}/);assert.match(initial,/\.no-print-ui,\.no-print,\.cp-planning-queue,button\{display:none!important\}/);
  assert.match(initial,/Ada Planner · eigen selectie/);assert.match(initial,/planner-a@example\.test/);assert.match(initial,/<style>\.report-note\{color:#176be8\}<\/style>/);assert.doesNotMatch(initial,/<img\b/);
  const originalDate=initial.match(/<td>Datum<\/td><td>(.*?)<\/td>/)[1];
  content='<p>Andere selectie</p>';options.subtitle='Andere afdeling';options.extraCss='<style>body{display:none}</style>';h.setUser('planner-b@example.test');h.setTime('2027-01-02T18:30:00Z');
  const changed=config.render({paper:'A4',orientation:'portrait'});
  assert.match(changed,/@page\{size:A4 portrait;/);assert.equal(changed.match(/<td>Datum<\/td><td>(.*?)<\/td>/)[1],originalDate);
  assert.match(changed,/Engineering · December 2026/);assert.match(changed,/planner-a@example\.test/);assert.match(changed,/Ada Planner · eigen selectie/);assert.equal((changed.match(/<article class="cp-day/g)||[]).length,35);
  assert.doesNotMatch(changed,/Andere selectie|Andere afdeling|planner-b@example\.test|body\{display:none/);
  assert.equal(changed.replace('size:A4 portrait;','size:A3 landscape;'),initial,'paper settings are the only difference from the captured document');
});

test('interactive returnHtml is read only and supports all five paper sizes in both orientations',()=>{
  const h=harness(),expected={A4:{portrait:'A4 portrait',landscape:'A4 landscape'},A3:{portrait:'A3 portrait',landscape:'A3 landscape'},A2:{portrait:'420mm 594mm',landscape:'594mm 420mm'},A1:{portrait:'594mm 841mm',landscape:'841mm 594mm'},A0:{portrait:'841mm 1189mm',landscape:'1189mm 841mm'}};
  for(const [paper,orientations] of Object.entries(expected))for(const [orientation,size] of Object.entries(orientations)){
    const body='<table class="cp-week-print"><tbody><tr><td>Laatste geselecteerde taak</td></tr></tbody></table>';
    const html=h.api.printHtml('Weekoverzicht',body,{paper:`${paper} ${orientation}`,returnHtml:true});
    assert.ok(html.includes(`@page{size:${size};margin:10mm}`),`${paper} ${orientation}`);assert.ok(html.includes(body));
  }
  assert.equal(h.configs.length,0);assert.match(h.api.printHtml('Ongeldig formaat','',{paper:'bad format',returnHtml:true}),/@page\{size:A4 portrait;/);
});

test('interactive preview failures are reported without falling back to an immediate print',async()=>{
  const h=harness();h.window.UI.openPrintPreview=async()=>{throw new Error('De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.');};
  await h.api.printHtml('Afdeling','<p>Vastgelegde gegevens</p>');assert.deepEqual(h.toasts,['De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.']);
});
