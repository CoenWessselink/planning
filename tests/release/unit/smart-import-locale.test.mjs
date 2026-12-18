import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=file=>fs.readFileSync(new URL('../../../'+file,import.meta.url),'utf8');
const catalog={};for(const file of ['locale-catalog.js','dayplanning_locale.js','smart-import-locale.js'])vm.runInNewContext(read('js/core/'+file),{window:{CWSLocale:{register(entries){Object.assign(catalog,entries);}}}});
function authoredLabels(){
  const labels=new Set(),literal=raw=>vm.runInNewContext(raw),quote="('(?:\\\\.|[^'\\\\])*'|\"(?:\\\\.|[^\"\\\\])*\")";
  for(const file of ['smart-import.js','smart-import-images.js']){
    const source=read('js/core/'+file);
    for(const match of source.matchAll(new RegExp('\\bt\\(\\s*'+quote,'g')))labels.add(literal(match[1]));
    // UI tuples have an identifier followed by a human label. Lowercase code
    // identifiers in routing, OCR language lists and field lists are not labels.
    for(const match of source.matchAll(new RegExp('\\[\\s*'+quote+'\\s*,\\s*'+quote,'g'))){const value=literal(match[2]);if(!/^[a-z][A-Za-z0-9_-]*$/.test(value))labels.add(value);}
    for(const match of source.matchAll(/\b(?:codes|qualityText|targets|labels)\s*=\s*(\{[^;]*?\})[;,]/g)){
      const entries=vm.runInNewContext('('+match[1]+')');for(const value of Object.values(entries))if(typeof value==='string')labels.add(value);
    }
    const steps=source.match(/\bsteps\s*=\s*(\[[^;]+?\]);/);if(steps)for(const step of vm.runInNewContext(steps[1]))labels.add(step);
  }
  const env={};vm.createContext(env);for(const file of ['smart-import-derived.js','smart-import-model.js'])vm.runInContext(read('js/core/'+file),env);for(const field of env.CWSSmartImportModel.fields)labels.add(field.label);
  for(const label of ['Afbeeldingen overnemen','Deze afbeelding herkennen','Werkbaar','Niet werkbaar','Opnieuw opslaan','Importeren','Volgende'])labels.add(label);
  return labels;
}
function languageContext(language){
  const document={documentElement:{lang:'nl'},cookie:'',readyState:'loading',querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
  const context={document,location:new URL('https://app.cws-planning.com/?lang='+language),localStorage:{getItem:()=>null,setItem(){}},history:{state:null,replaceState(){}},URL,Intl,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},addEventListener(){},dispatchEvent(){}};
  context.window=context;vm.createContext(context);for(const file of ['locale.js','locale-catalog.js','dayplanning_locale.js','smart-import-locale.js','smart-import-derived.js','smart-import-model.js'])vm.runInContext(read('js/core/'+file),context);return context;
}
test('all authored import messages, source controls, image controls and model fields have explicit English and German translations',()=>{
  const labels=authoredLabels();assert.ok(labels.size>250,'checks the complete authored import vocabulary');
  for(const source of labels)for(const language of ['en','de'])assert.equal(typeof catalog[source]?.[language],'string',source+' needs '+language);
  for(const language of ['en','de']){const env=languageContext(language);for(const source of labels){const translated=env.CWSLocale.t(source);assert.ok(translated.trim(),source);assert.equal(translated,catalog[source][language]);}assert.deepEqual(Array.from(env.CWSLocale.missing()),[]);}
});
test('new translations contain reviewed language text and preserve source names and leading-zero identities',()=>{
  let entries;vm.runInNewContext(read('js/core/smart-import-locale.js'),{window:{CWSLocale:{register(data){entries=data;}}}});
  const cognates={en:new Set(['Deadline','Later']),de:new Set(['Links','Rechts'])};
  for(const [source,translations]of Object.entries(entries))for(const language of ['en','de'])if(!cognates[language].has(source))assert.notEqual(translations[language],source,source+' must not be a self-mapping for '+language);
  for(const language of ['en','de']){
    const env=languageContext(language),M=env.CWSSmartImportModel,sheet=M.paste('Projectnummer\tProjectnaam\n0012\tBron kiezen'),record=M.records(sheet,M.recognize(sheet),{target:'projects'}).records[0];
    assert.equal(record.values.nr,'0012');assert.equal(record.values.name,'Bron kiezen');assert.equal(sheet.rows[1].values[1],'Bron kiezen');
    assert.equal(env.CWSLocale.t('Wat wil je meenemen?'),language==='en'?'What would you like to import?':'Was möchten Sie übernehmen?');
    assert.equal(env.CWSLocale.t('Afbeeldingen overnemen'),language==='en'?'Use images':'Bilder übernehmen');
    assert.equal(env.CWSLocale.t('Een kalendermaand'),language==='en'?'One calendar month':'Ein Kalendermonat');
  }
});
