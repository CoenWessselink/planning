// Run with node tests/release/r22/revit.mjs. No model or Autodesk installation needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readRevit } from '../../../js/4d/revit.js';
import { downloadRevit } from '../../../js/4d/revit-download.js';

let clicked = false, removed = false;
const anchor = {
  click() { clicked = true; },
  remove() { removed = true; }
};
globalThis.document = {
  body:{appendChild(node){ assert.equal(node, anchor); }},
  createElement(tag){ assert.equal(tag, 'a'); return anchor; }
};
const timeout = globalThis.setTimeout;
let clean;
globalThis.setTimeout = cb => { clean = cb; };
try { downloadRevit(); } finally { globalThis.setTimeout = timeout; delete globalThis.document; }
assert.ok(clicked && removed);
assert.equal(anchor.download, 'CWS-4D-Revit.zip');
assert.ok(anchor.href.startsWith('blob:'));
const payload = await fetch(anchor.href);
assert.equal(payload.headers.get('content-type'), 'application/zip');
const input = Buffer.from(await payload.arrayBuffer());
clean();

const example = JSON.parse(execFileSync(process.env.PYTHON || 'python3', [fileURLToPath(new URL('./revit.py', import.meta.url))], {encoding:'utf8', input}));
const file = obj => new Blob(['\uFEFF',JSON.stringify(obj)]);
const result = await readRevit(file(example));
const { objects:[object], grids, warnings } = result;
assert.equal(object.id, 'revit-001');
assert.equal(object.name, 'Ligger é');
assert.equal(object.activity, 'Montage');
assert.equal(object.kg, 123.5);
assert.equal(object.hours, 1.5);
assert.equal(object.mark, 'L1');
assert.equal(object.phase, 'M2');
assert.equal(object.material, 'S355');
assert.equal(object.grid, 'B2');
assert.equal(object.zone, 'Oost');
assert.equal(grids[0].label, 'B2');
assert.deepEqual(grids[0].points[2], [3.048,0,1.524]);
assert.equal(warnings.length, 1);
assert.ok(object.meshes[0].positions instanceof Float32Array);
assert.ok(object.meshes[0].indices instanceof Uint32Array);
assert.deepEqual([...object.meshes[0].indices], [0,1,2]);
const first = example.objects[0];
const read = extras => readRevit(file({...example, ...extras}));
const noGrid = await read({grids: [], objects:[{...first, grid:'', hours: null, kg:0}]});
assert.deepEqual(noGrid.grids, []);
assert.equal(noGrid.objects[0].grid,'');
assert.equal(noGrid.objects[0].hours,null);
assert.equal(noGrid.objects[0].kg,0);
const badGrid = await read({grids:[{label:'A',points:[[1,2,3],[1,2,'X']]}]});
assert.deepEqual(badGrid.grids,[]);
assert.equal(badGrid.warnings.length,2);
await assert.rejects(read({objects:[first, first]}),/Dubbele/);
await assert.rejects(read({objects:[{...first,indices:[0,1,1000]}]}), /Geen bruikbare/);
await assert.rejects(read({units:'mm'}),/Onbekend/);
await assert.rejects(readRevit({name:'bron.rvt',text:async()=>''}),/Open het RVT/);
await assert.rejects(readRevit({size:65*1024*1024, text:async()=>''}),/te groot/);
console.log('Revit export (mock API), ZIP consistency, XYZ, grids, metadata and local JSON import OK');
