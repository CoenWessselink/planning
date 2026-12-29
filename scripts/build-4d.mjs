import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join,basename} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {staticOCCT} from './occt-static.mjs';

// Workers and WASM are same-origin, loaded only when a model is opened.
export async function build4D(root, output) {
  const vendor = join(output, 'assets/4d/vendor');
  await mkdir(vendor, {recursive:true});
  // Frozen rvt-rs WebAssembly. Both the project and its derived geometry
  // stay in the local worker. Builds do not download code from a viewer site.
  const sourceRvt=join(root,'scripts/rvt');
  const rvt=gunzipSync(await readFile(join(sourceRvt,'rvt.wasm.gz')),{maxOutputLength:18247228});
  const js=await readFile(join(sourceRvt,'rvt-bindings.js'));
  const hash=b=>createHash('sha256').update(b).digest('hex');
  if(hash(rvt)!=='2f6d55bc5a031b6afa2d5d7c4ae66ac36bccf4e76f6db827e519b68a3bf3f2b2'||
     hash(js)!=='6ff98c9db40c02fa2aa9693d370ff9f74de5f886115036a769509700199c13f2')throw Error('RVT reader does not match the reviewed build');
  await writeFile(join(vendor,'rvt-2f6d55bc.wasm'),rvt);
  await writeFile(join(vendor,'rvt-bindings.js'),js);
  await cp(join(sourceRvt,'LICENSE.txt'),join(vendor,'license.rvt.txt'));
  await cp(join(sourceRvt,'NOTICE.txt'),join(vendor,'notice.rvt.txt'));
  for (const file of [
    'web-ifc/web-ifc-api-iife.js', 'web-ifc/web-ifc.wasm', 'web-ifc/LICENSE.md',
    ...['occt-import-js.js','occt-import-js.wasm','license.occt-import-js.txt','license.occt.txt'].map(f=>'occt-import-js/dist/'+f)
  ]) {
    const source=join(root,'node_modules',file);
    const destination=join(vendor,file.endsWith('.md')?'license.web-ifc.txt':basename(file));
    if(file.endsWith('/occt-import-js.js')){
      await writeFile(destination,staticOCCT(await readFile(source,'utf8')));
    }else await cp(source,destination);
  }
}
