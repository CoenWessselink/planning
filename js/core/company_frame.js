/* Direct API calls from existing module frames share the parent tab's pinned tenant. */
(() => {
  try {
    if (window.parent === window) {
      // Enter modules through the authenticated shell. This also applies the
      // customer release gate to bookmarked standalone module URLs.
      const modules={laag3_projecten:'projecten',laag4_gantt:'gantt',laag5_capaciteit:'capaciteit',laag6_projectoverzicht:'projectoverzicht',laag7_projectplanning:'projectplanning',laag8_planbord:'planbord',laag8_rapporten:'rapporten',laag9_transport:'transport',laag9_dashboard:'dashboard',laag10_instellingen:'instellingen',laag10_nietwerkbaredagen:'nietwerkbaredagen',laag10_werknemers_werkweek:'werknemerswerkweek',laag11_io:'importexport',laag12_audit:'audit',laag13_preflight:'preflight',laag14_afdelingsplanning:'afdelingsplanning',laag15_werkvoorraad:'werkvoorraad',laag16_resources:'resources',laag17_conflicten:'conflicten',laag18_mijn_werk:'mijnwerk',laag19_rollen_rechten:'rollenrechten'};
      const source=new URL(location.href),key=source.pathname.split('/').pop().replace(/\.html$/,''),module=key==='laag14_afdelingsplanning'&&source.searchParams.get('app')==='capaciteit-dagplanning'?'capaciteit-dagplanning':modules[key];
      if(module){
        document.documentElement.hidden=true;
        const target=new URL('/index.html',location.origin);target.searchParams.set('app',module);
        for(const parameter of ['lang','projectId'])if(source.searchParams.has(parameter))target.searchParams.set(parameter,source.searchParams.get(parameter));
        location.replace(target.href);
      }
      return;
    }
    if(window.parent.location.origin !== location.origin)return;
    const owner = window.parent.CWSCompany;
    if (!owner) return;
    window.fetch = (input, options) => {
      const target = typeof input === "string" || input instanceof URL ? new URL(String(input), location.href).href : input;
      return window.parent.fetch(target, options);
    };
  } catch { /* A frame outside the application cannot adopt its context. */ }
})();
