(()=>{

/* Local shelf coordinates: right, up, towards camera. Units = one camera baseline. */
function makeModel(data,texture){
 const faces=[],get=(p)=>{let i=(Math.round(p[1])*1000+Math.round(p[0]))*4;return Array.from(texture.subarray(i,i+3))};
 const mul=(c,a)=>c.map(x=>Math.min(255,Math.max(0,Math.round(x*a))));
 let id=0;
 function quad(p,c,t=null){faces.push({p,c,t,id})}
 function cube(l,r,b,t,f,g,c,uv=null,rot=0){
  let a=(l+r)/2,e=(g+f)/2;
  function pt(x,y,z){return [a+(x-a)*Math.cos(rot)+(z-e)*Math.sin(rot),y,e-(x-a)*Math.sin(rot)+(z-e)*Math.cos(rot)]}
  const q=[[l,t,f],[r,t,f],[r,b,f],[l,b,f],[l,t,g],[r,t,g],[r,b,g],[l,b,g]].map(p=>pt(...p))
  ;[[0,1,2,3],[1,5,6,2],[4,0,3,7],[4,5,1,0],[3,2,6,7],[5,4,7,6]].forEach((ii,i)=>quad(ii.map(k=>q[k]),mul(c,[1,.76,.86,1.06,.53,.65][i]),i?null:uv))
 }
 let W=data.w,H=data.h+.032,cream=[224,218,204];
 // Body in five pieces. Slotted steel standards on the two side panels.
 cube(-W,W,0,H,-.675,-.69,[125,116,101])
 for(let s of [-1,1]){
  let x=s*(W+.026)
  cube(x-.026,x+.026,-.041,H,.009,-.69,cream)
  for(let z of [-.062,-.568]){
   let u=s*(W-.004)
   cube(u-.006,u+.006,.001,H,z+.02,z-.02,[191,186,172])
   for(let j=0;j<8;j++){
    let a=u-s*.0065
    cube(a-.001,a+.001,.053+j*.086,.063+j*.086,z+.007,z-.007,[58,53,43])
   }
  }
 }
 cube(-W-.052,W+.052,H,H+.061,.023,-.69,[234,227,211])
 cube(-W-.052,W+.052,-.042,0,.009,-.69,[238,231,214])
 cube(-W-.052,W+.052,-.006,0,.010,.008,[251,245,233])
 cube(-W,W,H-.022,H,-.035,-.06,[169,157,147])
 // Rectify slight overlaps at the top and bottom due to independent depth fits.
 let books=data.books.map((b,k)=>{let p=b.xyz;return {left:[p[0][0],p[3][0]],right:[p[1][0],p[2][0]],height:[p[0][1],p[1][1]]}})
 for(let j=0;j<2;j++) for(let i=0;i<books.length-1;i++){
   let a=books[i],b=books[i+1],sep=(a.right[j]+b.left[j])/2;
   if(a.right[j]>b.left[j]-.003){a.right[j]=sep-.0015;b.left[j]=sep+.0015}
 }
 data.books.forEach((b,k)=>{
  id=k+1;let uv=b.uv,a=books[k],z=b.z,dep=Math.min(.395,.652+z-.32*Math.abs(b.final[2])),back=z-dep
  let samples=Array.from({length:15},(_,i)=>get(uv[0].map((v,j)=>v*.90+uv[1][j]*.10+(uv[3][j]-v)*(.06+i*.052))))
  let c=[0,1,2].map(j=>samples.map(v=>v[j]).sort((a,b)=>a-b)[6])
  function mix(p,q,u){return p.map((x,j)=>x*(1-u)+q[j]*u)}
  function edge(s,d){
   let [z0,l,m]=b.final
   let top=a.height[0]*(1-s)+a.height[1]*s
   let u=a.left[0]*(1-s)+a.right[0]*s, v=a.left[1]*(1-s)+a.right[1]*s
   const offset=(x,y)=>l*(x-b.x0[0])+m*(y-b.x0[1])
   return [[u,top,d+offset(u,top)],[v,.001,d+offset(v,.001)]]
  }
  function span(s){return [mix(uv[0],uv[1],s),mix(uv[3],uv[2],s)]}
  // Two narrow cover lips, a rounded textured spine and a recessed page block.
  const steps=[0,.04,.11,.27,.5,.73,.89,.96,1]
  for(let i=0;i<8;i++){
    let s=steps[i],t=steps[i+1],D=u=>z-.004*Math.pow(2*u-1,4),[A,B]=edge(s,D(s)),[C,E]=edge(t,D(t)),[U,V]=span(s),[S,T]=span(t)
    quad([A,C,E,B],mul([255,255,255],[.72,.9,.98,1,1,.96,.83,.64][i]),[U,S,T,V])
  }
  let lip=Math.min(.17,.003/(a.right[0]-a.left[0]))
  for(let [l,r,color,last] of [[0,lip,c,back],[lip,1-lip,[217,204,176],back+.01],[1-lip,1,c,back]]){
   let [p,q]=edge(l,z-.004),[u,v]=edge(r,z-.004),[h,j]=edge(l,last),[m,n]=edge(r,last)
   quad([p,u,m,h],mul(color,.95));quad([q,v,n,j],mul(color,.61))
   quad([p,h,j,q],mul(c,.87));quad([m,u,v,n],mul(c,.67));quad([m,h,j,n],mul(color,.72))
   if(l===lip)for(let i=1;i<12;i++){
    let f=i/12;quad([mix(p,u,f),mix(p,u,f+.009),mix(h,m,f+.009),mix(h,m,f)].map(([x,y,z])=>[x,y+.0004,z]),[171,157,134])
   }
  }
 })
 id=0
 // Low rounded cases. Approximate placement in front of the books.
 function rounded(x,y,z,l,d,r,theta,finishes){
   let last=null
   for(const [dy,rad,col] of finishes){
     let path=[]
     for(let i=0;i<4;i++){
       let xx=l/2-r,zz=d/2-r
       for(let j=0;j<5;j++){
         let u=i*Math.PI/2+j*Math.PI/8,s=(i===0||i===3?xx:-xx)+rad*Math.cos(u),t=(i<=1?zz:-zz)+rad*Math.sin(u)
         path.push([x+s*Math.cos(theta)-t*Math.sin(theta),y+dy,z+s*Math.sin(theta)+t*Math.cos(theta)])
       }
     }
     if(last)for(let j=0;j<20;j++){let k=(j+1)%20;quad([path[j],path[k],last[k],last[j]],mul(col,.9+.25*Math.sin(j*Math.PI/10)))}
     last=path
   }
   for(let j=0;j<20;j++){let mid=[x,last[0][1],z];quad([mid,last[j],last[(j+1)%20],mid],finishes[finishes.length-1][2])}
 }
 const dark=[[0,.01,[33,32,31]],[.007,.016,[58,55,53]],[.024,.016,[43,42,41]],[.026,.014,[25,23,21]],[.032,.016,[69,66,65]],[.039,.011,[50,47,44]]]
 rounded(.108,.001,-.086,.303,.143,.016,.455,dark)
 rounded(.095,.04,-.089,.269,.13,.016,.455,[[0,.01,[23,22,21]],[.007,.016,[31,30,29]],[.026,.016,[44,42,40]],[.032,.011,[29,27,25]]])
 rounded(.704,.001,-.104,.312,.106,.016,.364,dark)
 return faces
}
if(typeof module!=='undefined')module.exports=makeModel;

function viewer(faces,tex,pts){
 const rgb=(r,g,b)=>0xff000000|(b<<16)|(g<<8)|r;
 const stops=[[222,232,242],[162,195,224],[92,148,202],[44,98,167],[16,48,93]];
 function depth(z){
  let u=Math.min(3.999,Math.max(0,4*(z+.68)/.72)),a=Math.floor(u),b=u-a
  return rgb(...stops[a].map((v,i)=>Math.round(v+(stops[a+1][i]-v)*b)))
 }
 let palette=Array.from({length:1025},(_,i)=>depth(i/1024-.7))
 const view=new DataView(pts.buffer,pts.byteOffset,pts.byteLength)
 function render(w,h,angle,elev,zoom,mode,pull=0,active=0,dx=0,dy=0){
  let buf=new Uint32Array(w*h),zbuf=new Float32Array(w*h),pick=new Uint8Array(w*h)
  let s=Math.min(w/2.55,h/1.28)*zoom,C=Math.cos(angle),S=Math.sin(angle),V=Math.cos(elev),T=Math.sin(elev)
  function project(x,y,z,k){
    z+=.34;y-=.365
    if(k){
      x+=(k-13)*.024*pull;z+=pull*(k%2===0?.33:.12)+(k===active?.31:0);y+=pull*(k%2===0?.055:0)
    }
    let u=x*C-z*S,v=x*S+z*C,y2=V*y-T*v,z2=y*T+v*V
    let r=1/(4.6-z2)
    return [w*(.5+dx)+s*4.6*u*r,h*(.5+dy)-s*4.6*y2*r,r]
  }
  buf.fill(mode==='points'?rgb(29,36,44):rgb(245,247,249))
  // Contact shadow beneath the cabinet, in the shelf coordinate system.
  if(mode!=='points'&&!pull)for(let j=0;j<h;j++){
    let ry=(h*(.5+dy)-j)/(4.6*s)
    let den=T-V*ry
    if(den<=.0001)continue
    let D=(.422+4.6*T)/den
    let zz=(4.6-D+.422*T)/V
    if(Math.abs(zz)>2.3)continue
    for(let i=0;i<w;i++){
      let xx=(i-w*(.5+dx))*D/(4.6*s)
      let X=xx*C+zz*S,Z=-xx*S+zz*C
      let ex=Math.max(0,Math.abs(X)-1.02),ez=Math.max(0,Math.abs(Z)-.35)
      let d=ex*ex+ez*ez
      if(d<.042){
        let dark=Math.round(47*Math.exp(-160*d))
        buf[j*w+i]=rgb(245-dark,247-dark,249-dark)
      }
    }
  }
  if(mode==='points'){
    let n=Math.max(1,Math.floor(s*.0028))
    for(let k=0;k<pts.length;k+=9){
      let [x,y,z]=project(view.getInt16(k,true)*.0001,view.getInt16(k+2,true)*.0001,view.getInt16(k+4,true)*.0001,0)
      x=Math.round(x);y=Math.round(y)
      if(x<n||x>=w-n||y<n||y>=h-n)continue
      let color=rgb(pts[k+6],pts[k+7],pts[k+8])
      for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){
        let o=(y+j)*w+x+i;if(z>zbuf[o]){zbuf[o]=z;buf[o]=color}
      }
    }
  }else{
    function tri(face,p,q,r,a,b,c){
      let x1=q[0]-p[0],x2=r[0]-p[0],y1=q[1]-p[1],y2=r[1]-p[1],det=x1*y2-x2*y1
      if(Math.abs(det)<.001)return
      let x0=Math.max(0,Math.ceil(Math.min(p[0],q[0],r[0]))),xe=Math.min(w-1,Math.floor(Math.max(p[0],q[0],r[0])))
      let y0=Math.max(0,Math.ceil(Math.min(p[1],q[1],r[1]))),ye=Math.min(h-1,Math.floor(Math.max(p[1],q[1],r[1])))
      let color=rgb(...face.c),tex=face.t,bright=face.c[0]/255
      if(mode==='support')color=tex?(face.id<=22?rgb(40,87,158):rgb(169,191,213)):(face.id?rgb(141,152,162):rgb(184,192,201))
      if(tex&&mode==='color')bright*=1.04
      let zz=face.p.map(v=>v[2]+.70)
      for(let j=y0;j<=ye;j++)for(let i=x0;i<=xe;i++){
        let B=((i-p[0])*y2-(j-p[1])*x2)/det,Q=((j-p[1])*x1-(i-p[0])*y1)/det,A=1-B-Q
        if(A<-.000001||B<-.000001||Q<-.000001)continue
        let z=p[2]*A+q[2]*B+r[2]*Q,o=j*w+i
        if(z<=zbuf[o])continue
        zbuf[o]=z;pick[o]=face.id
        let pixel=color
        if(mode==='depth'){
          pixel=palette[Math.min(1024,Math.max(0,Math.round((zz[a]*A+zz[b]*B+zz[c]*Q)*1024)))]
        }else if(tex&&mode==='color'){
          let aa=p[2]*A/z,bb=q[2]*B/z,cc=1-aa-bb
          let u=tex[a][0]*aa+tex[b][0]*bb+tex[c][0]*cc,v=tex[a][1]*aa+tex[b][1]*bb+tex[c][1]*cc
          let x=u|0,y=v|0,k=(x+y*1000)*4,dx=u-x,dy=v-y;
          let ch=t=>Math.min(255,bright*((1-dy)*((1-dx)*texels[k+t]+dx*texels[k+t+4])+dy*((1-dx)*texels[k+t+4000]+dx*texels[k+t+4004])))|0
          pixel=rgb(ch(0),ch(1),ch(2))
        }
        if(mode==='color'){
          let X=face.p[a][0]*A+face.p[b][0]*B+face.p[c][0]*Q
          let Y=face.p[a][1]*A+face.p[b][1]*B+face.p[c][1]*Q
          let Z=zz[a]*A+zz[b]*B+zz[c]*Q-.70
          let light=1
          if(face.id){
            if(!pull)light*=Math.min(1,.78+Y*3,.81+(.72-Y)*1.12,.68+(.99-Math.abs(X))*2.8)
            if(!tex)light*=Math.max(.35,.94+Z*(pull?.18:.7))
          }else if(Y>=-.0001&&Y<.725){
            light=Math.max(.41,.975+.66*Z)
            if(Y<.0001){
              light*=Math.min(1,.56+Math.abs(Z+.23)*2.45,.66+(.996-Math.abs(X))*4.5)
              for(let [x,z,u,v,r] of [[.108,-.086,.151,.071,.455],[.704,-.104,.156,.053,.364]]){
               let xx=(X-x)*Math.cos(r)+(Z-z)*Math.sin(r),zz=-(X-x)*Math.sin(r)+(Z-z)*Math.cos(r)
               let d=Math.hypot(Math.max(0,Math.abs(xx)-u+.01),Math.max(0,Math.abs(zz)-v+.01))
               light*=Math.min(1,.16+14*d)
              }
            }
            if(Math.abs(X)>.96&&Z<.005)light*=Math.min(1,.63+(.725-Y)*1.8,.72+Y*3)
          }
          pixel=rgb(((pixel&255)*light)|0,(((pixel>>8)&255)*light)|0,(((pixel>>16)&255)*light)|0)
        }
        buf[o]=pixel
      }
    }
    const texels=tex
    for(let face of faces){
      if(pull>.01 && !face.id)continue
      let a=face.p.map(v=>project(...v,face.id))
      tri(face,a[0],a[1],a[2],0,1,2);tri(face,a[0],a[2],a[3],0,2,3)
    }
  }
  return {rgba:new Uint8ClampedArray(buf.buffer),pick}
 }
 return render
}
if(typeof module!=='undefined')module.exports=viewer;

function exportMesh(faces,png){
 const g={asset:{version:"2.0",generator:"Book bay / calibrated three-view study"},extensionsUsed:['KHR_materials_unlit'],scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],buffers:[],bufferViews:[],accessors:[],materials:[0,1].map(i=>({pbrMetallicRoughness:i?{baseColorTexture:{index:0}}:{},doubleSided:true,extensions:{KHR_materials_unlit:{}}})),textures:[{source:0}],images:[]}
 const parts=[]
 let total=0
 function add(a){
  const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
  g.bufferViews.push({buffer:0,byteOffset:total,byteLength:bytes.length})
  parts.push(bytes);total+=bytes.length
  if(total%4){let pad=4-total%4;parts.push(new Uint8Array(pad));total+=pad}
  return g.bufferViews.length-1
 }
 function acc(values){
  let n=values[0].length
  g.accessors.push({bufferView:add(new Float32Array(values.flat())),componentType:5126,type:'VEC'+n,count:values.length,min:values[0].map((_,i)=>Math.fround(Math.min(...values.map(v=>v[i])))),max:values[0].map((_,i)=>Math.fround(Math.max(...values.map(v=>v[i]))))})
  return g.accessors.length-1
 }
 for(let i=0;i<26;i++){
   let name=i?'Spine '+String(i).padStart(2,'0'):'Casework'
   g.scenes[0].nodes.push(i);g.nodes.push({name,mesh:i})
   let prim=[]
   for(let m=0;m<2;m++){
     let xyz=[],uv=[],colors=[]
     for(let f of faces){
       if(f.id!==i||Number(!!f.t)!==m)continue
       for(let j of [0,2,1,0,3,2]){
         xyz.push(f.p[j])
         if(m)uv.push([f.t[j][0]/1000,f.t[j][1]/750])
         colors.push(f.c.map(v=>Math.pow(v/255,2.2)))
       }
     }
     if(!xyz.length)continue
     let attributes={POSITION:acc(xyz),COLOR_0:acc(colors)}
     if(m)attributes.TEXCOORD_0=acc(uv)
     prim.push({attributes,material:m})
   }
   g.meshes.push({name,primitives:prim})
 }
 g.images.push({bufferView:add(png),mimeType:'image/png'});g.buffers.push({byteLength:total})
 let j=new TextEncoder().encode(JSON.stringify(g)),n=(j.length+3)&~3
 let out=new Uint8Array(28+n+total)
 out.set(new Uint8Array(new Uint32Array([0x46546c67,2,out.length,n,0x4e4f534a]).buffer))
 out.fill(32,20,20+n);out.set(j,20)
 out.set(new Uint8Array(new Uint32Array([total,0x004e4942]).buffer),20+n)
 let a=28+n;for(let p of parts){out.set(p,a);a+=p.length}
 return out
}
if(typeof module!=='undefined')module.exports=exportMesh;


