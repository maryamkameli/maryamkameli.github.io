(() => {
  'use strict';

  // The shared menu opens before its toggle in the tab order.
  const menu = document.getElementById('menuBtn');
  menu?.addEventListener('click', event => {
    if (event.detail === 0 && menu.getAttribute('aria-expanded') === 'true') {
      document.querySelector('#navLinks a')?.focus();
    }
  });

  const film = document.getElementById('showroom-film');
  const playButton = document.querySelector('.play-demo');
  if (film && playButton) {
    playButton.hidden = !film.paused;
    film.addEventListener('playing', () => { playButton.hidden = true; });
    playButton.addEventListener('click', () => {
      film.play().catch(() => { playButton.hidden = false; });
      film.focus({ preventScroll: true });
      const bounds = film.getBoundingClientRect();
      if (bounds.bottom > window.innerHeight || bounds.top < 64) {
        film.scrollIntoView({ block: 'center' });
      }
    });
  }

  const videos = document.querySelectorAll('video');
  videos.forEach(video => video.addEventListener('play', () => {
    videos.forEach(other => { if (other !== video) other.pause(); });
  }));

  const dialog = document.querySelector('#enlarge');
  const large = dialog?.querySelector('img');
  const description = dialog?.querySelector('p');
  const steps = dialog?.querySelectorAll('[data-step]');
  const modified = event => event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
  let active;

  for (const group of document.querySelectorAll('[data-gallery]')) {
    const frame = group.querySelector('.still');
    const trigger = group.querySelector('.expand');
    const caption = group.querySelector('figcaption');
    const links = [...group.querySelectorAll('[data-frame]')];
    if (!frame || !trigger || !caption) continue;

    const title = group.getAttribute('aria-label') || 'image';
    let cursor = Math.max(0, links.findIndex(link => link.getAttribute('aria-current') === 'true'));

    function refresh() {
      const current = links[cursor];
      const label = current ? current.textContent.trim() : title;
      trigger.setAttribute('aria-label', 'Enlarge ' + title + (current ? ', ' + label : ''));
      if (active?.trigger !== trigger) return;
      large.src = trigger.href;
      large.alt = frame.alt;
      description.textContent = (current ? (cursor + 1) + ' / ' + links.length + ' · ' + label + ' — ' : '') + frame.alt;
      steps.forEach(button => { button.hidden = links.length < 2; });
    }

    function show(index) {
      if (!links.length) return;
      cursor = (index + links.length) % links.length;
      const selected = links[cursor];
      links.forEach((link, i) => link.setAttribute('aria-current', String(i === cursor)));
      trigger.href = selected.href;
      frame.src = selected.href;
      frame.alt = selected.dataset.frame;
      caption.textContent = selected.dataset.frame;
      refresh();
    }

    function navigate(event) {
      if (modified(event) || !links.length) return;
      const targets = { ArrowLeft: cursor - 1, ArrowRight: cursor + 1, Home: 0, End: links.length - 1 };
      if (!Object.prototype.hasOwnProperty.call(targets, event.key)) return;
      event.preventDefault();
      show(targets[event.key]);
      if (!dialog?.open && event.target !== trigger) links[cursor].focus();
    }

    refresh();
    links.forEach((link, index) => link.addEventListener('click', event => {
      if (modified(event)) return;
      event.preventDefault();
      show(index);
    }));
    group.addEventListener('keydown', navigate);

    // Keep full-resolution links working when native dialogs are unavailable.
    if (dialog?.showModal) trigger.addEventListener('click', event => {
      if (modified(event)) return;
      event.preventDefault();
      active = { trigger, navigate, step: delta => show(cursor + delta) };
      refresh();
      dialog.showModal();
    });
  }

  if (!dialog?.showModal) return;
  dialog.addEventListener('keydown', event => active?.navigate(event));
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    active?.trigger.focus({ preventScroll: true });
    active = null;
  });
  steps.forEach(button => button.addEventListener('click', () => active?.step(Number(button.dataset.step))));

  // Ignore vertical gestures and pinch zoom, including panning an enlarged detail.
  let start;
  large.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  large.addEventListener('touchcancel', () => { start = null; });
  large.addEventListener('touchend', event => {
    const origin = start;
    start = null;
    if (!origin || event.touches.length || window.visualViewport?.scale > 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - origin.clientX;
    const dy = end.clientY - origin.clientY;
    if (Math.abs(dx) > Math.max(48, 1.5 * Math.abs(dy))) active?.step(dx < 0 ? 1 : -1);
  }, { passive: true });
})();
