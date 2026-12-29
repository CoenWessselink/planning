import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join,basename} from 'node:path';
import {staticOCCT} from './occt-static.mjs';

// Workers and WASM are same-origin, loaded only when a model is opened.
export async function build4D(root, output) {
  const vendor = join(output, 'assets/4d/vendor');
  await mkdir(vendor, {recursive:true});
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
