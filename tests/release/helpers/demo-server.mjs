import {createServer} from 'node:http';
import {cp,mkdir,mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {D1Sqlite,applyMigrations} from './d1-sqlite.mjs';
import {buildDemo} from '../../../scripts/build-demo.mjs';
import * as authMethods from '../../../functions/api/auth-methods.js';
import * as demoRequest from '../../../functions/api/demo/request.js';
import * as websiteMiddleware from '../../../functions/_middleware.js';
import * as gatewayMiddleware from '../../../demo/functions/_middleware.js';
import * as exchange from '../../../demo/functions/api/demo/exchange.js';
import * as session from '../../../demo/functions/api/demo/session.js';
import * as sector from '../../../demo/functions/api/demo/sector.js';
import {DEMO_COOKIE,DEMO_SESSION_SECONDS} from '../../../demo/functions/_demo_core.js';

const ROOT=path.resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.mp4':'video/mp4','.vtt':'text/vtt','.wasm':'application/wasm'};

async function staticResponse(directory,request){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const url=new URL(request.url);let relative;
  try{relative=decodeURIComponent(url.pathname).replace(/^\/+/, '');}catch{return new Response('Bad request',{status:400});}
  if(!relative||relative.endsWith('/'))relative+='index.html';
  const filename=path.resolve(directory,relative);
  if(!filename.startsWith(directory+path.sep))return new Response('Forbidden',{status:403});
  try{
    if(!(await stat(filename)).isFile())return new Response('Not found',{status:404});
    const bytes=await readFile(filename);
    return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':TYPES[path.extname(filename)]||'application/octet-stream','Cache-Control':'no-store'}});
  }catch{return new Response('Not found',{status:404});}
}
async function webRequest(nodeRequest,origin){
  const headers=new Headers();
  for(const [name,value] of Object.entries(nodeRequest.headers)){
    if(Array.isArray(value))value.forEach(item=>headers.append(name,item));
    else if(value!==undefined)headers.set(name,String(value));
  }
  const method=nodeRequest.method||'GET';let body;
  if(!['GET','HEAD'].includes(method)){
    const chunks=[];for await(const chunk of nodeRequest)chunks.push(chunk);
    body=Buffer.concat(chunks);
  }
  return new Request(new URL(nodeRequest.url,origin),{method,headers,...(body===undefined?{}:{body})});
}
async function send(nodeResponse,response,method){
  nodeResponse.statusCode=response.status;
  for(const [name,value] of response.headers)if(name.toLowerCase()!=='set-cookie')nodeResponse.setHeader(name,value);
  const cookies=response.headers.getSetCookie();if(cookies.length)nodeResponse.setHeader('Set-Cookie',cookies);
  nodeResponse.end(method==='HEAD'||[204,304].includes(response.status)?undefined:Buffer.from(await response.arrayBuffer()));
}
function endpoint(module,context){
  const method=context.request.method;
  const name='onRequest'+(method==='HEAD'?'Get':method[0]+method.slice(1).toLowerCase());
  return (module[name]||module.onRequest)(context);
}
async function listen(server){
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return server.address().port;
}
async function close(server){
  if(!server?.listening)return;
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
}

/** Real production handlers and builds, with loopback HTTP and isolated D1-compatible databases. */
export async function startDemoGatewayHarness(){
  const directory=await mkdtemp(path.join(os.tmpdir(),'cws-real-demo-gateway-'));
  const mainDb=new D1Sqlite(),demoDb=new D1Sqlite();
  const requests=[],failures=[],handoffs=new Map();let publicOrigin,demoOrigin,environment,websiteServer,demoServer,stopped=false;
  const pending=new Set();
  const waitUntil=action=>{
    const task=Promise.resolve(action).catch(()=>failures.push({surface:'background',error:'Local demo task failed'})).finally(()=>pending.delete(task));
    pending.add(task);
  };
  const settle=async()=>{while(pending.size)await Promise.all([...pending]);};
  const websiteOutput=path.join(directory,'website-build','dist-website'),demoOutput=path.join(directory,'dist-demo');
  const stop=async()=>{
    if(stopped)return;stopped=true;
    await settle();
    await Promise.all([close(websiteServer),close(demoServer)]);
    mainDb.close();demoDb.close();handoffs.clear();await rm(directory,{recursive:true,force:true,maxRetries:5,retryDelay:200});
  };
  try{
    applyMigrations(mainDb,ROOT);applyMigrations(demoDb,path.join(ROOT,'demo'));
    // A nonempty main planning makes accidental replacement observable.
    const original=mainDb.sqlite.prepare("SELECT state_json,version FROM app_state WHERE tenant_id='internal' AND state_key='main'").get();
    const state=JSON.parse(original.state_json);
    state.projects={order:['MAIN-KEEP'],byId:{'MAIN-KEEP':{id:'MAIN-KEEP',name:'Fictieve hoofdplanning behouden',nr:'MAIN-KEEP'}},deptHours:[]};
    const serialized=JSON.stringify(state),version=original.version+1;
    await mainDb.batch([
      mainDb.prepare("INSERT INTO app_state_commits(tenant_id,state_key,version,parent_version,state_json,checksum,bytes,created_by) VALUES('internal','main',?,?,?,?,?,'gateway-fixture@example.test')")
        .bind(version,original.version,serialized,createHash('sha256').update(serialized).digest('hex'),Buffer.byteLength(serialized)),
      mainDb.prepare("UPDATE app_state SET state_json=?,version=?,updated_by='gateway-fixture@example.test' WHERE tenant_id='internal' AND state_key='main'").bind(serialized,version)
    ]);
    const snapshotMain=()=>{
      const mutable=new Set(['cws_enquiries','cws_demo_requests','cws_enquiry_rate']);
      const tables=mainDb.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row=>row.name).filter(name=>!mutable.has(name));
      const rows=Object.fromEntries(tables.map(name=>{
        let records=mainDb.sqlite.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'" ORDER BY rowid').all();
        if(name==='cws_inbox_notifications'){
          // A real website demo request also stores its unsent internal receipt.
          // Keep unrelated notifications and every claim/send visible to this guard.
          const request=mainDb.sqlite.prepare("SELECT 1 FROM cws_demo_requests d JOIN cws_enquiries e ON e.id=d.enquiry_id WHERE d.enquiry_id=? AND e.interest='demo'");
          records=records.filter(row=>!(row.source_kind==='demo'&&row.id==='demo:'+row.source_id&&row.recipient==='info@cws-planning.nl'&&row.status==='pending'&&
            row.claim_id===null&&row.message_id===null&&row.attempted_at===null&&row.completed_at===null&&request.get(row.source_id)));
        }
        if(name==='cws_demo_activations'){
          // Ignore only a completed local receipt for the exact submitted
          // request and committed demo session. Unexpected rows or any real
          // mail claim/delivery still fail the main-database comparison.
          const request=mainDb.sqlite.prepare("SELECT 1 FROM cws_demo_requests d JOIN cws_enquiries e ON e.id=d.enquiry_id WHERE d.enquiry_id=? AND e.interest='demo'");
          const session=demoDb.sqlite.prepare('SELECT 1 FROM demo_sessions WHERE enquiry_id=? AND created_at=? AND expires_at=?');
          records=records.filter(row=>!(row.mail_status==='not_configured'&&row.activated_at>0&&row.ends_at===row.activated_at+DEMO_SESSION_SECONDS&&
            request.get(row.enquiry_id)&&session.get(row.enquiry_id,row.activated_at,row.ends_at)));
        }
        return [name,records];
      }));
      return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    };
    const mainBefore=snapshotMain();
    const handler=(surface)=>async(nodeRequest,nodeResponse)=>{
      const origin=surface==='website'?publicOrigin:demoOrigin;
      try{
        const request=await webRequest(nodeRequest,origin),url=new URL(request.url);
        const context={request,env:surface==='website'?{...environment,DB:mainDb}:{...environment,DEMO_DB:demoDb},params:{},data:{},waitUntil};
        const next=async()=>{
          if(surface==='website'&&url.pathname==='/api/auth-methods'){
            return endpoint(authMethods,{...context,env:{...context.env,CWS_LOCAL_AUTH_BYPASS:'true',CWS_SIGN_IN_CODE_ENABLED:true,
              CWS_ACCESS_LOGIN_METHODS:[{type:'passkeys',enabled:true},{type:'google',enabled:true},{type:'oidc',purpose:'cws-password',enabled:true}]}});
          }
          if(surface==='website'&&url.pathname==='/api/demo/request')return endpoint(demoRequest,context);
          if(surface==='demo'){
            const module=new Map([['/api/demo/exchange',exchange],['/api/demo/session',session],['/api/demo/sector',sector]]).get(url.pathname);
            if(module)return endpoint(module,context);
          }
          if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return Response.json({ok:false,code:'LOCAL_ROUTE_NOT_AVAILABLE'},{status:404});
          return staticResponse(surface==='website'?websiteOutput:demoOutput,request);
        };
        const response=await (surface==='website'?websiteMiddleware:gatewayMiddleware).onRequest({...context,next});
        // Observe the actual response in test memory. Chromium discards its
        // response body after this cross-origin navigation; no response changes.
        const activation=surface==='website'&&url.pathname==='/api/demo/request'&&request.headers.get('X-CWS-Demo-Activation')==='1';
        if(surface==='website'&&url.pathname==='/api/demo/request'&&!activation&&response.ok&&response.status!==204){
          const value=await response.clone().json();if(value.handoffUrl)handoffs.set(value.id,value);
        }
        // Never record request bodies, grant fragments, cookies or contact details.
        requests.push({surface,method:request.method,path:url.pathname,status:response.status,activation,hasDemoCookie:(request.headers.get('cookie')||'').includes(DEMO_COOKIE+'=')});
        await send(nodeResponse,response,request.method);
      }catch(error){
        failures.push({surface,error:String(error)});
        if(!nodeResponse.headersSent)nodeResponse.writeHead(500,{'Content-Type':'text/plain'});
        nodeResponse.end('Local demo harness failure');
      }
    };
    websiteServer=createServer(handler('website'));demoServer=createServer(handler('demo'));
    const [websitePort,demoPort]=await Promise.all([listen(websiteServer),listen(demoServer)]);
    // Separate hosts model a real host-only demo cookie, even on loopback.
    publicOrigin='http://localhost:'+websitePort;demoOrigin='http://127.0.0.1:'+demoPort;
    environment={CWS_MAIL_PROVIDER:'none',CWS_PUBLIC_URL:publicOrigin,CWS_DEMO_URL:demoOrigin,CWS_DEMO_SIGNING_SECRET:'local-only-'+crypto.randomUUID()+crypto.randomUUID()};
    const buildRoot=path.join(directory,'website-build');
    await Promise.all([
      mkdir(path.join(buildRoot,'scripts'),{recursive:true}),
      mkdir(path.join(buildRoot,'functions'),{recursive:true}),
      mkdir(path.join(buildRoot,'js/core'),{recursive:true}),
      mkdir(path.join(buildRoot,'css'),{recursive:true}),
      mkdir(path.join(buildRoot,'website'),{recursive:true}),
      mkdir(path.join(buildRoot,'assets'),{recursive:true})
    ]);
    await Promise.all([
      // Copy the same source modules and PDF assets that the website builder imports.
      ...['scripts/r07.mjs','scripts/r08.mjs','scripts/r09.mjs','js/core/import_excel.js',
          'node_modules/jspdf/dist/jspdf.umd.min.js','node_modules/jspdf/LICENSE']
        .map(file=>cp(path.join(ROOT,file),path.join(buildRoot,file))),
      cp(path.join(ROOT,'scripts/build-website.mjs'),path.join(buildRoot,'scripts/build-website.mjs')),
      cp(path.join(ROOT,'scripts/growth'),path.join(buildRoot,'scripts/growth'),{recursive:true}),
      cp(path.join(ROOT,'functions/_website-routing.js'),path.join(buildRoot,'functions/_website-routing.js')),
      cp(path.join(ROOT,'js/core/locale.js'),path.join(buildRoot,'js/core/locale.js')),
      cp(path.join(ROOT,'js/core/trial-start.js'),path.join(buildRoot,'js/core/trial-start.js')),
      cp(path.join(ROOT,'css/trial-start.css'),path.join(buildRoot,'css/trial-start.css')),
      // Build the current authored website, including imported shared examples
      // and customer statements. Never reuse generated pages from another build.
      cp(path.join(ROOT,'website'),path.join(buildRoot,'website'),{recursive:true,
        filter:source=>source!==path.join(ROOT,'website/public')&&!source.startsWith(path.join(ROOT,'website/public')+path.sep)}),
      cp(path.join(ROOT,'assets/website'),path.join(buildRoot,'assets/website'),{recursive:true}),
      cp(path.join(ROOT,'assets/legal'),path.join(buildRoot,'assets/legal'),{recursive:true}),
      cp(path.join(ROOT,'assets/fonts'),path.join(buildRoot,'assets/fonts'),{recursive:true}),
      cp(path.join(ROOT,'_headers'),path.join(buildRoot,'_headers')),
      buildDemo({root:ROOT,output:demoOutput,publicOrigin})
    ]);
    const built=spawnSync(process.execPath,['scripts/build-website.mjs'],{cwd:buildRoot,env:{...process.env,CWS_PUBLIC_ORIGIN:publicOrigin,CWS_APP_ORIGIN:'',CWS_APP_URL:'',CWS_DEMO_URL:demoOrigin,CWS_PUBLIC_INDEXING:'false'},encoding:'utf8'});
    if(built.status!==0)throw new Error('Temporary real website build failed: '+built.stderr+ built.stdout);
    return {publicOrigin,demoOrigin,mainDb,demoDb,requests,failures,mainBefore,snapshotMain,handoffFor:id=>handoffs.get(id),settle,stop};
  }catch(error){await stop();throw error;}
}
