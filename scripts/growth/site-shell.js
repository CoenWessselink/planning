(() => {
  const header=document.querySelector('.site-header');
  const toggle=header?.querySelector('.mobile-toggle');
  const nav=header?.querySelector('#hoofdnavigatie');
  const language=document.documentElement.lang;
  const labels={nl:['Menu openen','Menu sluiten'],en:['Open menu','Close menu'],de:['Menü öffnen','Menü schließen']}[language];
  function closeMenu(){nav?.classList.remove('is-open');toggle?.setAttribute('aria-expanded','false');toggle?.setAttribute('aria-label',labels[0]);}
  toggle?.addEventListener('click',()=>{
    const open=toggle.getAttribute('aria-expanded')!=='true';
    nav?.classList.toggle('is-open',open);toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',labels[open?1:0]);
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav?.classList.contains('is-open')){closeMenu();toggle?.focus();}});
  nav?.addEventListener('click',event=>{if(event.target.closest('a'))closeMenu();});
  window.addEventListener('resize',()=>{if(innerWidth>1180)closeMenu();});
  if(header&&typeof ResizeObserver==='function')new ResizeObserver(()=>document.documentElement.style.setProperty('--site-header-offset',Math.ceil(header.getBoundingClientRect().height)+'px')).observe(header);
  document.querySelector('[data-growth-language]')?.addEventListener('change',event=>{
    const option=event.target.selectedOptions[0],code=option.dataset.language;
    try{localStorage.setItem('cws_language',code);}catch{}
    try{document.cookie='cws_language='+code+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.hostname.endsWith('cws-planning.com')?'; Domain=cws-planning.com':'')+(location.protocol==='https:'?'; Secure':'');}catch{}
    location.assign(option.value);
  });
})();