const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s),cv=$('#wrap canvas'),ctx=cv.getContext('2d'),img=new Image
let draw,pick,mesh,mode='color',a=-.32,b=.185,z=.98,pull=0,book=0,dx=0,dy=0,down,raf
function paint(moving=false){
 if(!draw||mode==='photos'||!cv.clientWidth||!cv.clientHeight)return
 let scale=Math.min(moving?.85:2.25,(moving?840:2300)/cv.clientWidth)
 let w=cv.width=Math.round(cv.clientWidth*scale),h=cv.height=Math.round(cv.clientHeight*scale)
 let frame=draw(w,h,a,b,z,mode,pull,book,dx,dy);pick=frame.pick
 ctx.putImageData(new ImageData(frame.rgba,w,h),0,0)
 $('#still').hidden=true
}
function queue(fast=false){cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>paint(fast))}
function limits(){b=Math.min(1.48,Math.max(-1.4,b));z=Math.min(3.9,Math.max(.5,z))}
function text(){if(book){selection=book;inspect()}
 $('#which').innerHTML=book?('Book '+book+' sits '+(-data.books[book-1].z).toFixed(3)+' camera baselines behind the front edge. <a href="#inspect">Check its outline ↓</a>'):''
 $('#pull').value=Math.round(pull*100)
}
function toggle(next){
 mode=next;all('[data-mode]').forEach(q=>q.setAttribute('aria-pressed',q.dataset.mode===next))
 $('#src').style.display=mode==='photos'?'block':'none';$('#wrap').hidden=mode==='photos'
 if(mode==='points'||mode==='photos'){pull=0;book=0}
 $('#controls').hidden=mode==='photos'
 $('#spread').hidden=['photos','points'].includes(mode)
 $('#guide').textContent=({
    support:'Dark blue marks books visible across the wide baseline. The last three use only the closer view.',
    depth:'Darker blue is closer to the front of the shelf. The colors show the original depths when you move the books.',
    color:'Drag to rotate. Select a book to pull it forward. Shift and drag to pan.',
    points:'These are the stereo matches in this shelf. The gaps show where the two images gave too little evidence.',
    photos:'I used the first photograph for the book covers and the other two to check their positions.'
 })[mode]
 text();queue()
}
function select(k){if(['photos','points'].includes(mode))toggle('color');book=k===book?0:k;text();queue()}
function source(k){$('#photo').src='vision/bay-preview-'+k+'.webp';all('[data-photo]').forEach(el=>el.setAttribute('aria-pressed',Number(el.dataset.photo)===k))}
img.onload=()=>{
 let c=document.createElement('canvas');c.width=1000;c.height=750;let cc=c.getContext('2d');cc.drawImage(img,0,0)
 let tex=cc.getImageData(0,0,1000,750).data;mesh=makeModel(data,tex);draw=viewer(mesh,tex,points);$('#save').disabled=false;paint()
}
img.src=photos[0];source(1)
$('#num').textContent=data.count.toLocaleString('en-US');$('#error').textContent=data.fit.toFixed(1)
all('[data-mode]').forEach(btn=>btn.onclick=()=>toggle(btn.dataset.mode))
all('[data-photo]').forEach(btn=>btn.onclick=()=>source(+btn.dataset.photo))
$('#home').onclick=()=>{a=-.32;b=.185;z=.98;book=pull=dx=dy=0;toggle('color')}
$('#face').onclick=()=>{a=b=dx=dy=0;z=1;text();queue()}
$('#topview').onclick=()=>{a=-.14;b=1.05;dx=dy=0;z=.95;text();queue()}
$('#plus').onclick=()=>{z*=1.22;limits();queue()};$('#minus').onclick=()=>{z/=1.22;limits();queue()}
$('#pull').oninput=e=>{let val=e.target.value/100;if(['photos','points'].includes(mode))toggle('color');pull=val;z=.95-.20*val;text();queue(true)}
$('#pull').onchange=()=>queue()
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY,a,b,dx,dy,e.shiftKey]}
cv.onpointermove=e=>{if(!down)return;let u=e.clientX-down[0],v=e.clientY-down[1];if(down[6]){dx=down[4]+u/cv.clientWidth;dy=down[5]+v/cv.clientHeight}else{a=down[2]-.006*u;b=down[3]+v*.006}limits();queue(true)}
cv.onpointerup=e=>{if(down&&pick&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5&&mode!=='points'){
 let box=cv.getBoundingClientRect(),j=Math.floor((e.clientY-box.top)*cv.height/box.height)*cv.width+Math.floor((e.clientX-box.left)*cv.width/box.width);select(pick[j]||0)}
 down=null;queue()}
