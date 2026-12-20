import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {bundleAppAssets} from '../../../scripts/bundle-app-assets.mjs';

test('classic bundle keeps execution order, currentScript directory, defer attributes and inert import assets', async t => {
  const root=await mkdtemp(path.join(os.tmpdir(),'cws-assets-'));t.after(()=>rm(root,{recursive:true,force:true}));
  for(const name of ['js/core','css'])await mkdir(path.join(root,name),{recursive:true});
  await writeFile(path.join(root,'js/core/a.js'),'globalThis.order=["company"];globalThis.base=document.currentScript.src;');
  await writeFile(path.join(root,'js/core/b.js'),'globalThis.order.push("store");');
  await writeFile(path.join(root,'js/core/c.js'),'globalThis.order.push("ready");');
  await writeFile(path.join(root,'js/core/lazy.js'),'throw Error("inert until requested");');
  await writeFile(path.join(root,'css/a.css'),'.a{background:url(../assets/example.svg)}');
  await writeFile(path.join(root,'css/b.css'),'.b{color:navy}');
  const lazy='<template id="cws-on-demand"><script src="js/core/lazy.js" defer></script><script src="js/core/b.js" defer></script></template>';
  const html='<link rel="stylesheet" href="css/a.css"><link rel="stylesheet" href="css/b.css">'+
    '<script src="js/core/a.js?v=1" defer data-board-prefetch></script><script src="js/core/b.js?v=2" defer></script><script src="js/core/c.js" defer></script>'+lazy+
    '<script>globalThis.inline=true;</script>';
  await writeFile(path.join(root,'index.html'),html);
  const files=await bundleAppAssets(root,['index.html']),actual=await readFile(path.join(root,'index.html'),'utf8');
  assert.equal(files.size,3);assert.ok(actual.includes(lazy));assert.match(actual,/defer data-board-prefetch/);assert.match(actual,/<script>globalThis.inline=true;/);
  const [companyScript,script]=[...actual.matchAll(/src="(\/js\/core\/cws-bundle-[a-f0-9]+\.js)"/g)].map(match=>match[1]);assert.ok(script);
  assert.match(actual,new RegExp(companyScript+'" defer data-board-prefetch'));
  const sandbox={document:{currentScript:{src:'https://example.test'+companyScript}}};vm.runInNewContext(await readFile(path.join(root,companyScript.slice(1)),'utf8'),sandbox);
  sandbox.document.currentScript.src='https://example.test'+script;vm.runInNewContext(await readFile(path.join(root,script.slice(1)),'utf8'),sandbox);
  assert.deepEqual([...sandbox.order],['company','store','ready']);assert.equal(new URL('print-workflow.js',sandbox.base).pathname,'/js/core/print-workflow.js');
  const css=[...files.keys()].find(file=>file.endsWith('.css'));assert.match(await readFile(path.join(root,css),'utf8'),/url\(\.\.\/assets\/example.svg\)/);
  const first=actual;await bundleAppAssets(root,['index.html']);assert.equal(await readFile(path.join(root,'index.html'),'utf8'),first);
});

test('named styles and mixed loading modes remain independently switchable',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'cws-assets-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const html='<link id="dpTheme" rel="stylesheet" href="css/theme.css" media="screen"><link rel="stylesheet" href="css/board.css">'+
    '<script src="js/core/a.js" defer></script><script src="js/core/b.js"></script>';
  await writeFile(path.join(root,'index.html'),html);assert.equal((await bundleAppAssets(root,['index.html'])).size,0);
  assert.equal(await readFile(path.join(root,'index.html'),'utf8'),html);
});
