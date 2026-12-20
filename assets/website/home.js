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
      screenDialog.showModal();
      scroller.scrollTo(0, 0);
    });
  }
  screenDialog.addEventListener('click', event => {
    if (event.target === screenDialog) screenDialog.close();
  });
  screenDialog.addEventListener('close', () => opener?.focus({preventScroll:true}));
}

// Enlarge the exact same schedule. Keep the two hall names, times and
// onward links in sync without duplicating an entire chart in the HTML.
for(const example of document.querySelectorAll('[data-example-schedule]')){
  const opener=example.querySelector('.case-zoom'),panel=example.querySelector('dialog');
  if(!panel?.showModal){opener.disabled=true;continue;}
  const scroller=panel.querySelector('.case-scroll');
  opener.addEventListener('click',()=>{
    if(!scroller.childElementCount){
      for(const selector of ['.case-heading span','.case-grid','.case-actions'])
        scroller.append(example.querySelector(selector).cloneNode(true));
    }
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
