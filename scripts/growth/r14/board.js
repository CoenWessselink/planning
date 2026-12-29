(() => {
  const box=document.getElementById('bouwplanning');
  if(!box)return;
  const chooser=box.querySelector('.bp-switch');
  const controls=[...chooser.querySelectorAll('button')];
  const grid=box.querySelector('.bp-table');
  const jumps=box.querySelector('.bp-solve>div');
  const headers=grid.querySelectorAll('thead th');
  const siteHeader=document.querySelector('body > header, .site-header, header');
  const top=()=>{
    if(!siteHeader)return;
    const pos=getComputedStyle(siteHeader).position;
    const offset=pos==='sticky'||pos==='fixed'?siteHeader.offsetHeight:0;
    box.style.setProperty('--bp-top',offset+'px');
    const padding=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0;
    box.style.scrollMarginTop=Math.max(0,offset+8-padding)+'px';
  };
  function reveal(week){
    const fixed=headers[0].offsetWidth;
    const col=headers[week];
    grid.scrollLeft=week===1?0:col.offsetLeft-fixed-Math.max(0,Math.floor((grid.clientWidth-fixed)/col.offsetWidth/2)-1)*col.offsetWidth;
  }
  function show(button){
    for(const entry of controls){
      const on=entry===button;
      entry.setAttribute('aria-pressed',String(on));
      document.getElementById(entry.getAttribute('aria-controls')).hidden=!on;
    }
    if(!document.getElementById('bp-cap').hidden){
      jumps.hidden=grid.scrollWidth<=grid.clientWidth+1;
      grid.scrollTop=0;
      reveal(17);
    }
  }
  controls.forEach(button=>button.addEventListener('click',()=>show(button)));
  jumps.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>reveal(+button.dataset.week)));
  top();
  show(controls[0]);
  chooser.hidden=false;
  if(window.ResizeObserver){
    const observer=new ResizeObserver(()=>{
      top();
      if(grid.clientWidth) jumps.hidden=grid.scrollWidth<=grid.clientWidth+1;
    });
    observer.observe(grid);
    if(siteHeader)observer.observe(siteHeader);
  }
})();
