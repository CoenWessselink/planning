(() => {
  'use strict';
  const root = document.querySelector('#werkweek');
  if (!root) return;
  const board = root.querySelector('.ww-board');
  const sector = board.querySelector('select');
  const days = [...board.querySelectorAll('.ww-day')];
  const save = board.querySelector('.ww-save');
  const reset = board.querySelector('.ww-reset');
  const {unit, over, free, full} = board.dataset;
  const capacity = 16, hours = 8, scale = 24;
  // Hours of other jobs. Every example starts with an overload on Monday,
  // and at least one choice fitting the job exactly.
  const loads = [[12,8,4,14,6], [14,6,12,4,8], [16,12,8,10,4], [10,4,16,8,12]];
  let chosen, snapshot, revision;
  function paint() {
    const option = sector.selectedOptions[0];
    const {phase, project} = option.dataset;
    const load = loads[sector.selectedIndex % loads.length];
    board.querySelector('.ww-task strong').textContent = project;
    board.querySelector('.ww-task span').textContent = phase + ' · ' + hours + ' ' + unit;
    for (const [i, button] of days.entries()) {
      const current = i === chosen;
      const total = load[i] + (current ? hours : 0);
      button.setAttribute('aria-pressed',String(current));
      button.setAttribute('aria-label',button.dataset.day + ' · ' + total + ' / ' + capacity + ' ' + unit);
      button.querySelector('strong').textContent = total + ' ' + unit;
      button.style.setProperty('--ww-load',100 * load[i] / scale + '%');
      button.classList.toggle('is-over',total > capacity);
    }
    const balance = capacity - load[chosen] - hours;
    const status = board.querySelector('output');
    status.textContent = days[chosen].dataset.day + ' · ' + (balance
      ? Math.abs(balance) + ' ' + (balance > 0 ? free : over) : full);
    status.classList.toggle('is-over',balance < 0);
    save.disabled = chosen === snapshot;
    reset.disabled = chosen === 0 && revision === 1;
    const receipt = board.querySelector('.ww-receipt strong');
    const text = ['R' + String(revision).padStart(2,'0'), phase, days[snapshot].dataset.day, hours + ' ' + unit].join(' · ');
    if (receipt.textContent !== text) receipt.textContent = text;

  }
  function restart() {
    chosen = snapshot = 0;
    revision = 1;
    paint();
  }
  days.forEach((button,i) => button.addEventListener('click', () => { chosen = i; paint(); }));
  save.addEventListener('click', () => {
    snapshot = chosen;
    revision++;
    paint();
    days[chosen].focus({preventScroll:true});
  });
  reset.addEventListener('click', () => { restart(); days[0].focus({preventScroll:true}); });
  // An exercise is not a trial template. Never pass the first example as
  // the visitor's choice when the selected industry has no dedicated demo.
  const label = sector.closest('label');
  const prompt = document.createElement('p');
  prompt.className = 'ww-intro';
  prompt.id = 'ww-demo-prompt';
  prompt.setAttribute('role','status');
  label.before(prompt);
  const placeholder = new Option(({nl:'Kies een demo',de:'Demo auswählen',en:'Choose a demo'})[document.documentElement.lang], '');
  placeholder.disabled = true;
  function showExercise(active) {
    for (const el of board.children) if (el !== label && el !== prompt) el.hidden = !active;
    prompt.hidden = active;
    if (active) {
      sector.removeAttribute('aria-describedby');
      restart();
    }
  }
  function preset(id) {
    placeholder.remove();
    const known = window.CWSTrialStart?.validSector(id);
    if (known && ![...sector.options].some(option => option.value === id)) {
      const name = window.CWSTrialStart.sectorLabel(id);
      prompt.textContent = ({
        nl: 'Voor ' + name + ' is er geen aparte demo. Kies een voorbeeld om te oefenen. Voor de gratis proefperiode blijft je branche bewaard.',
        de: 'Für ' + name + ' gibt es keine eigene Demo. Wählen Sie ein Beispiel. Für den kostenlosen Test bleibt Ihre Branche gespeichert.',
        en: 'There is no dedicated demo for ' + name + '. Choose an example to try. Your free trial keeps your original industry.'
      })[document.documentElement.lang];
      sector.add(placeholder);
      sector.value = '';
      sector.setAttribute('aria-describedby', prompt.id);
      showExercise(false);
    } else {
      sector.value = [...sector.options].some(option => option.value === id) ? id : sector.options[0].value;
      showExercise(true);
    }
  }
  sector.addEventListener('change', () => {
    if (!sector.value) return;
    placeholder.remove();
    showExercise(true);
    document.dispatchEvent(new CustomEvent('cws:demo-choice', {detail:{sector:sector.value}}));
  });
  document.addEventListener('cws:trial-sector', event => preset(event.detail?.sector));
  preset(new URLSearchParams(location.search).get('sector') || root.dataset.trialSector);
})();
