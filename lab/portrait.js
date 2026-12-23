// Procedural, articulated Gaussian primitives. Coordinates are object-local.
(() => {
  const id=s=>document.getElementById(s),canvas=id('splat-view');
  if(!canvas)return;
  const ctx=canvas.getContext('2d'),points=[],sprites=new Map(),PI=Math.PI;
  let seed=813;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n)};
  function particle(pos,normal,radius,color,part=''){
    points.push({pos,normal,radius,color,part});
  }
  function ball(center,r,tint,n,part='',size=1){
    const radius=Math.sqrt((r[0]*r[1]+r[1]*r[2]+r[0]*r[2])*4*PI/(3*n))*.74*size;
    for(let i=0;i<n;i++){
      const y=1-2*(i+.5)/n,t=i*2.39996323,h=Math.sqrt(1-y*y);
      const u=[h*Math.cos(t),y,h*Math.sin(t)];
      const p=center.map((v,j)=>v+u[j]*r[j]);
      particle(p,unit(u.map((v,j)=>v/r[j])),radius,tint,part);
    }
  }
  const skin=[221,150,103],hair=[66,41,31],iris=[44,33,29];
  ball([0,0,0],[.76,.91,.75],skin,4600);
  ball([0,-.42,.10],[.634,.64,.595],skin,2300,'jaw');
  ball([0,-.95,-.075],[.366,.554,.35],[189,117,78],980);
  ball([0,-1.86,-.075],[1.58,.68,.88],[43,104,90],3100);
  ball([0,-1.32,0],[.575,.185,.494],[37,77,65],820);
  for(let side of [-1,1]){
    ball([side*.727,-.16,-.02],[.134,.236,.127],skin,350);
    ball([side*.805,-.365,.032],[.052,.073,.055],[254,191,72],125);
    ball([side*.281,.023,.69],[.125,.103,.052],[255,239,213],290,'eye');
    ball([side*.281,.024,.746],[.062,.075,.022],iris,162,'eye');
    ball([side*.26,.046,.773],[.016,.015,.01],[255,250,235],25,'eye');
    for(let i=0;i<35;i++){
      const x=i/34;
      particle([side*(.14+.31*x),.204+.04*Math.sin(PI*x),.745-.165*x],[0,0,1],.021,hair);
    }
    ball([side*.434,-.217,.55],[.103,.05,.038],[211,100,68],75);
  }
  ball([0,-.158,.744],[.099,.154,.106],[231,152,99],260);
  for(let i=0;i<50;i++){
    const x=2*i/49-1;
    particle([x*.25,-.472+.072*x*x,.717-.041*x*x],[0,0,1],.022,[123,46,37],'lip');
  }
  for(let j=0;j<68;j++){
    let t=PI*(.12+1.76*j/67),c=Math.cos(t);
    const span=.71+.17*random();
    const p=[span*Math.sin(t),.24+.745*Math.cos(t),-.35+.29*random()];
    if(c<-.42)p[0]=Math.sign(p[0])*.67;
    ball(p,[.24,.26,.259],hair,110);
  }
  for(let j=0;j<21;j++){
    const t=PI*(j/20-.5);
    ball([.69*Math.sin(t),.43+.44*Math.cos(t)+.072*random(),.21+.18*random()],
         [.156,.167,.184],j%3?[72,43,30]:[91,55,38],150);
  }
  // A sprite spans six standard deviations in each direction.
  function sprite(col){
    if(sprites.has(col))return sprites.get(col);
    const tmp=document.createElement('canvas');
    tmp.width=tmp.height=40;
    const c=tmp.getContext('2d'),g=c.createRadialGradient(20,20,0,20,20,20);
    for(let i=0;i<=18;i++)g.addColorStop(i/18,'rgba('+col+','+(.88*Math.exp(-.5*(i/6)**2))+')');
    c.fillStyle=g;c.fillRect(0,0,40,40);sprites.set(col,tmp);return tmp;
  }
  const angle=id('turn-head'),pose=id('expression');
  let skip=1;
  function draw(){
    const t=angle.value*PI/180,cos=Math.cos(t),sin=Math.sin(t),exp=pose.value/100;
    const visible=[];
    for(let i=0;i<points.length;i+=skip){
      const p=points[i],n=p.normal;
      let [x,y,z]=p.pos;
      if(p.part==='eye')y=.02+(y-.02)*(1-exp*.94);
      if(p.part==='lip')y+=exp*(.14*(x/.25)**2-.061);
      if(p.part==='jaw')y-=.07*exp;
      const X=x*cos+z*sin,Z=z*cos-x*sin;
      const k=151*6/(6-Z),nz=n[2]*cos-n[0]*sin,nx=n[0]*cos+n[2]*sin;
      const light=.56+.54*Math.max(0,-.51*nx+.54*n[1]+.67*nz);
      const col=p.color.map(v=>Math.min(255,Math.round(light*v/8)*8)).join(',');
      visible.push([Z,400+X*k,191-y*k,3*k*p.radius,col]);
    }
    visible.sort((a,b)=>a[0]-b[0]);
    ctx.fillStyle='#e9dfce';ctx.fillRect(0,0,800,460);
    visible.forEach(([,x,y,r,col])=>ctx.drawImage(sprite(col),x-r,y-r,2*r,2*r));
    id('splat-status').textContent=visible.length.toLocaleString('en-US')+' splats  ·  yaw '+angle.value+'°';
  }
  let pending=false;
  function request(){if(!pending){pending=true;requestAnimationFrame(()=>{draw();pending=false})}}
  angle.oninput=pose.oninput=request;
  for(const b of id('density').querySelectorAll('button'))b.onclick=()=>{
    skip=+b.value;
    for(const q of id('density').querySelectorAll('button'))q.setAttribute('aria-pressed',String(q===b));
    request();
  };
  draw();
})();
