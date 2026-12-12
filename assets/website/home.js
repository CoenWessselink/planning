// The direct PNG link also works with JavaScript disabled.
const screenLink = document.querySelector('[data-screen-link]');
const screenDialog = document.querySelector('.screen-dialog');
if (screenLink && screenDialog?.showModal) {
  screenLink.addEventListener('click', event => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button) return;
    event.preventDefault();
    screenDialog.showModal();
  });
  screenDialog.addEventListener('click', event => {
    if (event.target === screenDialog) screenDialog.close();
  });
}
