import {readFile,writeFile,readdir} from 'node:fs/promises';
import path from 'node:path';

// Use the already rendered, localized home chrome as the single source of truth.
// Tool styles stay inside main so they cannot restyle the logo, menu or footer.
function scopeStyles(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g,'').replace(/([^{}]+)\{/g,(all,rule)=>{
    if(rule.trim().startsWith('@'))return all;
    return rule.split(',').map(selector=>{
      const s=selector.trim();
      if(/^\.reading(?![\w-])/.test(s))return s.replace(/^\.reading(?:\s+main)?/,'.growth-content.reading');
      if(/^body\b/.test(s))return s.replace(/^body/,'.growth-content');
      if(/^main\b/.test(s))return s.replace(/^main/,'.growth-content');
      return '.growth-content '+s;
    }).join(',')+'{';
  });
}

export async function addSiteShell(root) {
  const homes=new Map();
  for(const lang of ['nl','en','de']){
    const home=await readFile(path.join(root,lang==='nl'?'index.html':lang+'/index.html'),'utf8');
    const header=home.match(/<header\b[^>]*class="site-header"[\s\S]*?<\/header>/)?.[0];
    const footer=home.match(/<footer\b[^>]*class="site-footer"[\s\S]*?<\/footer>/)?.[0];
    const styles=[...home.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).filter(s=>s.includes('/site.css'));
    if(!header||!footer||styles.length!==1)throw Error('Missing shared site chrome: '+lang);
    homes.set(lang,{header,footer,styles:styles.join('')});
  }
  let count=0;
  for(const file of await readdir(root,{recursive:true})){
    if(!file.endsWith('/index.html')&&!file.endsWith(path.sep+'index.html'))continue;
    const target=path.join(root,file);let html=await readFile(target,'utf8');
    if(!html.includes('/assets/cws-growth/style.css'))continue;
    const lang=html.match(/<html lang="(nl|en|de)"/)?.[1];
    const {header,footer,styles}=homes.get(lang)||{};
    if(!header)throw Error('Unknown growth page language: '+file);
    const alternates=[...html.matchAll(/<link rel="alternate" hreflang="(nl|en|de)" href="([^"]+)"/g)];
    if(alternates.length!==3)throw Error('Missing language routes: '+file);
    const names={nl:'Nederlands',en:'English',de:'Deutsch'};
    const label={nl:'Taal',en:'Language',de:'Sprache'}[lang];
    const language='<div class="language-switcher"><label class="cws-language-control"><span>'+label+'</span><select data-growth-language aria-label="'+label+'">'+alternates.map(([,code,url])=>'<option value="'+new URL(url).pathname+'" data-language="'+code+'"'+(code===lang?' selected':'')+'>'+names[code]+'</option>').join('')+'</select></label></div>';
    const languageLinks='<nav class="footer-legal language-links" aria-label="'+label+'">'+alternates.map(([,code,url])=>'<a href="'+new URL(url).pathname+'" hreflang="'+code+'" lang="'+code+'"'+(code===lang?' aria-current="page"':'')+'>'+names[code]+'</a>').join('')+'</nav>';
    const sharedHeader=header.replace('</div></header>',language+'</div></header>');
    const sharedFooter=footer.replace(/<nav class="footer-legal language-links"[\s\S]*?<\/nav>/,languageLinks);
    const reading=/class="reading"/.test(html.match(/<body\b[^>]*>/)?.[0]||'');
    const fileType=html.match(/<body\b[^>]*data-file="([^"]+)"/)?.[1]||'gantt';
    html=html.replace(/<header\b[\s\S]*?<\/header>/,sharedHeader)
      .replace(/<footer\b[\s\S]*?<\/footer>/,sharedFooter)
      .replace(/<body\b[^>]*>/,'<body class="growth-page" data-file="'+fileType+'">')
      .replace('<main>','<main id="inhoud" class="growth-content'+(reading?' reading':'')+'" data-file="'+fileType+'">')
      .replace('</head>',styles+'<link rel="stylesheet" href="/assets/cws-growth/site-shell.css?v=20261217-r01"><script defer src="/assets/cws-growth/site-shell.js?v=20261217-r01"></script></head>')
      .replace(/style.css\?v=[^"\s]+/g,'style.css?v=20261217-shell-r01')
      .replace(/reading.css\?v=[^"\s]+/g,'reading.css?v=20261217-shell-r01');
    if(!html.includes('class="growth-content')||!html.includes('class="brand-mark"'))throw Error('Site chrome failed: '+file);
    await writeFile(target,html);count++;
  }
  if(count!==111)throw Error('Expected 111 growth pages, found '+count);
  for(const file of ['style.css','reading.css']){
    const target=path.join(root,'assets/cws-growth',file);
    await writeFile(target,scopeStyles(await readFile(target,'utf8')));
  }
  await writeFile(path.join(root,'assets/cws-growth/site-shell.css'),`
.growth-content{width:min(calc(100% - 96px),var(--content));max-width:var(--content);margin:0 auto;padding:40px 0 64px;background:transparent;color:var(--ink);font:inherit;--accent:var(--blue)}
.growth-content .hero{min-height:0;background:none;color:var(--ink);overflow:visible;position:static}
.growth-content .hero:after{display:none}
.growth-content .hero h1{font-size:clamp(32px,4vw,51px);line-height:1.13}
.growth-content p{margin:16px 0;color:var(--muted)}
.growth-content .reading-grid aside{top:calc(var(--site-header-offset,88px) + 20px)}
.growth-content .cta,.growth-content button{background:var(--blue);border-radius:8px;min-height:44px}
.growth-content h2{color:var(--ink)}
@media(max-width:760px){.growth-content{width:calc(100% - 40px);padding:24px 0 40px}}
@media(max-width:480px){.growth-content{width:calc(100% - 32px)}}
@media print{.site-header,.site-footer,.trial-top,.trial-end{display:none!important}.growth-content{width:100%;padding:0}}
`);
  await writeFile(path.join(root,'assets/cws-growth/site-shell.js'),await readFile(new URL('./site-shell.js',import.meta.url),'utf8'));
  console.log('Shared site logo, navigation and footer: '+count+' localized pages');
}
