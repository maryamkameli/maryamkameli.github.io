(() => {
'use strict';
const $ = s => document.getElementById(s);
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
const ink='#342e28', red='#a63f27', teal='#13665e';
const rad=Math.PI/180;
const pad = n=>('0'+n).slice(-2);
function drawPath(c,p,col,width=2){
  c.beginPath();
  p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.lineWidth=width;c.strokeStyle=col;c.lineCap='round';c.lineJoin='round';c.stroke();
}
function dot(c,x,y,r,col){
  c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
}
function chart(c){
  c.fillStyle='#efebe1';c.fillRect(0,0,800,460);
  c.lineWidth=1;
  for(let y=30;y<=450;y+=40) drawPath(c,[[0,y],[800,y]],'#e4ddce',1);
  for(let x=40;x<800;x+=40) drawPath(c,[[x,0],[x,460]],'#e4ddce',1);
  c.font='20px Georgia'; c.fillStyle=ink;
}
function group(id,fn){
  const all=Array.from($(id).querySelectorAll('button'));
  all.forEach((b,i)=>b.onclick=()=>{
    all.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    fn(i);
  });
}
function scrub(canvas,fn){
  function move(e){
    const r=canvas.getBoundingClientRect();
    fn(clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1));
  }
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);move(e)});
  canvas.addEventListener('pointermove',e=>{if(e.buttons)move(e)});
}
async function resource(name,format='text'){
  const r=await fetch('lab/'+name);
  if(!r.ok)throw Error(name);
  return r[format]();
}
function fail(id){
  return ()=>$(id).textContent='The data could not load. Reload the page or use the source files below.';
}
async function room(){
  const read=async filename=>(await resource(filename)).trim().split('\n').slice(1).map(l=>l.split(',').map(Number));
  const [sparse,tracks]=await Promise.all([read('cloud.csv'),read('tracks.csv')]);
  const c=$('room-view').getContext('2d');
  const orbit=$('orbit');
  let mode=0;
  function draw(){
    const az=+orbit.value*rad,cs=Math.cos(az),sn=Math.sin(az);
    const project=([x,y,z])=>{
      const u=(x+62)*cs-(y+85)*sn,v=(x+62)*sn+(y+85)*cs;
      return [400+u*.82,221+v*.42-(z-135)*.65];
    };
    const path=(p,color,w)=>drawPath(c,p.map(project),color,w);
    c.fillStyle='#f2eee5';c.fillRect(0,0,800,460);
    for(let i=-300;i<=200;i+=50){
      path([[i,-360,0],[i,185,0]],'#d6cdbd',1);
      path([[-300,i,0],[200,i,0]],'#d6cdbd',1);
    }
    let view=mode? sparse : tracks;
    view.forEach(([x,y,z,r,g,b])=>{
      dot(c,...project([x,y,z]),mode?3.7:2.6,mode?red:'rgb('+[r*.83,g*.83,b*.83]+')');
    });
    const a=[123,300,160], b=[-32,48,160];
    const mid=a.map((x,k)=>(x+b[k])/2);
    if(mode){
      c.globalAlpha=.19;
      sparse.filter((_,i)=>i%11===0).forEach(p=>path([a,p,b],teal,1));
      c.globalAlpha=1;
    }
    path([a,b],ink,2);
    [a,mid,b].forEach((v,i)=>{
      const [x,y]=project(v);
      dot(c,x,y,7,i===1?red:teal);
      c.fillStyle=ink;c.font='bold 19px Georgia';
      c.fillText(['Start','Check','End'][i],Math.min(x+12,724),y+6);
    });
    $('room-status').textContent=view.length+' points  ·  '+orbit.value+'° rotation';
  }
  group('room-type',i=>{mode=i;draw()});
  orbit.oninput=draw;
  scrub(c.canvas,x=>{orbit.value=Math.round(x*360)-180;draw()});draw();
}
async function motion(){
  const {start,xy}=await resource('pose.json','json');
  const c=$('motion-view').getContext('2d'), seek=$('pose-time');
  const bones=[[0,1],[1,3],[0,2],[2,4],[5,6],[5,7],[7,9],[6,8],[8,10],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16]];
  let lag=4;
  function draw(){
    chart(c);
    const n=+seek.value,now=xy[n],truth=xy[n+lag];
    const predicted=now.map((p,i)=>p.map((x,j)=>x+(x-xy[n-4][i][j])*lag/4));
    const error=p=>p.reduce((sum,[x,y],i)=>sum+Math.hypot(x-truth[i][0],y-truth[i][1]),0)/17;
    [now,predicted].forEach((pose,k)=>{
      const all=pose.concat(truth);
      const center=[0,1].map(j=>all.reduce((sum,p)=>sum+p[j],0)/all.length);
      const sc=Math.min(.445, ...all.flatMap(p=>[170/(Math.abs(p[0]-center[0])+1),154/(Math.abs(p[1]-center[1])+1)]));
      const offset=k*400+200;
      const skeleton=(s,col,weight)=>{
        const points=s.map(([x,y])=>[offset+(x-center[0])*sc,224+(y-center[1])*sc]);
        bones.forEach(pair=>drawPath(c,pair.map(a=>points[a]),col,weight));
        points.forEach(pt=>dot(c,...pt,weight*.72,col));
      };
      skeleton(truth,'#88877e',5);
      skeleton(pose,k?red:teal,3.4);
      c.textAlign='center';c.fillStyle=ink;c.font='23px Georgia';
      c.fillText(k?'Linear extrapolation':'Last pose',offset,38);
      c.fillText(error(pose).toFixed(1)+' px',offset,433);
    });
    drawPath(c,[[400,17],[400,443]],'#bcb2a1',1);
    $('pose-status').textContent='Frame '+(start+n)+' → '+(start+n+lag)+'  ·  gray shows the target';
  }
  group('ahead',i=>{lag=[1,4,8,12][i];draw()});seek.oninput=draw;draw();
}
async function focus(){
  const [{w,b},buffer]=await Promise.all([resource('network.json','json'),resource('museum.rgb','arrayBuffer')]);
  const pixels=new Uint8Array(buffer);
  if(pixels.length!==320*180*3)throw Error('Invalid input');
  const c=$('focus-view').getContext('2d'),out=c.createImageData(640,360);
  const get=(x,y)=>3*(clamp(y,0,179)*320+clamp(x,0,319));
  let cx=160,cy=90,radius=48;
  const lum=new Float64Array(57600),patch=new Float64Array(25),base=new Uint8ClampedArray(640*360*4);
  for(let i=0;i<lum.length;i++)lum[i]=(pixels[i*3]+pixels[i*3+1]+pixels[i*3+2])/3;
  for(let y=0;y<360;y++)for(let x=0;x<640;x++){
    const u=x/2-.25,v=y/2-.25,l=Math.floor(u),t=Math.floor(v),a=u-l,d=v-t;
    let p=(y*640+x)*4;
    for(let k=0;k<3;k++)base[p+k]=Math.round((1-d)*((1-a)*pixels[get(l,t)+k]+a*pixels[get(l+1,t)+k])+d*((1-a)*pixels[get(l,t+1)+k]+a*pixels[get(l+1,t+1)+k]));
    base[p+3]=255;
  }
  function draw(){
    let count=0;
    out.data.set(base);
    const residual=new Float64Array(4);
    for(let y=Math.max(cy-radius,0);y<Math.min(cy+radius,180);y++)for(let x=Math.max(cx-radius,0);x<Math.min(cx+radius,320);x++){
      if((x-cx)**2+(y-cy)**2>=radius**2)continue;
      count++;
      const center=get(x,y);
      for(let n=0;n<25;n++)patch[n]=(lum[get(x+n%5-2,y+Math.floor(n/5)-2)/3]-lum[center/3])/64;
      residual.set(b[1]);
      for(let h=0;h<20;h++){
        let v=b[0][h];
        for(let k=0;k<25;k++)v+=patch[k]*w[0][20*k+h];
        if(v>0)for(let k=0;k<4;k++)residual[k]+=v*w[1][h*4+k];
      }
      for(let j=0;j<4;j++){
        const dest=((y*2+(j>>1))*640+2*x+j%2)*4;
        for(let k=0;k<3;k++)out.data[dest+k]=pixels[center+k]+64*residual[j];
      }
    }
    c.putImageData(out,0,0);
    if(radius>0&&radius<200){
      c.beginPath();c.arc(2*cx,2*cy,radius*2,0,Math.PI*2);
      c.lineWidth=2.5;c.strokeStyle='#21180c85';c.stroke();
      c.lineWidth=1.4;c.strokeStyle='#fffcee';c.stroke();
    }
    $('focus-status').textContent=count.toLocaleString('en-US')+' / 57,600 patches  ·  '+(count/576).toFixed(1)+'% evaluated by the network';
  }
  group('radius',i=>{radius=[0,24,48,80,400][i];draw()});
  scrub(c.canvas,(x,y)=>{cx=Math.round(319*x);cy=Math.round(179*y);if(radius<200)draw()});
  c.canvas.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();cx=clamp(cx+({ArrowRight:5,ArrowLeft:-5}[e.key]||0),0,319);
    cy=clamp(cy+({ArrowDown:5,ArrowUp:-5}[e.key]||0),0,179);draw();
  };
  draw();
}
function wheel(){
  group('samples',i=>{
    const n=[1,8,32,128][i];
    $('motor').src='lab/wheel-'+n+'.jpg';
    $('motor').alt='Path traced front wheel at '+n+' samples per pixel';
    $('wheel-status').textContent=n+' samples per pixel  ·  '+['0.330 RMSE','0.117 RMSE','0.064 RMSE','reference render'][i];
  });
}
function emg(){
  const c=$('leg-view').getContext('2d'),t=$('signal-time');
  let windowLength=80,seed=75;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)*2-1;
  const signal=Array.from({length:1200},(_,i)=>rnd()*(.04+(i>=220&&i<520?.96:0)+(i>=660&&i<1020?.52:0)));
  function draw(){
    chart(c);
    const n=+t.value;
    let total=0;
    const envelope=signal.map((s,i)=>{
      total+=s*s-(i>=windowLength?signal[i-windowLength]**2:0);
      return Math.sqrt(Math.max(total,0)/windowLength);
    });
    const delay=envelope.findIndex(x=>x>.30)-220;
    c.fillStyle=ink;c.fillText('Simulated signal',25,50);
    c.fillText('Trailing RMS',25,257);
    drawPath(c,signal.map((v,j)=>[25+j*.39,143-v*80]),'#80776d',1);
    drawPath(c,envelope.map((v,j)=>[25+j*.39,391-v*172]),teal,3);
    drawPath(c,[[25,339.4],[493,339.4]],'#ac7657',1.5);
    drawPath(c,[[25+n*.39,56],[25+n*.39,404]],red,2);
    const theta=Math.min(1,envelope[n]/.65)*65*rad, knee=[644,227];
    const foot=[644+151*Math.sin(theta),227+151*Math.cos(theta)];
    const stroke=(p,w,col)=>drawPath(c,p,col,w);
    stroke([[516,236],[610,236],[610,406]],9,'#897866');
    stroke([[520,85],[541,202]],59,'#40574e');
    dot(c,514,43,28,'#a77353');
    stroke([[535,203],[589,210],knee],47,'#41464c');
    stroke([knee,foot],31,'#c59270');
    dot(c,...knee,18,'#40464d');
    stroke([foot,[foot[0]+31*Math.cos(theta),foot[1]-31*Math.sin(theta)]],21,ink);
    c.fillStyle=red;c.fillText(Math.round(theta/rad)+'°',688,209);
    $('leg-status').textContent=n+' ms  ·  first threshold crossing '+delay+' ms after burst onset';
  }
  group('rms',i=>{windowLength=[20,80,200][i];draw()});t.oninput=draw;draw();
}
if($('room-view')){
  room().catch(fail('room-status'));motion().catch(fail('pose-status'));focus().catch(fail('focus-status'));wheel();emg();
}
})();
