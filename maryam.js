(() => {
  'use strict';

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const faces = $('.faces');
  if (faces) {
    const portrait = $('#portrait');
    const buttons = [...faces.querySelectorAll('.thumbs button')];
    const next = $('.next-face');
    const print = $('.print');
    let index = 0;
    function select(i) {
      index = (i + buttons.length) % buttons.length;
      const chosen = buttons[index];
      buttons.forEach((item, n) => item.setAttribute('aria-pressed', String(n === index)));
      portrait.src = $('img', chosen).src;
      portrait.alt = chosen.dataset.alt;
      $('.written', faces).textContent = chosen.dataset.caption;
      if (!still.matches && print.animate) {
        print.animate([
          { transform: 'translate(-12px, -5px) rotate(-5deg)' },
          { transform: 'translate(0,0) rotate(4deg)' }
        ], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' });
      }
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
    faces.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const targets = {ArrowRight:index + 1, ArrowLeft:index - 1, Home:0, End:buttons.length - 1};
      if (!Object.hasOwn(targets, e.key)) return;
      e.preventDefault();
      select(targets[e.key]);
      if (e.target !== next) buttons[index].focus({preventScroll:true});
    });
    let start, swiped = false;
    next.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      start = e;
      swiped = false;
      next.setPointerCapture(e.pointerId);
    });
    next.addEventListener('pointercancel', () => { start = null; });
    next.addEventListener('pointerup', e => {
      if (!start || e.pointerId !== start.pointerId) return;
      const dx = e.clientX - start.clientX;
      swiped = Math.abs(dx) > Math.max(35, Math.abs(e.clientY - start.clientY));
      start = null;
      if (swiped) select(index + (dx < 0 ? 1 : -1));
    });
    next.addEventListener('click', e => {
      if (!swiped || !e.detail) select(index + 1);
      swiped = false;
    });
    const hero = $('.hello');
    const mesh = $('.mesh');
    hero.addEventListener('pointermove', e => {
      if (still.matches || e.pointerType !== 'mouse') return;
      const box = hero.getBoundingClientRect();
      mesh.style.setProperty('--pitch', (0.5 - (e.clientY - box.top) / box.height) * 28 + 'deg');
      mesh.style.setProperty('--yaw', ((e.clientX - box.left) / box.width - 0.5) * 32 + 'deg');
    });
    hero.addEventListener('pointerleave', () => {
      mesh.style.removeProperty('--pitch');
      mesh.style.removeProperty('--yaw');
    });
    next.hidden = $('.choices').hidden = false;
  }

  const film = $('#showroom-film');
  const play = $('.play-demo');
  if (film && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !film.paused && !document.pictureInPictureElement && !document.fullscreenElement) {
        film.pause();
      }
    }).observe(film.parentElement);
  }
  const paint = $('.paint');
  if (film && paint) {
    const preview = $('.still-paint');
    const colors = [...paint.querySelectorAll('button')];
    function mark(selected) {
      colors.forEach(b => b.setAttribute('aria-pressed', String(b === selected)));
    }
    function showFilm() {
      mark(colors.find(button => button.dataset.src === 'front'));
      preview.hidden = true;
      film.hidden = false;
      play.hidden = true;
    }
    colors.forEach(button => button.addEventListener('click', () => {
      film.pause();
      mark(button);
      preview.src = 'automotive/frames/' + button.dataset.src + '.jpg';
      preview.alt = 'Coupe in ' + button.textContent.trim() + ' paint under studio lights';
      preview.hidden = false;
      film.hidden = true;
      play.hidden = false;
      $('span',play).textContent = button === colors[0] ? '24 s' : 'Carmine · 24 s';
    }));
    preview.addEventListener('error', () => { showFilm(); play.hidden = false; });
    play.addEventListener('click', () => {
      showFilm();
      film.currentTime = 0;
      film.play().catch(() => { play.hidden = false; });
      film.focus({preventScroll:true});
    });
    film.addEventListener('play', showFilm);
    play.hidden = !film.paused;
    paint.hidden = false;
    const walk = $('.wipe video');
    if (walk) {
      film.addEventListener('play', () => walk.pause());
      walk.addEventListener('play', () => { if (!film.paused) film.pause(); });
      $('.vid-toggle', walk.parentElement)?.addEventListener('click', () => film.pause(), true);
    }
  }

  // The sequence turns linearly through 360 degrees in 576 frames.
  const turn = $('.turn');
  if (film && turn) {
    const slider = $('input', turn);
    const angle = $('.angle', turn);
    let pending = null;
    let waiting = false;
    function readout(degrees) {
      slider.value = String(degrees);
      angle.textContent = degrees + '°';
      slider.setAttribute('aria-valuetext', degrees + ' degrees');
    }
    function seek() {
      if (pending === null || !Number.isFinite(film.duration) || film.seeking) return;
      const time = film.duration * pending / 360;
      pending = null;
      film.currentTime = Math.min(film.duration - 1/24, time);
      play.hidden = true;
    }
    function setAngle(degrees) {
      film.pause();
      pending = degrees;
      readout(pending);
      if (film.readyState >= 1) seek();
      else if (!waiting) {
        waiting = true;
        film.preload = 'auto';
        film.load();
      }
    }
    slider.addEventListener('input', () => setAngle(Number(slider.value)));

    // Leave the native control bar clear and map one full-width drag to a full turn.
    const surface = $('.spin-surface');
    if (surface && 'PointerEvent' in window) {
      let drag;
      surface.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !e.isPrimary) return;
        drag = { id:e.pointerId, x:e.clientX, y:e.clientY, start:Number(slider.value) };
        surface.setPointerCapture(e.pointerId);
      });
      surface.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const shift = e.clientX - drag.x;
        if (!drag.active && Math.abs(shift) < Math.max(5, Math.abs(e.clientY - drag.y))) return;
        drag.active = true;
        const delta = Math.round(360 * shift / surface.clientWidth);
        setAngle(((drag.start + delta) % 360 + 360) % 360);
      });
      surface.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) {
          if (film.paused) film.play().catch(() => { play.hidden = false; });
          else film.pause();
        }
        drag = null;
      });
      surface.addEventListener('lostpointercapture', () => { drag = null; });
      surface.hidden = false;
    }
    film.addEventListener('loadedmetadata', () => { waiting = false; seek(); });
    film.addEventListener('seeked', () => {
      if (pending !== null) seek();
      else if (film.paused && Number.isFinite(film.duration)) {
        const actual = film.currentTime * 360 / film.duration;
        if (Math.abs(actual - Number(slider.value)) > 1) readout(Math.round(actual));
      }
    });
    film.addEventListener('play', () => { pending = null; });
    film.addEventListener('timeupdate', () => {
      if (pending === null && Number.isFinite(film.duration) && !film.paused) {
        readout(Math.round(film.currentTime * 360 / film.duration));
      }
    });
    film.addEventListener('error', () => { turn.hidden = true; });
    readout(0);
    turn.hidden = false;
  }

  if (!$('.studio')) {
    $('#menuBtn')?.addEventListener('click', e => {
      if (!e.detail && e.currentTarget.getAttribute('aria-expanded') === 'true') $('#navLinks a')?.focus();
    });
  }
})();
