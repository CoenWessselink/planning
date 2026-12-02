import fs from 'node:fs';
import vm from 'node:vm';

export async function browserStoreHarness(initial){
  const sessionValues=new Map([
    ['cws.local-test.r03:session',JSON.stringify({active:true,user:{role:'admin',email:'admin@example.invalid',name:'Test'}})],
    ['cws.local-test.r03:state',JSON.stringify(initial)]
  ]);
  const storage=values=>({getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),key:index=>[...values.keys()][index],get length(){return values.size;}});
  const location={href:'http://127.0.0.1/app/',origin:'http://127.0.0.1',hostname:'127.0.0.1',protocol:'http:',search:''};
  const window={location,frames:[],addEventListener(){},CWS:{},CWSCompany:{get:()=>({company:{name:'Test',role:'admin',moduleIds:['projecten']}})}};
  const document={addEventListener(){},querySelectorAll(){return[];}};
  const context=vm.createContext({window,location,document,localStorage:storage(new Map()),sessionStorage:storage(sessionValues),console,URL,URLSearchParams,Date,Map,Set,Math,structuredClone,TextEncoder,TextDecoder,performance,setTimeout(){return 1;},clearTimeout(){}});
  for(const name of ['project_status_model.js','project_lifecycle_model.js','gantt-hierarchy.js'])vm.runInContext(fs.readFileSync('js/core/'+name,'utf8'),context);
  window.CWS_ProjectStatusModel=context.CWS_ProjectStatusModel;window.CWS_ProjectLifecycleModel=context.CWS_ProjectLifecycleModel;
  vm.runInContext(fs.readFileSync('js/core/store.js','utf8'),context);
  vm.runInContext(fs.readFileSync('js/core/capacity-r02-model.js','utf8'),context);
  await window.CWS.init();
  const CWS=window.CWS,state=CWS.normalizeState(structuredClone(initial));CWS.recalculateCapacityFromGantt(state);
  return {CWS,state,M:window.CWS_CapacityModel,sessionValues};
}
