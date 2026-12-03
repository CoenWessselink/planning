import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

test('public and portal catalogs have both translations and preserve every authored data placeholder',async()=>{
  const entries={};
  const context={window:{CWSLocale:{register:values=>Object.assign(entries,values)}}};
  for(const file of ['assets/website/locale-catalog.js','assets/website/locale-dynamic.js','js/portal/locale-catalog.js']){
    vm.runInNewContext(await readFile(new URL('../../../'+file,import.meta.url),'utf8'),context,{filename:file});
  }
  assert.ok(Object.keys(entries).length>2100,'The complete public and portal catalogs are included.');
  const slots=text=>[...new Set([...text.matchAll(/\{([\w]+)\}/g)].map(match=>match[1]))].sort();
  for(const [source,translations] of Object.entries(entries))for(const language of ['de','en']){
    assert.equal(typeof translations[language],'string',language+' missing: '+source);
    assert.ok(translations[language].trim(),language+' empty: '+source);
    assert.deepEqual(slots(translations[language]),slots(source),language+' altered data slots: '+source);
  }
  // Breadcrumbs are generated from the page manifest, including private routes,
  // so their labels must be covered independently of authored template nodes.
  const pages=JSON.parse(await readFile(new URL('../../../website/pages.json',import.meta.url),'utf8'));
  for(const page of pages)for(const language of ['de','en']){
    const label=page.label||page.title.split(' | ')[0];
    assert.ok(entries[label]?.[language]?.trim(),language+' missing generated page label: '+label);
  }
});
