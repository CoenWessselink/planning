import {readFile,writeFile,readdir} from 'node:fs/promises';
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
  for(const file of await readdir(root,{recursive:true})){
    if(path.basename(file)!=='index.html')continue;
    const parts=file.split(path.sep);
    const lang=['de','en'].includes(parts[0])?parts.shift():'nl';
    if(!["index.html","functies","voor-wie","demo","tarieven","contact","veelgestelde-vragen","gegevens-en-overstappen"].includes(parts[0]))continue;
    const filename=path.join(root,file);
    let html=await readFile(filename,'utf8');
    const [label,detail]={
      nl:['14 dagen gratis proberen','Kies de proefperiode bij het aanmaken van uw bedrijf.'],
      en:['Try free for 14 days','Select the free trial when you create your company.'],
      de:['14 Tage kostenlos testen','Wählen Sie beim Anlegen Ihres Unternehmens den kostenlosen Test.']
    }[lang];
    const prefix=lang==='nl'?'':'/'+lang;
    const url=prefix+'/inloggen/?next='+encodeURIComponent('/beheer/?trial=1&lang='+lang);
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
