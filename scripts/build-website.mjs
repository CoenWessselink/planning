import {cp,mkdir,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root=process.cwd(),out=path.join(root,'dist-website');
const result=spawnSync(process.execPath,['website/generate.mjs'],{cwd:root,env:process.env,stdio:'inherit'});
if(result.status!==0)process.exit(result.status||1);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
await cp(path.join(root,'website/public'),out,{recursive:true});
await mkdir(path.join(out,'assets'),{recursive:true});
await cp(path.join(root,'assets/website'),path.join(out,'assets/website'),{recursive:true});
await cp(path.join(root,'assets/fonts'),path.join(out,'assets/fonts'),{recursive:true});
await cp(path.join(root,'assets/legal'),path.join(out,'assets/legal'),{recursive:true});
// The public site needs only the shared presentation-language helper; keep all
// application state, routing and company modules out of this deployment.
await mkdir(path.join(out,'js/core'),{recursive:true});
await cp(path.join(root,'js/core/locale.js'),path.join(out,'js/core/locale.js'));
await cp(path.join(root,'_headers'),path.join(out,'_headers'));
await writeFile(path.join(out,'_routes.json'),JSON.stringify({version:1,include:['/api/auth-methods','/api/billing/catalog','/api/billing/methods','/api/billing/webhook','/api/enquiries','/api/demo/request','/assets/website/product-demo.mp4'],exclude:[]},null,2)+'\n');
const origin=process.env.CWS_APP_ORIGIN||process.env.CWS_APP_URL;
if(origin){
  const parsed=new URL(origin);
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/')throw new Error('Ongeldige app-origin.');
  await writeFile(path.join(out,'_redirects'),['/app/* '+parsed.origin+'/app/:splat 302','/beheer/* '+parsed.origin+'/beheer/:splat 302','/uitnodiging/* '+parsed.origin+'/uitnodiging/:splat 302'].join('\n')+'\n');
}
const files=[];
async function walk(dir){for(const item of await readdir(dir,{withFileTypes:true})){const absolute=path.join(dir,item.name);if(item.isDirectory())await walk(absolute);else files.push(path.relative(out,absolute).split(path.sep).join('/'));}}
await walk(out);
const errors=[];
for(const name of files){
  if(/\.(sql|sqlite|db|env|toml|zip|log)$/i.test(name)||/(^|\/)(node_modules|functions|migrations|scripts|tests|\.git)(\/|$)/.test(name))errors.push('Niet-openbaar bestand: '+name);
  if(!name.endsWith('.html'))continue;
  const text=await readFile(path.join(out,name),'utf8');
  for(const [,url] of text.matchAll(/(?:src|href|poster)=["']([^"'#?]+)(?:[?#][^"']*)?["']/gi)){
    if(/^(https?:|data:|mailto:|tel:|blob:)/.test(url))continue;
    if(['/app/','/beheer/','/inloggen/','/uitnodiging/'].some(route=>url.startsWith(route)))continue;
    const target=path.resolve(out,url.startsWith('/')?url.slice(1):path.join(path.dirname(name),url));
    if(!target.startsWith(out+path.sep)&&target!==out){errors.push(name+' buiten output: '+url);continue;}
    try{await stat(target);}catch{errors.push(name+' ontbrekende verwijzing: '+url);}
  }
}
if(errors.length)throw new Error(errors.join('\n'));
console.log(`Openbare website gecontroleerd: ${files.length} bestanden; uitvoer ${out}`);
