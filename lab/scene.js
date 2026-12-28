// Coordinates are relative to the array span. The file holds no image textures.
function readScene(raw) {
  const buf = new DataView(raw);
  const count = buf.getUint16(0,true), size = buf.getUint16(2,true);
  let offset = 4;
  function positions(n) {
    const points = [];
    for (let i=0;i<n;i++,offset+=6)
      points.push([buf.getInt16(offset,true),buf.getInt16(offset+2,true),buf.getInt16(offset+4,true)]);
    return points;
  }
  const cloud=positions(count), sheet=positions(55*11), floor=positions(8*9), hull=positions(size);
  const normals=new Int8Array(raw,offset,size*3);
  return {cloud,sheet,floor,hull,normals};
}

// Orthographic projection, with a depth buffer shared by the surfaces and samples.
function drawScene(model,w,h,spin,tilt,zoom,mode) {
  const {cloud,sheet,floor,hull,normals}=model;
  const pixels=new Uint32Array(w*h), depth=new Float32Array(w*h).fill(Infinity);
  const color=(r,g,b)=>0xff000000|(b<<16)|(g<<8)|r;
  pixels.fill(color(245,247,249));
  const C=Math.cos(spin),S=Math.sin(spin),T=Math.sin(tilt),U=Math.cos(tilt);
  const wide=mode==='layout', sparse=mode==='cloud';
  const k=Math.min(w/760,h/424)*zoom*(wide?.62:1);
  function project([x,y,z]){
    x+=wide||sparse?0:48; y+=wide?-54:sparse?-50:68; z-=wide||sparse?79:50;
    const d=S*x+C*z;
    return [w/2+k*(-C*x+S*z),h/2-k*(U*y+T*d),d*U-T*y];
  }
  function dot([x,y,z],r,ink) {
    const left=Math.max(0,Math.ceil(x-r)),right=Math.min(w-1,Math.floor(x+r));
    const start=Math.max(0,Math.ceil(y-r)),bottom=Math.min(h-1,Math.floor(y+r));
    for(let v=start;v<=bottom;v++)for(let u=left;u<=right;u++){
      if((u-x)**2+(v-y)**2>r*r)continue;
      const i=v*w+u;
      if(depth[i]>z){depth[i]=z; pixels[i]=ink}
    }
  }
  function face(a,b,c,ink) {
    const [x,y,z]=a, dx=b[0]-x,dy=b[1]-y,ex=c[0]-x,ey=c[1]-y;
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<.001)return;
    const x0=Math.max(0,Math.floor(Math.min(x,b[0],c[0]))),x1=Math.min(w-1,Math.ceil(Math.max(x,b[0],c[0])));
    const y0=Math.max(0,Math.floor(Math.min(y,b[1],c[1]))),y1=Math.min(h-1,Math.ceil(Math.max(y,b[1],c[1])));
    for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
      const m=((u-x)*ey-(v-y)*ex)/det,n=((v-y)*dx-(u-x)*dy)/det;
      if(m<-.0001||n<-.0001||m+n>1.0001)continue;
      const d=z+(b[2]-z)*m+(c[2]-z)*n,i=w*v+u;
      if(d<depth[i]){depth[i]=d;pixels[i]=ink}
    }
  }
  function target(points,cols,rows,strips){
    const p=points.map(project);
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const j=row*(cols+1)+col;
      const light=(col+Math.floor(row/strips))%2;
      const shade=strips===1?0:Math.round(25*Math.min(1,row/19));
      const ink=light?color(214+shade,219+shade,224+shade):color(56-shade,68-shade,81-shade);
      face(p[j],p[j+1],p[j+cols+2],ink);
      face(p[j],p[j+cols+2],p[j+cols+1],ink);
    }
  }
  if(!sparse) {
    // Soft contact shading is a display cue only.
    const [cx,cy]=project([56,-156,113]);
    const radius=Math.max(1,46*k),rise=Math.max(1,radius*(.13+.5*Math.abs(T)));
    for(let y=Math.max(0,Math.floor(cy-2*rise));y<Math.min(h,cy+2*rise);y++){
      for(let x=Math.max(0,Math.floor(cx-2*radius));x<Math.min(w,cx+2*radius);x++){
        const shade=Math.round(72*Math.exp(-1.9*(((x-cx)/radius)**2+((y-cy)/rise)**2)));
        pixels[y*w+x]=color(245-shade,247-shade,249-shade);
      }
    }
    target(sheet,10,54,3); target(floor,8,7,1);
    hull.forEach((pt,i)=>{
      const x=normals[3*i]/124,y=normals[3*i+1]/124,z=normals[3*i+2]/124;
      const lambert=Math.max(0,.48*x+.74*y-.47*z);
      const rim=Math.min(1,Math.abs(U*(x*S+z*C)-y*T));
      const b=.69*lambert+.18*(1-rim)+.12*(y+1)/2;
      dot(project(pt),Math.max(1.25,2.12*k),color(20+114*b|0,46+136*b|0,84+146*b|0));
    });
  }
  const selected=color(27,76,148),other=color(88,107,124);
  for(const pt of cloud){
    if(!wide && !sparse && ((pt[0]+47)**2+(pt[2]-64)**2>385**2 || pt[1]>114))continue;
    if(!sparse&&!wide && (pt[1]>-148 || pt[0]<103 || pt[0]>259 || pt[2]<-7 || pt[2]>192)) continue;
    const p=project(pt);
    dot(p,Math.max(1,(sparse?1.33:.91)*k),sparse&&pt[1]>-146?selected:other);
  }
  return {rgba:new Uint8ClampedArray(pixels.buffer),project};
}

