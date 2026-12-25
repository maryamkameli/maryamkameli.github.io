for (const figure of document.querySelectorAll('[data-picker]')) {
  const buttons = figure.querySelectorAll('[data-show]');
  const views = figure.querySelectorAll('[data-view]');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(button === other));
      for (const view of views) view.hidden = view.dataset.view !== button.dataset.show;
    });
  }
  figure.querySelector('.selectors').hidden = false;
}
