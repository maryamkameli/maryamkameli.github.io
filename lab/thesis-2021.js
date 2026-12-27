// Retain working SVG links when scripting is disabled.
const tabs = [...document.querySelectorAll('.choices a')];
const image = document.querySelector('#trace');
const large = document.querySelector('#enlarge');
const stamp = document.querySelector('#ref');
const range = document.querySelector('#range');
const onset = document.querySelector('#onset');

for (const tab of tabs) {
  tab.setAttribute('role', 'button');
  tab.setAttribute('aria-pressed', String(tab.hasAttribute('aria-current')));
  tab.removeAttribute('aria-current');
  tab.addEventListener('keydown', e => {
    if (e.key === ' ') {
      e.preventDefault();
      tab.click();
    }
  });
  tab.addEventListener('click', e => {
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    for (const t of tabs) t.setAttribute('aria-pressed', String(t === tab));
    const start = Number(tab.dataset.start);
    image.src = large.href = tab.href;
    image.alt = 'Eight temporal EEG channels from ' + tab.textContent + ', starting ten minutes before onset';
    stamp.textContent = tab.dataset.edf;
    range.textContent = start + '–' + (start + 5) + ' s';
    onset.textContent = 'Onset at ' + (start + 600) + ' s';
  });
}
