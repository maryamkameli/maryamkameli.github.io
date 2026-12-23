(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  function svg(type, attrs, parent) {
    const node = document.createElementNS(NS, type);
    for (const [attr, value] of Object.entries(attrs)) node.setAttribute(attr, value);
    parent.append(node);
    return node;
  }

  function choices(group, labels, drawButton, update, initial = 0) {
    const buttons = labels.map((label, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      drawButton(button, i);
      group.append(button);
      button.addEventListener('click', () => select(i));
      button.addEventListener('keydown', e => {
        const steps = { ArrowLeft: -1, ArrowRight: 1, Home: -i, End: buttons.length - 1 - i };
        if (!(e.key in steps)) return;
        e.preventDefault();
        const next = (i + steps[e.key] + buttons.length) % buttons.length;
        buttons[next].focus();
        select(next);
      });
      return button;
    });
    function select(index) {
      buttons.forEach((btn, i) => btn.setAttribute('aria-pressed', i === index));
      update(index);
    }
    select(initial);
    group.hidden = false;
  }

  const viewer = $('.viewfinder');
  if (viewer) {
    // Each column in the original two-row figure has a different width.
    // x, width, face PSNR, full PSNR, SSIM, LPIPS
    const views = [
      [119, 298, 17.6, 18.4, .82, .17], [424, 272, 20.7, 20.1, .84, .15],
      [699, 252, 23.7, 24.9, .89, .08], [954, 297, 21.0, 20.2, .81, .16],
      [1254, 286, 25.5, 22.6, .86, .12], [1541, 219, 18.0, 21.1, .85, .13],
      [1760, 240, 24.4, 24.4, .86, .12]
    ];
    function photo(target, i, row) {
      const [x, width] = views[i];
      target.replaceChildren();
      const stage = svg('svg',{viewBox:'0 0 304 262','aria-hidden':true},target);
      const crop = svg('svg',{x:(304-width)/2,y:0,width,height:262,overflow:'hidden'},stage);
      svg('image',{href:'assets/img/avatar-heldout.jpg',x:-x,y:-row*270,width:2000,height:603},crop);
    }
    choices($('.frames'), views.map((_,i) => 'View ' + (i+1)),
      (button, i) => { photo(button,i,0); button.append(String(i+1)); },
      i => {
        photo($('#frame'),i,0);
        photo($('#render'),i,1);
        $('#view-number').textContent = 'View '+(i+1)+' of 7';
        const list = $('.measurements');
        list.replaceChildren();
        ['Face PSNR','Full PSNR','SSIM','LPIPS'].forEach((label,k) => {
          const dl = document.createElement('div');
          const dt = document.createElement('dt');
          const dd = document.createElement('dd');
          dt.textContent=label;
          dd.textContent=views[i][k+2].toFixed(k<2 ? 1 : 2)+(k<2?' dB':'');
          dl.append(dt,dd);
          list.append(dl);
        });
      });
    viewer.hidden=false;
  }

  const scatter = $('.scatter');
  if (scatter) {
    // Show one panel of the published t-SNE figure at a time.
    const panels = [
      ['Class',0,529,'Each color is one of the eight ISIC classes. Nearby dots have similar features in this projection.'],
      ['Confidence',531,525,'Dark green marks the most confident predictions. Each dot in this t-SNE plot represents one of 2,000 ISIC 2019 test images.'],
      ['Mistakes',1060,540,'Red marks mistakes and green marks correct predictions. The points stay in place as you switch views.']
    ];
    choices($('.lenses',scatter),panels.map(p=>p[0]),
      (btn,i)=>btn.textContent=panels[i][0],
      i=>{
        const [,x,w,explanation] = panels[i];
        const mount=$('.plot-window',scatter);
        mount.replaceChildren();
        const plot=svg('svg',{viewBox:'0 0 540 383','aria-hidden':true},mount);
        const panel=svg('svg',{x:(540-w)/2,y:0,width:w,height:383,overflow:'hidden'},plot);
        svg('image',{href:'assets/img/sc-tsne.jpg',width:1600,height:408,x:-x,y:-25},panel);
        $('figcaption',scatter).textContent=explanation;
      },1);
  }

  const walks = $('.walks');
  if (walks) {
    const films = Array.from(walks.querySelectorAll('video'));
    const [master,...others] = films;
    const button=$('#play-walk'), slider=$('#time'), readout=$('#time-label');
    let raf, playing=false, run=0;
    function paint(t) {
      slider.value=Math.round(t*30);
      readout.textContent=t.toFixed(1)+' / 15 s';
      slider.setAttribute('aria-valuetext', t.toFixed(1)+' seconds');
    }
    function align(t, tolerance) {
      for (const film of others) {
        const target=Math.min(t,film.duration || t);
        if (Math.abs(film.currentTime-target)>tolerance && !film.seeking) film.currentTime=target;
      }
    }
    function tick() {
      if (!playing) return;
      paint(master.currentTime);
      align(master.currentTime,.075);
      raf=requestAnimationFrame(tick);
    }
    function stop() {
      playing=false;
      run++;
      cancelAnimationFrame(raf);
      films.forEach(v=>v.pause());
      button.textContent=master.ended?'Replay':'Play all';
    }
    function seek(t) {
      for (const film of films) film.currentTime = Math.min(t,film.duration || t);
      paint(t);
    }
    function fallback() {
      stop();
      films.forEach(v=>v.controls=true);
      $('.transport').hidden=true;
      $('#play-note').textContent='Use the controls on each recording to compare the three views.';
    }
    for (const v of films) {
      v.controls=false;
      v.addEventListener('error',fallback,{once:true});
    }
    button.addEventListener('click',async () => {
      if(playing) {stop(); return;}
      if(master.ended || master.currentTime>=14.96) seek(0);
      else seek(master.currentTime);
      const token=++run;
      button.textContent='Pause';
      playing=true;
      $('.wipe video')?.pause();
      tick();
      try {
        await Promise.all(films.map(v=>master.currentTime >= v.duration ? undefined : v.play()));
        if(token===run) align(master.currentTime,.04);
      } catch(err) {
        if(token===run) fallback();
      }
    });
    slider.addEventListener('input',()=>{const t=Number(slider.value)/30; stop(); seek(t);});
    master.addEventListener('ended',()=>{stop(); seek(master.duration);button.textContent='Replay';});
    document.addEventListener('visibilitychange',()=>{if(document.hidden) stop();});
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry])=>{if(!entry.isIntersecting && playing) stop();}).observe(walks);
    }
    paint(0);
    if(films.some(v=>v.error)) fallback();
    else $('.transport').hidden=false;
  }

  const point=$('#point');
  if(point) {
    const plan=$('#plan'), dot=$('#traveler'), start=$('#start'), aim=$('#aim'), answer=$('#actual');
    const note=$('#point-note'), trace=$('#trace');
    const routes=[
      [[43,63],[137,124],[92,258],[136,166],[93,128]],
      [[506,98],[398,100],[361,165],[376,254],[332,191]],
      [[145,253],[116,193],[162,128],[276,96],[235,72]],
      [[203,86],[351,68],[333,182],[265,210],[218,166]]
    ];
    let turn=-1, phase='ready', target, origin, theta;
    function move(el,[x,y]){el.setAttribute('cx',x);el.setAttribute('cy',y);}
    function arrow() {
      const [x,y]=origin, vx=Math.cos(theta), vy=Math.sin(theta);
      const length=Math.min(57,(vx>0?546-x:x-14)/Math.abs(vx),(vy>0?306-y:y-14)/Math.abs(vy));
      const u=x+length*vx, v=y+length*vy;
      aim.setAttribute('d','M'+x+' '+y+'L'+u+' '+v+'l'+(-10*vx+6*vy)+' '+(-10*vy-6*vx)+'M'+u+' '+v+'l'+(-10*vx-6*vy)+' '+(-10*vy+6*vx));
    }
    function finish() {
      phase='point';
      move(dot,origin);
      theta=-Math.PI/2;
      note.textContent='Tap in the direction of the start, or turn with the arrow keys and press Enter.';
      plan.setAttribute('tabindex','0');
      plan.setAttribute('aria-label','Point toward the start. Use the arrow keys to rotate, then Enter to check.');
      plan.classList.add('aiming');
      trace.removeAttribute('aria-disabled');
      trace.textContent='Replay route';
      if (document.activeElement===trace) plan.focus({preventScroll:true});
    }
    function showRoute() {
      if(phase==='watch')return;
      if(phase!=='point') turn=(turn+1)%routes.length;
      phase='watch';
      const route=routes[turn];
      target=route[0];origin=route[route.length-1];
      trace.setAttribute('aria-disabled','true');
      aim.removeAttribute('d');answer.removeAttribute('d');start.setAttribute('opacity',0);
      plan.removeAttribute('tabindex');plan.classList.remove('aiming');
      note.textContent='Remember where the dot starts.';
      const instant=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const t0=performance.now();
      function frame(now) {
        const progress=Math.max(0,(now-t0-900)/860);
        if(progress>=4){finish();return;}
        const k=Math.floor(progress), t=instant?0:progress-k;
        move(dot,route[k].map((v,j)=>v+(route[k+1][j]-v)*t));
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
    function check() {
      arrow();
      const correct=Math.atan2(target[1]-origin[1],target[0]-origin[0]);
      const error=Math.round(Math.acos(Math.cos(theta-correct))*180/Math.PI);
      answer.setAttribute('d','M'+origin.join(' ')+'L'+target.join(' '));
      move(start,target);start.setAttribute('opacity',1);
      note.textContent=(error===0?'Right on target.':'You were '+error+'° off.')+' The dashed line points to the start.';
      phase='done';
      plan.classList.remove('aiming');plan.removeAttribute('tabindex');
      trace.textContent='Another route';
    }
    trace.addEventListener('click',showRoute);
    plan.addEventListener('click',e=>{
      if(phase!=='point')return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(plan.getScreenCTM().inverse());
      if(Math.hypot(p.y-origin[1],p.x-origin[0])<5)return;
      theta=Math.atan2(p.y-origin[1],p.x-origin[0]);check();
    });
    plan.addEventListener('keydown',e=>{
      if(phase!=='point')return;
      if(e.key==='Enter'||e.key===' '){e.preventDefault();check();return;}
      if(!/^Arrow/.test(e.key))return;
      e.preventDefault();
      theta+=Math.PI/180*(e.shiftKey?1:5)*(['ArrowRight','ArrowDown'].includes(e.key)?1:-1);
      arrow();
      note.textContent=Math.round((theta*180/Math.PI+450)%360+360)%360+'° clockwise from up. Press Enter to check.';
    });
    point.hidden=false;
  }

  const risk=$('.risk');
  if(risk) {
    // Same 20 illustrative outcomes as risk.py, in confidence order.
    const costs=[0,0,0,0,1,0,0,0,0,0,3,0,0,0,1,0,2,0,3,0];
    const chart=$('#curve'), input=$('#keep'), x=n=>38+(n-1)*21, y=v=>169-v*265;
    const cases=costs.map(c=>{
      const cell=document.createElement('span');
      cell.textContent=c?'×':'○';
      if(c)cell.className='miss';
      $('#ranked').append(cell);
      return cell;
    });
    for(let k=0;k<4;k++){
      const v=k*.2;
      svg('line',{x1:x(1),x2:x(20),y1:y(v),y2:y(v),stroke:'var(--line)'},chart);
      svg('text',{x:0,y:y(v)+5},chart).textContent=v.toFixed(1);
    }
    for(const n of [1,5,10,15,20])svg('text',{x:x(n),y:192,'text-anchor':'middle'},chart).textContent=n*5+'%';
    const marker=svg('line',{y1:6,y2:170,'stroke-dasharray':'4 4',stroke:'currentColor'},chart);
    const series=['var(--accent)','var(--cost)'].map((stroke,weighted)=>{
      let total=0;
      const values=costs.map((c,i)=>(total+=weighted?c:Number(c>0))/(i+1));
      svg('polyline',{points:values.map((v,i)=>x(i+1)+','+y(v)).join(' '),fill:'none',stroke,
        'stroke-width':2.6,'stroke-dasharray':weighted?'6 3':'none'},chart);
      return {dot:svg('circle',{r:5,fill:stroke,stroke:'var(--paper)','stroke-width':1.4},chart),values};
    });
    function update() {
      const n=Number(input.value);
      marker.setAttribute('x1',x(n));marker.setAttribute('x2',x(n));
      cases.forEach((el,i)=>el.classList.toggle('deferred',i>=n));
      series.forEach(s=>{
        s.dot.setAttribute('cx',x(n));
        s.dot.setAttribute('cy',y(s.values[n-1]));
      });
      $('#kept').textContent=n+' of 20 · '+n*5+'% coverage';
      const errors=costs.slice(0,n).filter(Boolean).length;
      $('#score').textContent=errors+(errors===1?' mistake':' mistakes')+' · '+(series[0].values[n-1]*100).toFixed(1)+'% error · '+series[1].values[n-1].toFixed(3)+' weighted cost per prediction';
    }
    input.addEventListener('input',update);
    update();
    risk.hidden=false;
  }
})();
