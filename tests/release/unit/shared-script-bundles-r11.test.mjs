import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {bundleAppAssets} from '../../../scripts/bundle-app-assets.mjs';

const commonUI = ['permissions', 'ui', 'interactive_planning'];
const models = ['activity-details-model', 'planboard-team-model', 'planboard-staffing-model', 'dayplanning_model'];

test('the production shell and board each include the same two ordered sequences exactly once', async () => {
  for (const file of ['index.html', 'layers/laag14_afdelingsplanning.html']) {
    const html = await readFile(new URL('../../../' + file, import.meta.url), 'utf8');
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="[^"]*?js\/core\/([\w-]+)\.js[^"]*"[^>]*><\/script>/g)].map(m => m[1]);
    for (const group of [commonUI, models]) {
      assert.deepEqual(scripts.filter(name => group.includes(name)), group);
      const start = scripts.indexOf(group[0]);
      assert.deepEqual(scripts.slice(start, start + group.length), group);
    }
  }
});

test('same hashed scripts run separately in deferred shell and blocking frame without crossing an inline script', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'cws-shared-scripts-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  for (const name of ['js/core', 'layers']) await mkdir(path.join(root, name), {recursive:true});
  const docs = ['index.html', 'layers/board.html'];
  const names = ['begin', ...commonUI, 'private', ...models, 'end'];
  for (const name of names) {
    await writeFile(path.join(root, 'js/core/' + name + '.js'),
      'globalThis.order.push("' + name + '");' + (name === 'ui' ? 'globalThis.UI={owner:document.owner,src:document.currentScript.src};' : ''));
  }
  for (const [i, doc] of docs.entries()) {
    const external = name => '<script src="' + (i ? '../' : '') + 'js/core/' + name + '.js?v=' + i + '"' + (i ? '' : ' defer') + '></script>';
    const html = names.map(name => (i && name === models[0] ? '<script>order.push("inline")</script>' : '') + external(name)).join('');
    await writeFile(path.join(root, doc), html);
  }
  const sources = await bundleAppAssets(root, docs);
  const documents = await Promise.all(docs.map(file => readFile(path.join(root, file), 'utf8')));
  const realms = [], common = [];
  for (const [i, doc] of documents.entries()) {
    const ctx = vm.createContext({order:[], document:{owner:i}});
    const urls = [];
    for (const [,attrs,body] of doc.matchAll(/<script([^>]*)>(.*?)<\/script>/g)) {
      if (body) { vm.runInContext(body, ctx); continue; }
      assert.equal(attrs.includes(' defer'), !i);
      const url = /src="\/([^"]+)"/.exec(attrs)[1];
      assert.match(url, /^js\/core\/cws-bundle-[a-f0-9]{20}\.js$/);
      if (sources.get(url).length > 1) urls.push(url);
      ctx.document.currentScript = {src:'/' + url};
      vm.runInContext(await readFile(path.join(root, url), 'utf8'), ctx);
    }
    assert.deepEqual(ctx.order, i ? ['begin', ...commonUI, 'private', 'inline', ...models, 'end'] : names);
    assert.equal(ctx.UI.owner, i);
    assert.equal(ctx.UI.src, '/' + urls[0]);
    assert.equal(urls.length, 2);
    realms.push(ctx); common.push(urls);
  }
  assert.notEqual(realms[0].UI, realms[1].UI);
  assert.deepEqual(common[0], common[1]);
  await bundleAppAssets(root, docs);
  for (const [i, file] of docs.entries()) assert.equal(await readFile(path.join(root, file), 'utf8'), documents[i]);
});

test('async, nomodule, module and non-uniform script attributes are not collapsed', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'cws-independent-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  for (const attribute of ['async', 'nomodule', 'type="module"', 'integrity="sha256-x"', 'crossorigin', 'referrerpolicy="no-referrer"']) {
    const html = '<script ' + attribute + ' src="js/core/a.js"></script><script src="js/core/b.js"></script>';
    await writeFile(path.join(root, 'index.html'), html);
    assert.equal((await bundleAppAssets(root, ['index.html'])).size, 0);
    assert.equal(await readFile(path.join(root, 'index.html'), 'utf8'), html);
  }
});
