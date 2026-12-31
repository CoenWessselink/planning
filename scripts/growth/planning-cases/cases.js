(() => {
  const box = document.querySelector('[data-case]');
  if (!box) return;
  const language = ['nl','en','de'].indexOf(document.documentElement.lang);
  const t = (nl,en,de) => [nl,en,de][language];
  const control = box.querySelector('#case-input');
  const result = box.querySelector('.pc-test output');
  const hours = n => `${n} ${t('uur', n === 1 ? 'hour' : 'hours', 'Std.')}`;
  const balance = n => {
    if (n === 0) return t('precies genoeg','exactly enough','genau ausreichend');
    return hours(Math.abs(n)) + ' ' + (n < 0 ? t('tekort','short','fehlen') : t('over','spare','frei'));
  };
  function calculate() {
    const n = Number(control.value);
    const kind = box.dataset.case;
    if (kind === 'build') {
      result.textContent = [
        t('Begin maandag in oost. Houd woensdag vrij voor uitloop en start donderdag in west.',
          'Start in the east wing on Monday. Keep Wednesday as a buffer and start west on Thursday.',
          'Am Montag im Osten beginnen. Mittwoch als Puffer einplanen und am Donnerstag im Westen beginnen.'),
        t('Begin maandag in west. Controleer oost woensdag opnieuw voordat je de ploeg daar donderdag inplant.',
          'Start west on Monday. Check the east wing on Wednesday before committing the crew for Thursday.',
          'Am Montag im Westen beginnen. Am Mittwoch den Osten prüfen, bevor Sie die Kolonne für Donnerstag einplanen.'),
        t('Begin maandag in oost. Laat de uitvoerder woensdag bevestigen dat west donderdag kan starten.',
          'Start east on Monday. Ask the site manager on Wednesday if work can start in the west wing on Thursday.',
          'Am Montag im Osten beginnen. Am Mittwoch mit der Bauleitung klären, ob der Westflügel ab Donnerstag frei ist.'),
        t('Vraag voor beide vleugels een nieuwe vrijgavedatum. Er zijn vier werkdagen nodig voor de twee rasters.',
          'Request new release dates for both wings. The two grids require four working days.',
          'Neue Freigabetermine für beide Flügel anfragen. Die Kolonne braucht vier Arbeitstage für beide Unterkonstruktionen.')
      ][control.selectedIndex];
      return;
    }
    control.setAttribute('aria-valuetext',hours(n));
    const remaining = kind === 'steel' ? n-28 : n-8;
    result.dataset.deficit = String(remaining<0);
    result.textContent = kind === 'steel'
      ? `${hours(n)} − ${hours(28)} · ${balance(remaining)}`
      : `${hours(n)} ${t('verschoven','reassigned','umgebucht')}\n${t('Samenstellen','Fit-up','Zusammenbau')} · ${balance(12-n)}\n${t('Lassen','Welding','Schweißen')} · ${balance(remaining)}`;
  }
  const checks = [...box.querySelectorAll('.pc-list input')];
  const counter = box.querySelector('.pc-progress output');
  function count(){
    counter.textContent = `${checks.filter(c=>c.checked).length} / ${checks.length} ${t('afgevinkt','checked','erledigt')}`;
  }
  control.addEventListener('input',calculate);
  control.addEventListener('change',calculate);
  checks.forEach(c=>c.addEventListener('change',count));
  box.querySelector('.pc-progress button').addEventListener('click',()=>{
    for(const c of checks)c.checked=false;
    count();
  });
  window.addEventListener('pageshow',()=>{calculate();count();});
  calculate();
  count();
  box.querySelector('.pc-test').hidden=false;
  box.querySelector('.pc-progress').hidden=false;
})();
