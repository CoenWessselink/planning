(() => {
  'use strict';
  const root = document.querySelector('#werkweek');
  if (!root) return;
  const board = root.querySelector('.ww-board');
  const sector = board.querySelector('select');
  const days = [...board.querySelectorAll('.ww-day')];
  const save = board.querySelector('.ww-save');
  const reset = board.querySelector('.ww-reset');
  const request = root.querySelector('.ww-more a');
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
    const url = new URL(request.href);
    url.searchParams.set('sector',option.value);
    request.href = url.href;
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
  sector.addEventListener('change',restart);
  const preset = new URLSearchParams(location.search).get('sector');
  if ([...sector.options].some(option => option.value === preset)) sector.value = preset;
  restart();
})();
