import {readFile,writeFile,readdir,cp,mkdir} from 'node:fs/promises';
import path from 'node:path';

export async function addTrialNavigation(root) {
  const css = `
.site-header .nav-links:not(.is-open) .trial-menu{display:none}
.site-header .nav-links.is-open,.site-header .mobile-menu:not([hidden]){max-height:calc(100dvh - 122px);overflow-y:auto;overscroll-behavior:contain}
.site-header nav a.trial-menu,.trial-end a{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:44px;padding:10px 20px;border-radius:9px;font:600 16px/1.35 system-ui,sans-serif;background:#2457be;color:white;text-decoration:none}
.site-header nav a.trial-menu{width:100%;margin-bottom:6px}
.trial-top,.trial-end{display:flex;align-items:center;justify-content:center;gap:12px 24px;flex-wrap:wrap;text-align:center;background:#edf4ff;color:#142d46;font:500 16px/1.45 system-ui,sans-serif}
.trial-top{padding:0 12px}
.trial-top a{display:inline-flex;align-items:center;min-height:44px;color:#2457be;font-weight:650;text-decoration:none}
.trial-end{padding:28px 18px}
.trial-top a:hover,.trial-end a:hover,.site-header nav a.trial-menu:hover{text-decoration:underline}
`;
  await writeFile(path.join(root,'trial-nav-v1.css'),css);
  await mkdir(path.join(root,'assets/website'),{recursive:true});
  await cp(new URL('../../js/core/trial-start.js',import.meta.url),path.join(root,'assets/website/trial-start.js'));
  await cp(new URL('../../css/trial-start.css',import.meta.url),path.join(root,'assets/website/trial-start.css'));
  const sectors=JSON.parse(await readFile(new URL('../../website/branches.json',import.meta.url),'utf8')).map(b=>b.slug);

  for(const file of await readdir(root,{recursive:true})){
    if(path.basename(file)!=='index.html')continue;
    const parts=file.split(path.sep);
    const lang=['de','en'].includes(parts[0])?parts.shift():'nl';
    if(!["index.html","functies","voor-wie","demo","tarieven","contact","veelgestelde-vragen","gegevens-en-overstappen","inloggen"].includes(parts[0]))continue;
    const filename=path.join(root,file);
    let html=await readFile(filename,'utf8');
    const sector=parts[0]==='voor-wie'&&sectors.includes(parts[1])?parts[1]:null;
    // Rewrite every existing trial CTA, including hero, worked examples and workflow.
    html=html.replace(/(<a\b[^>]*href=")([^"]+)(")/g,(all,start,href,end)=>{
      try{const target=new URL(href.replaceAll('&amp;','&'),'https://www.cws-planning.com'),next=new URL(target.searchParams.get('next')||'/app/',target.origin);
        if(target.origin!=='https://www.cws-planning.com'||target.pathname.replace(/^\/(?:de|en)(?=\/)/,'')!=='/inloggen/'||next.origin!==target.origin||next.pathname!=='/beheer/'||next.searchParams.get('trial')!=='1')return all;
        next.searchParams.set('guided','1');if(sector)next.searchParams.set('sector',sector);target.searchParams.set('next',next.pathname+next.search);
        return start+target.pathname+target.search+end;
      }catch{return all;}
    });
    html=html.replace('<head>','<head><link rel="stylesheet" href="/assets/website/trial-start.css?v=20261220-r01"><script src="/assets/website/trial-start.js?v=20261220-r01" defer></script>');
    if(parts[0]==='inloggen'){await writeFile(filename,html);continue;}

    const [label,detail]={
      nl:['14 dagen gratis proberen','Account → bedrijf instellen → eerste planning. De proefperiode begint zodra je bedrijf klaarstaat.'],
      en:['Try free for 14 days','Account → company setup → first schedule. Your trial starts when your company is ready.'],
      de:['14 Tage kostenlos testen','Konto → Unternehmen einrichten → erster Plan. Ihr Test beginnt, sobald Ihr Unternehmen bereitsteht.']
    }[lang];
    const prefix=lang==='nl'?'':'/'+lang;
    const url=prefix+'/inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+lang+'&guided=1'+(sector?'&sector='+sector:''));
    const link=cls=>'<a class="'+cls+'" href="'+url+'">'+label+' <span aria-hidden="true">&nbsp;→</span></a>';
    if(html.includes('data-home-focus=')){
      html=html.replace('</head>','<link rel="stylesheet" href="/trial-nav-v1.css"></head>')
        .replace(/<nav [^>]*id="hoofdnavigatie"[^>]*>/,nav=>nav+link('trial-menu'));
      await writeFile(filename,html);continue;
    }
    html=html.replace('</head>','<link rel="stylesheet" href="/trial-nav-v1.css"></head>')
      .replace(/<nav [^>]*id="hoofdnavigatie"[^>]*>/,nav=>nav+link('trial-menu'))
      .replace('</header>',end=>end+(html.includes('data-trial-link')?'':'<div class="trial-top">'+link('trial-start')+'</div>'))
      .replace(/<footer\b/, '<div class="trial-end"><span>'+detail+'</span>'+link('trial-bottom')+'</div><footer');
    if(!html.includes('trial-bottom')||(!html.includes('trial-start')&&!html.includes('data-trial-link')))throw Error(file);
    await writeFile(filename,html);
  }
}
