// Copy the localized, guided account link at open time. The sector can
// change between two visits to the same enlarged image or schedule.
function productActions(source) {
  const links = source?.querySelectorAll('a[href]');
  if (links?.length !== 2) return null;
  const [trial, demo] = Array.from(links, link => link.cloneNode(true));
  const destination = new URL(trial.href);
  const next = new URL(destination.searchParams.get('next') || '/', location.origin);
  const sector = next.searchParams.get('sector');
  if (sector && destination.origin === location.origin && next.origin === location.origin &&
      next.pathname === '/beheer/' && next.searchParams.get('trial') === '1') {
    const target = new URL(demo.href);
    target.searchParams.set('sector', sector);
    demo.href = target.href;
  }
  const actions = document.createElement('div');
  actions.className = 'case-actions';
  actions.append(trial, demo);
  return actions;
}

// Keep ordinary image links available for new tabs and browsers without dialogs.
const screenDialog = document.querySelector('.screen-dialog');
if (screenDialog?.showModal) {
  const full = screenDialog.querySelector('img');
  const scroller = screenDialog.querySelector('.screen-scroll');
  let opener;
  for (const link of document.querySelectorAll('[data-screen-link],[data-product-view]')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button) return;
      const image = link.querySelector('img');
      if (!image) return;
      event.preventDefault();
      opener = link;
      screenDialog.dataset.view = link.dataset.productView || 'gantt';
      screenDialog.setAttribute('aria-label', image.alt);
      full.alt = image.alt;
      full.width = Number(image.getAttribute('width'));
      full.height = Number(image.getAttribute('height'));
      full.setAttribute('src', link.getAttribute('href'));
      const actions = productActions(document.querySelector('[data-home-actions]'));
      if (actions) {
        actions.className = 'screen-actions';
        screenDialog.querySelector('.screen-actions')?.remove();
        screenDialog.append(actions);
      }
      screenDialog.showModal();
      scroller.scrollTo(0, 0);
    });
  }
  screenDialog.addEventListener('click', event => {
    if (event.target === screenDialog) screenDialog.close();
  });
  screenDialog.addEventListener('close', () => {
    screenDialog.querySelector('.screen-actions')?.remove();
    opener?.focus({preventScroll:true});
  });
}

// Enlarge the exact same schedule. Keep the two hall names, times and
// onward links in sync without duplicating an entire chart in the HTML.
for(const example of document.querySelectorAll('[data-example-schedule]')){
  const opener=example.querySelector('.case-zoom'),panel=example.querySelector('dialog');
  if(!panel?.showModal){opener.disabled=true;continue;}
  const scroller=panel.querySelector('.case-scroll');
  opener.addEventListener('click',()=>{
    if(!scroller.childElementCount){
      for(const selector of ['.case-heading span','.case-grid'])
        scroller.append(example.querySelector(selector).cloneNode(true));
    }
    const source=example.querySelector(':scope > .case-actions');
    const actions=productActions(source) || source?.cloneNode(true);
    scroller.querySelector('.case-actions')?.remove();
    if(actions)scroller.append(actions);
    panel.showModal();
    scroller.scrollTo(0,0);
  });
  panel.addEventListener('click',event=>{
    if(event.target===panel){
      const bounds=panel.getBoundingClientRect();
      if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)panel.close();
    }
  });
  panel.addEventListener('close',()=>opener.focus({preventScroll:true}));
}
