(() => {
  'use strict';
  const byId = name => document.getElementById('stereo-' + name);
  const panel = byId('panel');
  if (!panel) return;
  const canvas = byId('canvas'), ctx = canvas.getContext('2d', {alpha:false});
  const pair = panel.closest('.stereo-pair');
  const photos = Array.from(pair.querySelectorAll('[data-camera]'));
  // Crop origins in the 1000 x 750 photographs, then camera rotation and translation.
  // The point file is in camera 2 coordinates. Its unit is the 2–3 baseline.
  const cameras = [
    {crop:[0,161,916,380],
      R:[.992485217,-.023254251,.120134646,.028480471,.998712836,-.041970638,-.119004018,.045076729,.991870018],
      t:[-.025915113,-.032258052,-.243344155]},
    {crop:[0,208,800,350], R:[1,0,0,0,1,0,0,0,1], t:[0,0,0]},
    {crop:[347,200,653,366],
      R:[.998638536,-.011516722,.050876707,.012336328,.99979867,-.015825112,-.050684211,.016431198,.998579554],
      t:[.998055293,-.003229336,-.062251139]}
  ];
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const focal = 725.8704154, cx = 485.14439, cy = 391.4288037;
  const radial = rr => 1 + rr * (.0629039 - .0781404 * rr);
  const center = [-.405,.02,2.135];
  let frame, depth, pixels, xyz, rgb, count = 0, pending = false;
  let angle = 0, tilt = 0, zoom = 1, panX = 0, panY = 0, view = 0;

  function decode(bytes) {
    const src = new DataView(bytes);
    if (src.byteLength !== 167692 * 9) throw Error('Incomplete point cloud');
    const {R,t,crop} = cameras[0];
    xyz = new Float32Array(src.byteLength/3);
    rgb = new Uint32Array(src.byteLength/9);
    // Only show samples projecting into the published crop of the upper shelf.
    for (let p = 0; p < src.byteLength; p += 9) {
      const X = src.getInt16(p,true)/10000, Y = src.getInt16(p+2,true)/10000, Z = src.getInt16(p+4,true)/10000;
      const z = R[6]*X + R[7]*Y + R[8]*Z + t[2];
      const u = (R[0]*X + R[1]*Y + R[2]*Z + t[0])/z;
      const v = (R[3]*X + R[4]*Y + R[5]*Z + t[1])/z;
      const f = focal * radial(u*u+v*v);
      const i = Math.round(f*u+cx), j = Math.round(f*v+cy);
      if (i < crop[0] || i >= crop[0]+crop[2] || j < crop[1] || j >= crop[1]+crop[3]) continue;
      xyz[3*count] = X-center[0]; xyz[3*count+1] = Y-center[1]; xyz[3*count+2] = Z-center[2];
      rgb[count++] = 0xff000000 | src.getUint8(p+6) | (src.getUint8(p+7)<<8) | (src.getUint8(p+8)<<16);
    }
  }
  function schedule() {
    if (!pending && count) { pending = true; requestAnimationFrame(render); }
  }
  function render() {
    pending = false;
    const ratio = Math.min(2.25,Math.max(1.5,window.devicePixelRatio),2100/canvas.clientWidth);
    const w = Math.round(canvas.clientWidth*ratio), h = Math.round(canvas.clientHeight*ratio);
    if (!w || !h) return;
    if (!frame || frame.width !== w || frame.height !== h) {
      canvas.width = w; canvas.height = h;
      frame = ctx.createImageData(w,h);
      pixels = new Uint32Array(frame.data.buffer);
      depth = new Float32Array(w*h);
    }
    const {R,t,crop:[left,top,sw,sh]} = cameras[view];
    const scale = zoom*Math.min(w/sw,h/sh);
    const midX = (.5+panX)*w + (cx-left-sw/2+.5)*scale;
    const midY = (.5+panY)*h + (cy-top-sh/2+.5)*scale;
    const a = Math.cos(angle), b = Math.sin(angle), c = Math.cos(tilt), d = Math.sin(tilt);
    const dist = Math.sqrt(zoom);
    pixels.fill(0xffedf0f1); depth.fill(Infinity);
    for (let k=0; k<count; k++) {
      const x=xyz[3*k], y=xyz[3*k+1], z=xyz[3*k+2];
      const rz=a*z-b*x;
      const X=center[0]+a*x+b*z, Y=center[1]+c*y-d*rz, Z=center[2]+d*y+c*rz;
      const fwd=R[6]*X+R[7]*Y+R[8]*Z+t[2];
      if (fwd < .1) continue;
      const u=(R[0]*X+R[1]*Y+R[2]*Z+t[0])/fwd;
      const v=(R[3]*X+R[4]*Y+R[5]*Z+t[1])/fwd;
      const f=focal*scale*radial(u*u+v*v);
      const i=midX+f*u, j=midY+f*v;
      const radius=clamp(3.25*scale/(dist*fwd),1.1,8);
      if (i < -radius || i >= w+radius || j < -radius || j >= h+radius) continue;
      const minY=Math.max(0,Math.ceil(j-radius)), maxY=Math.min(h-1,Math.floor(j+radius));
      for (let row=minY; row<=maxY; row++) {
        const dx=Math.sqrt(Math.max(0,radius*radius-(row-j)*(row-j)));
        const lo=row*w+Math.max(0,Math.ceil(i-dx)), hi=row*w+Math.min(w-1,Math.floor(i+dx));
        for (let q=lo; q<=hi; q++) {
          if (fwd < depth[q]) { depth[q]=fwd; pixels[q]=rgb[k]; }
        }
      }
    }
    ctx.putImageData(frame,0,0);
    byId('status').hidden = true;
  }
  function reset() {
    angle=tilt=panX=panY=0; zoom=1; schedule();
  }
  function select(i) {
    view = i;
    photos.forEach((button,k)=>button.setAttribute('aria-pressed',String(i===k)));
    const [, ,w,h]=cameras[i].crop;
    pair.style.setProperty('--crop',w+'/'+h);
    byId('image').src='vision/bay-preview-'+(i+1)+'.webp';
    byId('image').alt='Books on the upper shelf, camera '+(i+1);
    reset();
  }
  function rotate(dx,dy) {
    angle += 4*dx/canvas.clientWidth;
    tilt = clamp(tilt-2.7*dy/canvas.clientHeight,-1.55,1.55);
    schedule();
  }
  function pan(dx,dy) {
    panX += dx/canvas.clientWidth;
    panY += dy/canvas.clientHeight;
    schedule();
  }
  function magnify(factor, x=.5, y=.5) {
    const before=zoom;
    zoom=clamp(zoom*factor,.55,8);
    panX=(panX+.5-x)*(zoom/before)+x-.5;
    panY=(panY+.5-y)*(zoom/before)+y-.5;
    schedule();
  }
  function expand() {
    const big=panel.classList.toggle('expanded');
    byId('expand').textContent=big?'Close':'Expand';
    byId('expand').setAttribute('aria-expanded',String(big));
    (big?canvas:byId('expand')).focus({preventScroll:true});
    schedule();
  }
  function bind() {
    const active = new Map();
    canvas.addEventListener('pointerdown', e=>{
      canvas.focus({preventScroll:true});
      canvas.setPointerCapture(e.pointerId);
      active.set(e.pointerId,[e.clientX,e.clientY]);
    });
    canvas.addEventListener('pointermove', e=>{
      const last=active.get(e.pointerId); if (!last) return;
      const dx=e.clientX-last[0], dy=e.clientY-last[1];
      if (active.size===2) {
        const other=[...active.values()].find(p=>p!==last);
        const before=Math.hypot(other[0]-last[0],other[1]-last[1]);
        const after=Math.hypot(other[0]-e.clientX,other[1]-e.clientY);
        const r=canvas.getBoundingClientRect();
        if(before>5 && after>5) magnify(after/before, ((last[0]+other[0])/2-r.left)/r.width, ((last[1]+other[1])/2-r.top)/r.height);
        pan(dx/2,dy/2);
      } else if (e.shiftKey || (e.buttons&6)) pan(dx,dy);
      else rotate(dx,dy);
      active.set(e.pointerId,[e.clientX,e.clientY]);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])
      canvas.addEventListener(type,e=>active.delete(e.pointerId));
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      const amount=clamp(e.deltaY*(e.deltaMode?16:1)*.0017,-.4,.4);
      magnify(Math.exp(-amount),e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight);
    },{passive:false});
    canvas.addEventListener('dblclick',reset);
    canvas.addEventListener('keydown',e=>{
      const key=e.key;
      if (key.startsWith('Arrow')) (e.shiftKey?pan:rotate)(
        key==='ArrowLeft'?-12:key==='ArrowRight'?12:0,
        key==='ArrowUp'?-10:key==='ArrowDown'?10:0
      );
      else if (key==='+' || key==='=') magnify(1.25);
      else if (key==='-') magnify(.8);
      else if (key==='Home' || key==='0') reset();
      else return;
      e.preventDefault();
    });
    byId('in').onclick=()=>magnify(1.3);
    byId('out').onclick=()=>magnify(1/1.3);
    byId('reset').onclick=reset;
    byId('expand').onclick=expand;
    document.addEventListener('keydown',e=>{
      if (!panel.classList.contains('expanded')) return;
      if(e.key==='Escape') expand();
      if(e.key==='Tab') {
        const start=byId('expand'), end=byId('reset');
        if(e.shiftKey && document.activeElement===start){end.focus();e.preventDefault();}
        else if(!e.shiftKey && document.activeElement===end){start.focus();e.preventDefault();}
      }
    });
    new ResizeObserver(schedule).observe(canvas);
    for(const b of panel.querySelectorAll('button')) b.disabled=false;
  }
  photos.forEach((b,i)=>b.onclick=()=>select(i));
  const watch=new IntersectionObserver(async entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    watch.disconnect();
    try {
      const r=await fetch('vision/shelf-cloud.bin');
      if(!r.ok) throw Error('Stereo file unavailable');
      decode(await r.arrayBuffer());
      bind();
      schedule();
    } catch (e) {
      byId('status').textContent='Could not load the points. The source photographs are still available.';
      console.error(e);
    }
  },{rootMargin:'550px 0px'});
  watch.observe(panel);
})();
