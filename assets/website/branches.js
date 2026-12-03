/* Optional branch finder. All branch content and links remain in the HTML. */
(() => {
  'use strict';
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('nl').trim();
  for (const explorer of document.querySelectorAll('[data-branch-explorer]')) {
    const search = explorer.querySelector('[data-sector-filter]');
    const groups = [...explorer.querySelectorAll('[data-sector-group]')];
    const cards = [...explorer.querySelectorAll('[data-sector-card]')];
    const counter = explorer.querySelector('[data-sector-count]');
    const empty = explorer.querySelector('[data-sector-empty]');
    let selected = 'all';
    function update() {
      const terms = normalize(search?.value).split(/\s+/).filter(Boolean);
      let count = 0;
      for (const card of cards) {
        const haystack = normalize(card.dataset.sectorSearch);
        const visible = (selected === 'all' || card.dataset.sectorCategory === selected) && terms.every(term => haystack.includes(term));
        card.hidden = !visible;
        if (visible) count++;
      }
      if (counter) counter.textContent = `${count} van ${cards.length} ${count === 1 ? 'branche' : 'branches'}`;
      if (empty) empty.hidden = count !== 0;
      groups.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.sectorGroup === selected)));
    }
    search?.addEventListener('input', update);
    for (const button of groups) button.addEventListener('click', () => { selected = button.dataset.sectorGroup; update(); });
    explorer.querySelector('[data-sector-reset]')?.addEventListener('click', () => {
      selected = 'all';
      if (search) search.value = '';
      update();
      search?.focus();
    });
    const tools = explorer.querySelector('[data-branch-tools]');
    if (tools) tools.hidden = false;
    update();
  }
})();
