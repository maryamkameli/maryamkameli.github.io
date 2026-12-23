// Switch among precomputed held-out scores. No data are sent from this page.
(() => {
  const figure = document.querySelector('#compare-models');
  if (!figure) return;
  const controls = [...figure.querySelectorAll('button')];
  const panels = [...figure.querySelectorAll('[data-comparison]')];
  function choose(button) {
    const group = button.closest('[role=group]');
    for (const b of group.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b === button));
    }
    const key = controls.filter(b => b.getAttribute('aria-pressed') === 'true')
                        .map(b => b.value).join('-');
    for (const panel of panels) panel.hidden = panel.dataset.comparison !== key;
    const current = panels.find(p => !p.hidden);
    figure.querySelector('output').textContent = current.dataset.description;
  }
  for (const button of controls) button.addEventListener('click', () => choose(button));
})();
