import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const languages = ['nl','en','de'];
const updated = '2026-12-31';
const local = name => readFileSync(new URL(name,import.meta.url),'utf8');
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const collections = ['features','guides','examples','scenarios'];
const topics = collections.flatMap(file => JSON.parse(local(file+'.json')));
const byPath = new Map(topics.map(topic => [topic.paths[0],topic]));

// Each topic has a stable Dutch key. Resolve the related route in the reader's
// language, including the translated slugs used by examples and articles.
function render(topic, i) {
  const language = languages[i];
  const target = byPath.get(topic.next)?.paths[i];
  const route = topic.paths[i];
  assert(target && target !== route, 'Related topic for '+route);
  const fields = topic[language];
  assert.equal(fields.length, 6, route);
  assert(fields.every(value => typeof value === 'string' && value.trim()), route);
  const [heading, first, second, question, answer, anchor] = fields.map(esc);
  return `<div class="cws-editorial" role="region" aria-labelledby="cws-editorial-heading">
    <div class="cws-editorial-layout">
      <div class="cws-editorial-text">
        <h2 id="cws-editorial-heading">${heading}</h2>
        <p>${first}</p>
        <p>${second}</p>
      </div>
      <div class="cws-editorial-answer">
        <h3>${question}</h3>
        <p>${answer}</p>
        <a href="${target}">${anchor}<span aria-hidden="true"> →</span></a>
      </div>
    </div>
  </div>`;
}

function exampleMetadata(html, topic, i) {
  const headline = topic.titles?.[i];
  const description = topic.descriptions?.[i];
  if (!headline) return html;
  const title = headline+' | CWS Planning';
  const heading = html.match(/<h1>([^<]+)<\/h1>/)?.[1];
  assert(heading,topic.paths[i]);
  html = html.replace(/<title>[^<]+<\/title>/,()=>'<title>'+esc(title)+'</title>')
    .replace(/<h1>[^<]+<\/h1>/,()=>'<h1>'+esc(headline)+'</h1>')
    .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g,(_,tag)=>tag+esc(headline));
  if (description) html = html.replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g,(_,tag)=>tag+esc(description));
  return html.replace(/(<script type="application\/ld\+json">)([^<]+)(<\/script>)/g,(_,open,json,close)=>{
    const data=JSON.parse(json);
    for(const node of data['@graph'] || []){
      if(node['@type']==='Article'){
        node.headline=headline;
        if(description) node.description=description;
        node.dateModified=updated;
      }
      if(node['@type']==='BreadcrumbList') node.itemListElement.at(-1).name=headline;
    }
    return open+JSON.stringify(data).replaceAll('<','\\u003c')+close;
  });
}

// Keep each worked example near its inputs or instructions. The primary form,
// booking buttons and interactive demos remain first in the document.
function place(html, body) {
  const mainStart=html.indexOf('<main');
  const end=html.indexOf('</main>',mainStart);
  assert(mainStart>=0 && end>mainStart && !html.includes('id="cws-editorial-heading"'));
  const slots=['<section id="steps">','<section class="pc-demo">','<section class="planning-tool-directory"',
    '<section class="cws-workflow cws-wf-compact"','<section class="section hx-costs"','<aside class="cp-teaser"'];
  const position=slots.map(marker=>html.indexOf(marker,mainStart)).find(pos=>pos>=mainStart && pos<end) ?? end;
  return html.slice(0,position)+body+html.slice(position);
}

export function addEditorial(out) {
  assert.equal(byPath.size,topics.length);
  const processed=new Set();
  const stylesheet='/assets/cws-growth/editorial.css';
  writeFileSync(join(out,stylesheet),local('editorial.css'));
  for(const topic of topics) for(const [i,lang] of languages.entries()){
    const route=topic.paths[i];
    assert(!processed.has(route),route);
    processed.add(route);
    const filename=join(out,route,'index.html');
    let html=readFileSync(filename,'utf8');
    assert(html.includes('<html lang="'+lang+'"'),route);
    for(const [,locale,url] of html.matchAll(/<link rel="alternate" hreflang="(nl|en|de)" href="([^"]+)"/g)){
      assert.equal(new URL(url,'https://www.cws-planning.com').pathname,topic.paths[languages.indexOf(locale)],route);
    }
    html=exampleMetadata(html,topic,i);
    html=place(html,render(topic,i));
    html=html.replace('</head>','<link rel="stylesheet" href="'+stylesheet+'?v=20261231"></head>');
    writeFileSync(filename,html);
  }
  const sitemap=join(out,'sitemap.xml');
  const xml=readFileSync(sitemap,'utf8');
  const entries=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  if(!entries.length) return; // Non-indexable preview builds deliberately have no sitemap URLs.
  assert.deepEqual(new Set(entries),processed,'Every public page needs localized editorial content');
  writeFileSync(sitemap,xml.replace(/<url>\s*<loc>[^<]+<\/loc>[\s\S]*?<\/url>/g,entry=>
    entry.replace(/<lastmod>[^<]*<\/lastmod>/g,'').replace('</loc>','</loc><lastmod>'+updated+'</lastmod>')));
}
