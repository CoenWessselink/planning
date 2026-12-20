import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {bundleAppAssets} from '../../../scripts/bundle-app-assets.mjs';

test('shell and board share theme and responsive CSS without moving rules around the board overrides',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'cws-shared-css-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for(const name of ['css','layers'])await mkdir(path.join(root,name));
  const shell=['theme','r02','company-context'];
  const frame=['theme','complete-prompt-v190','r02','workflows-r02','dayplanning'];
  for(const name of new Set([...shell,...frame])){
    await writeFile(path.join(root,'css',name+'.css'),'.order{--loaded:'+name+';background:url(../assets/example.svg)}');
  }
  const styles=(names,base)=>names.map(name=>'<link rel="stylesheet" href="'+base+'css/'+name+'.css?v=1">').join('\n');
  const media='<link id="dpTheme" rel="stylesheet" href="../css/dayplanning-theme.css" media="screen">';
  const docs=['index.html','layers/board.html'];
  await writeFile(path.join(root,docs[0]),styles(shell,''));
  await writeFile(path.join(root,docs[1]),styles(frame,'../')+media);
  const files=await bundleAppAssets(root,docs);
  const read=doc=>readFile(path.join(root,doc),'utf8');
  const html=await Promise.all(docs.map(read));
  const [main,board]=html.map(text=>[...text.matchAll(/href="\/(css\/cws-bundle-[a-f0-9]{20}\.css)"/g)].map(match=>match[1]));
  assert.equal(main[0],board[0]);
  assert.equal(main[1],board[2]);
  assert.ok(html[1].endsWith(media));
  for (const [index,names,bundles] of [[0,shell,main],[1,frame,board]]){
    assert.deepEqual(bundles.flatMap(url=>files.get(url)),names.map(name=>'css/'+name+'.css'));
    assert.equal(html[index].match(/data-cws-r02-stylesheet="true"/g).length,1);
    assert.ok(html[index].includes('data-cws-r02-stylesheet="true" rel="stylesheet" href="/'+main[1]+'"'));
    const css=(await Promise.all(bundles.map(read))).join('\n');
    assert.deepEqual([...css.matchAll(/--loaded:([\w-]+);/g)].map(m=>m[1]),names);
    assert.equal(css.match(/url\(\.\.\/assets\/example\.svg\)/g).length,names.length);
  }
  await bundleAppAssets(root,docs);
  assert.deepEqual(await Promise.all(docs.map(read)),html,'repeat build keeps previously hashed links separate');
});
