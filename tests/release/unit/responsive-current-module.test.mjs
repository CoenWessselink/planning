import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../../../js/core/responsive.js',import.meta.url),'utf8');
function activeNavigation(companyId,route,ids){
  const nodes=ids.map(id=>({dataset:{mobileApp:id},attributes:{},classList:{toggle(){}},setAttribute(key,value){this.attributes[key]=value;},removeAttribute(key){delete this.attributes[key];}}));
  const context=vm.createContext({window:{CWSCompany:{get:()=>({companyId})},CWS:{getCurrentUser:()=>({accessScope:'company'})},Router:{getActiveApp:()=>route}},document:{querySelectorAll:()=>nodes}});
  vm.runInContext(source+'\nCWS_Responsive.markActive();',context);
  return nodes.filter(node=>node.attributes['aria-current']==='page').map(node=>node.dataset.mobileApp);
}
test('customer phone planning routes highlight Planbord as the active primary shortcut',()=>{
  const ids=['projecten','gantt','capaciteit','instellingen','capaciteit-dagplanning'];
  for(const route of ['capaciteit-dagplanning','afdelingsplanning','afdelingsplanning-week','afdelingsplanning-maand','afdelingsplanning-dag'])assert.deepEqual(activeNavigation('customer',route,ids),['capaciteit-dagplanning']);
  assert.deepEqual(activeNavigation('customer','capaciteit',ids),['capaciteit']);
  assert.deepEqual(activeNavigation('customer','gantt',ids),['gantt']);assert.deepEqual(activeNavigation('customer','instellingen',ids),['instellingen']);
});
test('internal planning routes retain More without adding a separate primary shortcut',()=>{
  const ids=['dashboard','projecten','gantt','capaciteit','more'];
  assert.deepEqual(activeNavigation('internal','capaciteit-dagplanning',ids),['more']);assert.deepEqual(activeNavigation('internal','afdelingsplanning-week',ids),['more']);assert.deepEqual(activeNavigation('internal','capaciteit',ids),['capaciteit']);
});
