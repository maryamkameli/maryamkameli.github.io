(() => {
  'use strict';
  const plate = document.getElementById('portrait');
  const still = document.getElementById('pose-photo');
  const strip = document.getElementById('orbit');
  const position = document.getElementById('azimuth');
  const degree = document.getElementById('angle');
  const play = document.getElementById('turn');
  const count = 72;
  const path = i => 'lab/portrait/v' + String(i).padStart(2, '0') + '.webp';
  let index = 0, drag = null, settled, timer, ready = false;
  const sheet = new Image();
  const ctx = strip.getContext('2d');
  // Fetch only the next few full-size views during desktop playback.
  // The contact sheet handles fast drags and slower connections.
  const upcoming = new Map();
  const onDeck = new Set();
  function prepare(n) {
    if (onDeck.size >= 4 || onDeck.has(n) || upcoming.has(n)) return;
    const im = new Image();
    onDeck.add(n);
    im.src = path(n);
    im.decode().then(()=>{
      if (timer && (n - index + count) % count <= 4) upcoming.set(n,im);
    }).catch(()=>{}).finally(()=>onDeck.delete(n));
  }
  function preview() {
    if (!ready || !ctx) return;
    ctx.drawImage(sheet, (index%8)*540, Math.floor(index/8)*315, 540,315, 0,0,540,315);
    strip.hidden = false;
  }
  // Only load a full-size pair when the viewer has stopped turning.
  async function sharpen() {
    const target = index;
    const photo = new Image();
    photo.src = path(target);
    try {
      await photo.decode();
      if (target !== index || drag || timer) return;
      still.src = photo.src;
      await still.decode();
      if (target === index && !drag && !timer) strip.hidden = true;
    } catch {
      if (target === index && ready) preview();
    }
  }
  function show(n) {
    index = ((n % count) + count) % count;
    degree.textContent = index*5 + '°';
    position.value = index;
    position.setAttribute('aria-valuetext',index*5+' degrees from the starting view');
    const sharp = upcoming.get(index);
    if (sharp && timer) {
      still.src = sharp.src;
      strip.hidden = true;
      upcoming.delete(index);
    } else if (ready && ctx) preview();
    else still.src = path(index);
    if (timer && plate.clientWidth > 540 && !navigator.connection?.saveData)
      for (let j=1; j<=4; j++) prepare((index+j)%count);
    clearTimeout(settled);
    if (!timer && !drag) settled = setTimeout(sharpen,100);
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer);timer = 0;upcoming.clear();
    play.textContent = 'Play';
    play.setAttribute('aria-pressed','false');
    sharpen();
  }
  function start() {
    if (timer) {stop();return}
    timer = setInterval(()=>show(index+1),100);
    play.textContent = 'Pause';
    play.setAttribute('aria-pressed','true');
  }
  sheet.onload = () => {ready=true; if (timer || drag) preview()};
  sheet.src = 'lab/portrait/orbit.webp';
  document.getElementById('orbit-controls').hidden = false;
  document.getElementById('back-step').onclick = ()=>{stop();show(index-1)};
  document.getElementById('next-step').onclick = ()=>{stop();show(index+1)};
  document.getElementById('straight').onclick = ()=>{stop();show(0)};
  play.onclick = start;
  position.oninput = ()=>{stop();show(+position.value)};
  plate.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    stop();drag={x:e.clientX,index};plate.setPointerCapture(e.pointerId);
  });
  plate.addEventListener('pointermove',e=>{
    if (!drag || !plate.hasPointerCapture(e.pointerId)) return;
    const next = drag.index + Math.round((e.clientX-drag.x)*count/plate.clientWidth);
    if ((next+count)%count!==index) show(next);
  });
  plate.addEventListener('lostpointercapture',()=>{drag=null;sharpen()});
  plate.addEventListener('keydown',e=>{
    if (!['ArrowLeft','ArrowRight','Home','End',' '].includes(e.key)) return;
    e.preventDefault();
    if (e.key===' ') return start();
    stop();
    show(e.key==='Home'?0:e.key==='End'?71:index+(e.key==='ArrowLeft'?-1:1));
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  if ('IntersectionObserver' in window)
    new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stop()}).observe(plate);
})();
