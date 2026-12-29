import {build4D} from './build-4d.mjs';
import { cp, mkdir, rm, stat, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {splitAppCatalogs} from './split-app-catalogs.mjs';
import {bundleAppAssets} from './bundle-app-assets.mjs';
import {buildOfflineReader} from './offline-reader.mjs';

const root = process.cwd();
const dist = path.join(root, "dist");
const allowlist = ["index.html", "_headers", "assets", "css", "js", "layers"];

await rm(dist, { recursive:true, force:true });
await mkdir(dist, { recursive:true });

for (const entry of allowlist) {
  const source = path.join(root, entry);
  try {
    const info = await stat(source);
    await cp(source, path.join(dist, entry), { recursive:info.isDirectory(), force:true });
  } catch (error) {
    if (entry === "_headers") throw new Error("_headers ontbreekt; veilige build afgebroken.");
    throw error;
  }
}

// Only the revision export downloads the vector PDF renderer.
const vectorVendor=path.join(dist,"assets","revision-pdf");
await mkdir(vectorVendor,{recursive:true});
for(const [pkg,file] of [["jspdf","jspdf.umd.min.js"],["svg2pdf.js","svg2pdf.umd.min.js"]]){
  await cp(path.join(root,"node_modules",pkg,"dist",file),path.join(vectorVendor,file));
  await cp(path.join(root,"node_modules",pkg,"LICENSE"),path.join(vectorVendor,pkg+"-LICENSE.txt"));
}

// OCR runs locally in a worker. Ship its pinned engine and languages on the
// same origin; customer images are never sent to a CDN or an OCR service.
const ocrVendor=path.join(dist,"assets","ocr","v7.0.0-data1.0.0");
await mkdir(path.join(ocrVendor,"core"),{recursive:true});
await mkdir(path.join(ocrVendor,"lang"),{recursive:true});
for(const file of ["tesseract.min.js","worker.min.js","tesseract.min.js.LICENSE.txt","worker.min.js.LICENSE.txt"])
  await cp(path.join(root,"node_modules","tesseract.js","dist",file),path.join(ocrVendor,file));
for(const file of (await readdir(path.join(root,"node_modules","tesseract.js-core"))).filter(name=>/^tesseract-core(?:-(?:relaxedsimd|simd))?(?:-lstm)?\.wasm\.js$/.test(name)))
  await cp(path.join(root,"node_modules","tesseract.js-core",file),path.join(ocrVendor,"core",file));
await cp(path.join(root,"node_modules","tesseract.js-core","LICENSE"),path.join(ocrVendor,"core-LICENSE.txt"));
await cp(path.join(root,"node_modules","tesseract.js","LICENSE.md"),path.join(ocrVendor,"tesseract-LICENSE.txt"));
for(const lang of ["eng","nld","deu"])
  await cp(path.join(root,"node_modules","@tesseract.js-data",lang,"4.0.0_best_int",lang+".traineddata.gz"),path.join(ocrVendor,"lang",lang+".traineddata.gz"));

// Public-demo activation scripts belong only on the separately gated demo host.
await rm(path.join(dist, "js", "demo"), { recursive:true, force:true });
await rm(path.join(dist, "css", "demo.css"), { force:true });

// Keep the existing planning hostname and add dedicated management routes.
for (const route of ["beheer", "uitnodiging", "inloggen"]) {
  await mkdir(path.join(dist, route), {recursive:true});
  await cp(path.join(root,"portal","index.html"), path.join(dist,route,"index.html"));
}
await mkdir(path.join(dist,"revisie"),{recursive:true});
await cp(path.join(root,"portal","revision-reader.html"),path.join(dist,"revisie","index.html"));
await mkdir(path.join(dist,"ketenplanning"),{recursive:true});
await cp(path.join(root,"portal","chain.html"),path.join(dist,"ketenplanning","index.html"));
await mkdir(path.join(dist,"planning-delen"),{recursive:true});
await cp(path.join(root,"portal","planning-share.html"),path.join(dist,"planning-delen","index.html"));
await mkdir(path.join(dist,"materiaalplanning"),{recursive:true});
await cp(path.join(root,"portal","material-planning.html"),path.join(dist,"materiaalplanning","index.html"));
await mkdir(path.join(dist,"app"),{recursive:true});
await cp(path.join(root,"index.html"),path.join(dist,"app","index.html"));
const generator=path.join(root,"website","generate.mjs");
try {
  await stat(generator);
  const generated=spawnSync(process.execPath,[generator,"--app"],{cwd:root,stdio:"inherit"});
  if(generated.status!==0)throw new Error("Websitegeneratie mislukt.");
  await mkdir(path.join(dist,"website"),{recursive:true});
  await cp(path.join(root,"website","public","index.html"),path.join(dist,"website","index.html"));
  for(const route of await readdir(path.join(root,"website","public"))){
    if(route==="index.html")continue;
    await cp(path.join(root,"website","public",route),path.join(dist,route),{recursive:true});
  }
} catch(error){if(error.code!=="ENOENT")throw error;}
// The account callback enters a protected document path outside the legacy
// redirect list. Only exact destinations exist, never a user-supplied host.
const returnDocs=['app','beheer','uitnodiging','revisie','planning-delen','materiaalplanning','ketenplanning','betalen','betalen/status'];
await writeFile(path.join(dist,'_redirects'),returnDocs.map(p=>'/cws-hervat/'+p+'/ /'+p+'/ 302').join('\n')+'\n');
await writeFile(path.join(dist, "_routes.json"), JSON.stringify({
  version: 1,
  include: ["/api/*", "/assets/website/product-demo.mp4"],
  exclude: []
}, null, 2) + "\n");
await build4D(root,dist);
await splitAppCatalogs(dist);
import {appCatalog} from './growth/r15/build.mjs';
appCatalog(dist);
await bundleAppAssets(dist);
await buildOfflineReader(dist);
console.log(`CWS static build gereed: ${dist}`);
