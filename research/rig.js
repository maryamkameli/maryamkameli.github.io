(() => {
  const box=document.querySelector('.rig');
  if (!box || typeof captureLayout==='undefined') return;
  const canvas=box.querySelector('canvas'), ctx=canvas.getContext('2d');
  const $=selector=>box.querySelector(selector);
  const angles=$('.ray-mode'), picker=$('select'), message=$('output');
  const points=captureLayout;
  const PI=Math.PI, norm=v=>Math.hypot(...v), unit=v=>v.map(n=>n/norm(v));
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const along=(p,v,k)=>p.map((n,i)=>n+k*v[i]);
  const fixed=p=>p.toString().padStart(2,'0');
  let yaw=-.38,pitch=.61, index=7, blend=1, goal=1, start, timer, locations=[];
  const project=([x,y,z])=>{
    const u=x*Math.cos(yaw)-z*Math.sin(yaw), w=x*Math.sin(yaw)+z*Math.cos(yaw);
    const v=y*Math.cos(pitch)+w*Math.sin(pitch), depth=w*Math.cos(pitch)-y*Math.sin(pitch);
    const scale=195/(1-depth*.092);
    return [320+scale*u,184+scale*(v+.12),depth,scale];
  };
  function stroke(coords,col,weight=1,fill) {
    ctx.beginPath();
    coords.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
    if(col){ctx.strokeStyle=col;ctx.lineWidth=weight;ctx.stroke();}
  }
  function path(points,...args){stroke(points.map(project),...args)}
  function dot(p,r,color){
    ctx.beginPath();ctx.arc(p[0],p[1],r,0,2*PI);ctx.fillStyle=color;ctx.fill();
  }
  function ring(r,h,col,weight=1){
    path(Array.from({length:91},(_,i)=>[r*Math.cos(i*PI/45),h,r*Math.sin(i*PI/45)]),col,weight);
  }
  function draw(){
    const ratio=canvas.width/640;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,640,408);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(let i=-10;i<=10;i++){
      const u=i*.135, z=Math.sqrt(Math.max(0,1.83-u*u));
      path([[u,.11,-z],[u,.11,z]],'#90765b24');
      path([[z,.11,u],[-z,.11,u]],'#90765b24');
    }
    ring(1.35,.11,'#83674e64');ring(.60,.11,'#9a7a534a');
    for(let i=0;i<90;i++){
      const v=[Math.cos(i*PI/45),0,Math.sin(i*PI/45)];
      path([along([0,.11,0],v,1.35),along([0,.11,0],v,i%5===0?1.3:1.33)],'#6c665791');
    }
    const order=points.map(([id,c,axis,med],i)=>{
      const aimed=unit(c.map(v=>-v));
      const ray=axis ? unit(aimed.map((v,j)=>v*blend+axis[j]*(1-blend))) : aimed;
      const end=along(c,ray,norm(c));
      return {id,i,c,axis,med,ray,end,screen:project(c)};
    }).sort((a,b)=>a.screen[2]-b.screen[2]);
    locations=order;
    for(const o of order){
      const {c,axis,ray,end,i}=o;
      const foot=[c[0],.11,c[2]];
      path([c,foot],'#a78d7175',.75);dot(project(foot),1.6,'#9a705fac');
      if(!axis)continue;
      const active=i===index, hue=active?'#bc451b':'#3e7063';
      path([c,end],active?hue:blend>.5?'#50847188':'#5c665f88',active?2:.85);
      if(blend<.995)dot(project(end),active?3:1.9,active?hue:'#276958');
      if(active){
        const before=along(c,axis,norm(c));
        ctx.setLineDash([4,5]);path([c,blend>.5?before:[0,0,0]],'#a5483acc',1.3);ctx.setLineDash([]);
        path([before,c,[0,0,0]],null,0,'#cd923626');
      }
    }
    ring(.095,0,'#59746499');ring(.045,0,'#457166');
    const origin=project([0,0,0]);
    ctx.shadowColor='#9f5520';ctx.shadowBlur=0;dot(origin,4.2,'#701f0f');ctx.shadowBlur=0;
    stroke([origin,[344,157],[389,157]],'#5b544bdd',.9);
    ctx.fillStyle='#201912';ctx.font='12px ui-monospace, monospace';ctx.fillText('HEAD',350,151);
    for(const {id,c,i,screen,axis,ray} of [...order.filter(o=>o.i!==index),order.find(o=>o.i===index)]){
      const active=i===index;
      const right=unit(cross(ray,[0,1,0])),up=unit(cross(right,ray));
      const color=active?'#9a3c20':axis?'#2b4f46':'#5b483e';
      if(!axis){
        ctx.strokeStyle=color;ctx.lineWidth=1.3;
        ctx.beginPath();ctx.arc(screen[0],screen[1],5.2,0,PI*2);ctx.stroke();continue;
      }
      const plane=(d,x,y)=>[[-x,-y],[x,-y],[x,y],[-x,y]].map(([u,v])=>along(along(along(c,ray,d),right,u),up,v));
      const base=plane(-.026,.033,.025),front=plane(.017,.033,.025),frame=plane(.115,.075,.055);
      path([...frame,frame[0]],active?'#a14322':'#36615899',.86,active?'#d29d5926':'#7f968522');
      frame.forEach(pt=>path([c,pt],active?'#a14322':'#35574799',.8));
      path(front,color,1,active?'#bb5f39':'#94b6a7');
      front.forEach((pt,j)=>path([pt,base[j],base[(j+1)%4],front[(j+1)%4]],color,.7,active?'#d27838':'#8fa198'));
      path(base,color,.95,active?'#d58d59':'#d8e0d6');
      if(active){
        const [x,y]=screen, side=x<320?-1:1, bx=x+side*21, by=y>187?y+24:y-25;
        stroke([[x,y],[bx,by]],color,1.2);
        ctx.fillStyle=color;ctx.fillRect(bx-15,by-10,30,20);
        ctx.font='bold 13px ui-monospace, monospace';ctx.fillStyle='#fff6e1';ctx.textAlign='center';ctx.fillText(fixed(id),bx,by+4);ctx.textAlign='start';
      }
    }
  }
  function select(k){
    if(points[k]?.[3]==null)return;
    index=k;picker.value=String(k);
    message.textContent='Median turn '+points[k][3].toFixed(2)+'°';
    draw();
  }
  for(const [k,[id,c,a,median]] of points.entries()){
    if(median!=null) picker.add(new Option('Camera '+fixed(id),k));
  }
  picker.addEventListener('change',()=>select(+picker.value));
  function move(t){
    const amount=goal-blend;
    if(Math.abs(amount)<.004||matchMedia('(prefers-reduced-motion: reduce)').matches)blend=goal;
    else{blend+=amount*.135;timer=requestAnimationFrame(move);}
    draw();
  }
  angles.querySelectorAll('button').forEach((btn,i)=>btn.addEventListener('click',()=>{
    goal=i;
    angles.querySelectorAll('button').forEach((button,j)=>button.setAttribute('aria-pressed',j===i));
    cancelAnimationFrame(timer);move();
  }));
  const orbit=(a,h)=>{yaw=a;pitch=Math.max(.25,Math.min(1.19,h));draw()};
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);
    start=[e.clientX,e.clientY,yaw,pitch];
  });
  canvas.addEventListener('pointermove',e=>{
    if(!start||!e.isPrimary)return;
    orbit(start[2]-(e.clientX-start[0])*.009,start[3]+(e.clientY-start[1])*.006);
  });
  canvas.addEventListener('pointercancel',()=>{start=null;});
  canvas.addEventListener('pointerup',e=>{
    if(!start||!e.isPrimary)return;
    if(Math.hypot(e.clientX-start[0],e.clientY-start[1])<6){
      const r=canvas.getBoundingClientRect();
      const delta=p=>Math.hypot((e.clientX-r.left)*640/r.width-p.screen[0],(e.clientY-r.top)*408/r.height-p.screen[1]);
      const nearest=locations.filter(o=>o.axis).sort((a,b)=>delta(a)-delta(b))[0];
      if(delta(nearest)<28)select(nearest.i);
    }
    start=null;
  });
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home')orbit(-.38,.61);
    else orbit(yaw+(e.key==='ArrowLeft'?-.16:e.key==='ArrowRight'?.16:0),pitch+(e.key==='ArrowUp'?.08:e.key==='ArrowDown'?-.08:0));
  });
  $('.reset-rig').onclick=()=>{orbit(-.38,.61);select(7)};
  new ResizeObserver(()=>{
    canvas.width=Math.max(640,Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio)));
    canvas.height=Math.round(canvas.width*408/640);
    draw();
  }).observe(canvas);
  select(index);
})();