function mountScene(rig) {
  const section=document.getElementById('rig');
  const el=id=>document.getElementById(id);
  const canvas=el('reconstruction'), ctx=canvas.getContext('2d');
  if(!ctx)return;
  let spin,tilt,zoom,mode,frame,drag;
  const captions={
    fit:'The blue surface comes from outlines in ten views. The curved board and floor target are fitted separately. The loose points on the left belong to a patterned mat.',
    cloud:'Each dot is a distinct position after filtering and rounding. The board gives many matches. Most of the plain floor gives none.',
    layout:'The camera symbols mark all 25 estimated positions. The scene and cameras share one coordinate system, scaled to the widest camera separation.'
  };
  let scene;
  function render(){
    if(!canvas.clientWidth||!canvas.clientHeight)return;
    const scale=Math.min(drag?1:2,(drag?920:2100)/canvas.clientWidth);
    const w=canvas.width=Math.round(canvas.clientWidth*scale);
    const h=canvas.height=Math.round(canvas.clientHeight*scale);
    const {rgba,project}=drawScene(scene,w,h,spin,tilt,zoom,mode);
    ctx.putImageData(new ImageData(rgba,w,h),0,0);
    if(mode==='layout'){
      const xy=p=>project(p.map(v=>v*1000));
      ctx.strokeStyle='#154397';ctx.lineWidth=Math.max(1.5,w/840);
      for(const [i,c] of rig.centers.entries()){
        const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>
          xy(c.map((v,j)=>v+rig.axes[i][0][j]*x*.023+rig.axes[i][1][j]*y*.017+rig.axes[i][2][j]*.047)));
        ctx.beginPath();
        for(const [x,y] of corners)ctx.lineTo(x,y);
        ctx.closePath();ctx.fillStyle='#aec9efab';ctx.fill();
        const [cx,cy]=xy(c);
        for(const [x,y] of corners){ctx.moveTo(cx,cy);ctx.lineTo(x,y)}
        ctx.stroke();
        ctx.fillStyle='#143776';ctx.beginPath();ctx.arc(cx,cy,Math.max(2.5,w/255),0,7);ctx.fill();
      }
    }
    el('scene-poster').hidden=true;
  }
  function queue(){
    tilt=Math.max(-.55,Math.min(Math.PI/2,tilt));
    zoom=Math.max(.39,Math.min(2.85,zoom));
    cancelAnimationFrame(frame);frame=requestAnimationFrame(render);
  }
  function reset(next){
    mode=next; spin=.29;
    tilt=mode==='layout'?.49:.38;
    zoom=({fit:.88,cloud:.51,layout:.745})[mode];
    for(const b of section.querySelectorAll('[data-scene]'))b.setAttribute('aria-pressed',b.dataset.scene===mode);
    el('scene-caption').textContent=captions[mode];queue();
  }
  fetch('lab/scene.bin?v=1').then(res=>{
    if(!res.ok)throw Error('Scene unavailable');
    return res.arrayBuffer();
  }).then(bytes=>{
    scene=readScene(bytes);
    section.querySelector('.viewbar').hidden=false;
    canvas.hidden=false;
    for(const b of section.querySelectorAll('[data-scene]'))b.onclick=()=>reset(b.dataset.scene);
    el('scene-reset').onclick=()=>reset(mode);
    el('scene-above').onclick=()=>{tilt=Math.PI/2;spin=0;zoom=mode==='fit'?.59:mode==='layout'?.57:.35;queue()};
    el('scene-in').onclick=()=>{zoom*=1.18;queue()};
    el('scene-out').onclick=()=>{zoom/=1.18;queue()};
    canvas.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,spin,tilt];
    };
    canvas.onpointermove=e=>{
      if(!drag)return;
      spin=drag[2]-(e.clientX-drag[0])*5/canvas.clientWidth;
      tilt=drag[3]+(e.clientY-drag[1])*2.5/canvas.clientHeight;queue();
    };
    canvas.onlostpointercapture=()=>{drag=null;queue()};
    canvas.onkeydown=e=>{
      if(e.key==='Escape')return reset(mode);
      if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','+','-','='].includes(e.key))return;
      e.preventDefault();
      spin+=e.key==='ArrowLeft'?.14:e.key==='ArrowRight'?-.14:0;
      tilt+=e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0;
      zoom*=e.key==='-'?.85:['+','='].includes(e.key)?1.18:1;
      queue();
    };
    reset('fit');window.addEventListener('resize',queue);
    if(window.ResizeObserver)new ResizeObserver(queue).observe(canvas.parentElement);
  }).catch(()=>{
    canvas.hidden=true;el('scene-poster').hidden=false;section.querySelector('.viewbar').hidden=true;
    el('scene-caption').textContent='Still view of the fitted surfaces. Reload to try the interactive model again.';
  });
}