cv.onpointercancel=()=>{down=null;queue()}
cv.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();z*=Math.exp(-e.deltaY*.001);limits();queue(true);clearTimeout(cv.end);cv.end=setTimeout(()=>queue(),130)},{passive:false})
cv.onkeydown=e=>{if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','-','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape')return $('#home').click();a+=e.key==='ArrowLeft'?.1:e.key==='ArrowRight'?-.1:0;b+=e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0;z*=e.key==='+'?1.2:e.key==='-'?.83:1;limits();queue()}
function download(name,raw){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([raw]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
$('#save').disabled=true
$('#save').onclick=async()=>download('Shelf-Fit.glb',exportMesh(mesh,new Uint8Array(await (await fetch(photos[0])).arrayBuffer())))
$('#ply').onclick=async()=>{let pts=new Uint8Array(await (await fetch('vision/shelf-cloud.bin')).arrayBuffer()),n=pts.length/9,h=new TextEncoder().encode('ply\nformat binary_little_endian 1.0\ncomment Camera 2 frame. Units in camera baselines\nelement vertex '+n+'\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n'),u=new Uint8Array(h.length+n*15);u.set(h);let d=new DataView(pts.buffer),v=new DataView(u.buffer);for(let i=0;i<n;i++){for(let j=0;j<3;j++)v.setFloat32(h.length+15*i+4*j,d.getInt16(9*i+2*j,true)*.0001,true);u.set(pts.subarray(i*9+6,i*9+9),h.length+i*15+12)}download('Shelf.ply',u)}
window.addEventListener('resize',()=>queue())
if(window.ResizeObserver)new ResizeObserver(()=>queue()).observe($('#wrap'))
/* Calibrated camera overlays and 12-band diagnostic. No requests outside this file. */
let selection=5,images=[],crop=[[38,191,818,314],[1,242,720,278],[385,220,610,304]];
const outline=(v,i,early=false)=>v===1?data.books[i].uv:data.books[i].transfers[v][early?0:1];
const num=i=>String(i).padStart(2,'0')
function path2(q){
 let p=new Path2D;q.forEach(([u,v],j)=>j?p.lineTo(u,v):p.moveTo(u,v));p.closePath();return p
}
function showPhoto(k){
 let view=$('#im'+k),source=images[k]
 let [x,y,w,h]=crop[k-1];view.width=1200;view.height=526;let c=view.getContext('2d')
 let g=Math.min(view.width/w,view.height/h),X=(view.width-w*g)/2,Y=(view.height-h*g)/2
 c.fillStyle='#f5f7f9';c.fillRect(0,0,view.width,view.height)
 c.setTransform(g,0,0,g,X-g*x,Y-g*y);c.drawImage(source,0,0)
 let line=(q,stroke,fill,width)=>{let p=path2(q);c.strokeStyle=stroke;c.lineWidth=width/g;c.fillStyle=fill;c.fill(p);c.stroke(p)}
 if($('#allbooks').checked)for(let j=0;j<25;j++)line(outline(k,j),'#eafafaaf','#00000017',2)
 if($('#showkp').checked&&k<=2){
  for(let r of data.corr){let x=r[k*2-1],y=r[k*2];c.beginPath();c.arc(x,y,4/g,0,Math.PI*2);c.fillStyle='#fff497';c.strokeStyle='#233344';c.lineWidth=.85;c.fill();c.stroke()}
 }
 let box=outline(k,selection-1)
 line(box,'#132d3a','#1437791c',11)
 line(box,k===1?'#a3d9ff':'#a3d9ff','#245bb122',6)
 if(k!==1&&$('#earlier').checked){c.setLineDash([7/g,6/g]);line(outline(k,selection-1,true),'#ffdb88','transparent',5);c.setLineDash([])}
 if(!box.some(v=>v[0]<1000&&v[0]>=0)){
   c.resetTransform();c.fillStyle='#102031d0';c.fillRect(0,0,view.width,view.height);c.fillStyle='#fff';c.textAlign='center';c.font='40px "IBM Plex Sans", sans-serif';c.fillText('Outside view '+num(k),600,273)
 }
 view.onclick=e=>{
   let b=view.getBoundingClientRect(),u=((e.clientX-b.left)*view.width/b.width-X)/g+x,v=((e.clientY-b.top)*view.height/b.height-Y)/g+y
   let best=Infinity,id=0
   for(let i=0;i<25;i++){let a=outline(k,i);let d=Math.abs(a.reduce((acc,p)=>acc+p[0]/4,0)-u)
     if(a[0][0]<1000&&d<best){id=i;best=d}
   }
   if(best<65)choose(id+1)
 }
}
function detail(){
 const canvas=$('#detail'),c=canvas.getContext('2d');canvas.width=900;canvas.height=680
 let b=data.books[selection-1],cam=b.fitcam,mark=outline(cam,selection-1),early=outline(cam,selection-1,true)
 let src=outline(1,selection-1),alt=['Reference','First estimate','Slanted fit']
 c.fillStyle='#f5f7f9';c.fillRect(0,0,900,680)
 for(let i=0;i<3;i++){
   let pix=i?images[cam]:images[1],box=i?mark:src,shape=i===1?early:box
   let u=box.reduce((s,a)=>s+a[0]/4,0),v=box.reduce((s,a)=>s+a[1]/4,0)
   let factor=Math.min(570/(Math.max(...box.map(a=>a[1]))-Math.min(...box.map(a=>a[1]))),264/(Math.max(...box.map(a=>a[0]))-Math.min(...box.map(a=>a[0]))+8))
   c.fillStyle='#162a41';c.font='500 27px "IBM Plex Sans", sans-serif';c.textAlign='center';c.fillText(alt[i],150+i*300,42)
   c.save();c.beginPath();c.rect(i*300+8,62,284,605);c.clip()
   c.translate(i*300+150,365);c.scale(factor,factor);c.translate(-u,-v)
   c.drawImage(pix,0,0);let path=path2(shape)
   c.strokeStyle='#0009';c.lineWidth=6/factor;c.stroke(path)
   c.strokeStyle=['#a3d9ff','#ffdb88','#a3d9ff'][i];c.lineWidth=3.5/factor;c.stroke(path);c.restore()
 }
 $('#titlecard').textContent='Book '+selection+' · '+b.name
 $('#detailhead').textContent='View 1 and two projections into view '+cam+'. The outlines use the complete fit. The scores use strips held out in turn.'
 $('#desc').textContent='The center sits '+(-b.z).toFixed(3)+' camera baselines behind the shelf edge. '+(cam===2?'The wide view misses this spine. The first estimate borrowed the depth of book 22.':'I used the wide camera pair for this comparison.')
 const digits=Math.abs(b.hold[0]-b.hold[1])<.001?4:3
 $('#delta').textContent='Mean agreement rose from '+b.hold[0].toFixed(digits)+' to '+b.hold[1].toFixed(digits)+'.'
 if(b.hold[1]<b.hold[0])$('#delta').textContent=$('#delta').textContent.replace('rose','fell')
 $('#slabs').innerHTML='<div class="band ticks"><span>Strip</span><div><span>0</span><span>0.5</span><span>1</span></div><span>First</span><span>Tilted</span></div>'+
 heldBands[selection-1].map(([a,b],i)=>{
   const css='--a:'+100*a+'%;--b:'+100*b+'%;--left:'+100*Math.min(a,b)+'%;--len:'+100*Math.abs(b-a)+'%'
   return '<div class="band"><span>'+(i+1)+'</span><div class="line" aria-hidden="true" style="'+css+'"><b></b></div><span>'+a.toFixed(3)+'</span><span>'+b.toFixed(3)+'</span></div>'
 }).join('')
}
const graph=$('#compareplot')
const signed=n=>(n>0?'+':n<0?'−':'')+Math.abs(n).toFixed(Math.abs(n)<.001?4:3)
const position=n=>100*(.23-n)/.29
for(const n of [.20,.15,.10,.05,0,-.05]){
 const div=document.createElement('div')
 div.className=n?'rule':'rule zero'
 div.style.top=position(n)+'%';div.setAttribute('aria-hidden','true')
 div.innerHTML='<span>'+(n>0?'+':'')+(n===0?'0':n.toFixed(2).replace('-','−'))+'</span>'
 graph.append(div)
}
data.books.forEach(({hold,name},i)=>{
 const change=hold[1]-hold[0]
 const btn=document.createElement('button')
 btn.className=change>=0?'bar':'bar loss'
 const label='Book '+(i+1)+', '+name+', '+signed(change)
 btn.title=label;btn.setAttribute('aria-label',label)
 btn.innerHTML='<i style="top:'+position(Math.max(change,0))+'%;height:'+Math.abs(change)*100/.29+'%"></i><span>'+(i+1)+'</span>'
 btn.onclick=()=>choose(i+1)
 graph.append(btn)
})
all('[data-jump]').forEach(link=>link.addEventListener('click',()=>choose(+link.dataset.jump)))
function updateGraph(){
 const b=data.books[selection-1]
 const [a,c]=b.hold
 const precision=Math.abs(c-a)<.001?4:3
 $('#reading').textContent='Book '+selection+' · '+b.name+'  ·  '+a.toFixed(precision)+' → '+c.toFixed(precision)+'  ('+signed(c-a)+')'
 all('.bar').forEach((el,i)=>el.setAttribute('aria-pressed',i+1===selection))
}
updateGraph()
function inspect(){
 if(!images[3]||![1,2,3].every(i=>images[i].naturalWidth))return
 $('#pickspine').value=selection;for(let k=1;k<=3;k++)showPhoto(k)
 detail();updateGraph()
}
function choose(k){
 selection=k;book=k;if(mode==='points'||mode==='photos')toggle('color')
 text();queue()
}
for(let i=1;i<=25;i++)$('#pickspine').add(new Option('Book '+i,i))
$('#pickspine').onchange=e=>choose(+e.target.value)
$('#previous').onclick=()=>choose((selection+23)%25+1)
$('#next').onclick=()=>choose(selection%25+1)
for(let s of ['#earlier','#showkp','#allbooks'])$(s).onchange=inspect
for(let k=1;k<=3;k++){let image=images[k]=new Image;image.onload=inspect;image.src=photos[k-1]}


if(document.fonts)document.fonts.ready.then(inspect)
})();
