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
