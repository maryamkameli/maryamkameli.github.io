// A deliberately narrow GLB reader for the two bundled, indexed glTF 2.0 models.
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coords;
uniform vec2 orbit;
uniform float size, aspect, zoom;
out vec3 N, P;
out vec2 uv;
void main(){
  float a=orbit.x, b=orbit.y;
  mat3 yaw=mat3(cos(a),0,sin(a), 0,1,0, -sin(a),0,cos(a));
  mat3 pitch=mat3(1,0,0, 0,cos(b),sin(b), 0,-sin(b),cos(b));
  N=pitch*yaw*normal;
  P=pitch*yaw*position/size;
  uv=coords;
  float w=4.7-P.z;
  gl_Position=vec4(P.xy*vec2(1./aspect,1.)*zoom*3.8,w*1.2-5.4,w);
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 N,P;
in vec2 uv;
uniform sampler2D baseMap,ormMap,normalMap;
uniform float coat, alpha;
uniform int mode, finish;
uniform float lightAngle;
out vec4 color;
float card(vec3 r,vec3 c,vec2 extent,float rough) {
  c=normalize(c);
  vec3 x=normalize(cross(vec3(0,1,0),c)), y=cross(c,x);
  float z=dot(r,c);
  if(z<.01)return 0.;
  vec2 d=abs(vec2(dot(x,r),dot(y,r))/z);
  vec2 f=1.-smoothstep(extent-.02,extent+.01+rough*rough,d);
  return f.x*f.y*(1.-.48*min(1.,d.y/extent.y));
}
vec3 env(vec3 r,float rough) {
  if(mode==3) {
    return vec3(.008+.057*max(r.y,0.))+
        vec3(1.,.92,.8)*7.4*card(r,vec3(-.49,.83,.37),vec2(1.5,.14),rough)
        +vec3(.76,.88,1.)*10.*card(r,vec3(.77,.34,-.55),vec2(.12,1.42),rough)
        +vec3(1.,.8,.59)*4.5*card(r,vec3(-.72,.025,-.85),vec2(.075,1.8),rough)
        +vec3(.55,.76,1.)*2.35*card(r,vec3(-.94,.1,.66),vec2(.13,1.4),rough)
        +vec3(1.,.89,.76)*.99*card(r,vec3(-.1,-.44,.94),vec2(1.55,.044),rough)
        +vec3(2.2)*card(r,vec3(.35,.65,.83),vec2(.055,1.2),rough);
  }
  vec3 key=mode==1?vec3(1.,.51,.22):vec3(1.,.95,.87);
  vec3 fill=mode==1?vec3(.25,.48,1.):vec3(.68,.82,1.);
  return vec3(.045+.19*max(0.,r.y)+.18*exp(-45.*(r.y+.47)*(r.y+.47)))
    +key*4.*card(r,vec3(-.64,.8,.65),vec2(1.25,.32),rough)
    +fill*6.*card(r,vec3(.9,.28,-.62),vec2(.16,1.7),rough)
    +key*2.8*card(r,vec3(-.9,.14,-.7),vec2(.13,1.55),rough)
    +fill*1.35*card(r,vec3(.3,.5,1.),vec2(.16,1.35),rough)
    +key*1.65*card(r,vec3(-.92,.025,.55),vec2(.25,1.4),rough)
    +fill*2.*card(r,vec3(0.,1.,-.16),vec2(1.5,.6),rough);
}
void main(){
  if(mode==2 && alpha<1.)discard;
  vec3 n=normalize(N), v=normalize(vec3(0,0,4.7)-P);
  if(dot(n,v)<0.)n=-n;
  vec3 dp1=dFdx(P),dp2=dFdy(P);
  vec2 du=dFdx(uv),dv=dFdy(uv);
  vec3 x=cross(dp2,n),y=cross(n,dp1);
  vec3 t=x*du.x+y*dv.x,b=x*du.y+y*dv.y;
  vec3 detail=texture(normalMap,uv).rgb*2.-1.;
  float factor=inversesqrt(max(1e-12,max(dot(t,t),dot(b,b))));
  if(mode!=2)n=normalize(n*detail.z+(t*detail.x+b*detail.y)*factor);
  vec3 base=pow(texture(baseMap,uv).rgb,vec3(2.2));
  vec2 rm=texture(ormMap,uv).gb;
  if(mode==2){base=vec3(.36);rm=vec2(.78,0);}
  if(mode==3){
    if(finish==1){base=vec3(.052,.026,.014);rm.x=.29;}
    if(finish==2){base=vec3(.59,.38,.22);rm.x=.25;}
    if(finish==3){base=vec3(.44,.018,.009);rm.x=.19;}
    if(finish==4)base*=.49;
  }
  float cs=cos(lightAngle),sn=sin(lightAngle);
  mat3 spin=mat3(cs,0,sn,0,1,0,-sn,0,cs);
  n=spin*n;
  v=spin*v;
  vec3 key=mode==1?vec3(1.,.55,.28):vec3(1.,.95,.9);
  vec3 irr=vec3(.13+.085*n.y)+key*max(0.,dot(n,normalize(vec3(-.66,.72,.62))))
    +vec3(.42,.56,.78)*max(0.,dot(n,normalize(vec3(.8,.36,-.6))));
  if(mode==3)irr=vec3(.059+.045*n.y)+vec3(1.,.94,.82)*(.8*max(0.,dot(n,vec3(-.49,.83,.37))))
    +vec3(.56,.73,1.)*(1.2*max(0.,dot(n,vec3(.78,.33,-.53))));
  vec3 r=reflect(-v,n);
  float edge=pow(1.-clamp(dot(n,v),0.,1.),5.);
  vec3 F=mix(mix(vec3(.04),base,rm.y),vec3(1.),edge*(1.-rm.x));
  vec3 c=base*irr*(1.-.84*rm.y)+F*mix(env(r,rm.x),irr,rm.x*rm.x);
  if(mode!=2)c+=coat*(.045+.46*edge)*env(r,.095);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  color=vec4(pow(clamp(c,0.,1.),vec3(.4545)),mode==2?1.:alpha);
}`;

async function openModel(canvas,name){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!gl)throw Error('WebGL 2 is unavailable.');
  const response=window.localStudy?.[name]
    ? new Response(Uint8Array.from(atob(window.localStudy[name]),c=>c.charCodeAt(0)))
    : await fetch(name+'.glb');
  if(!response.ok)throw Error('Could not load model');
  const bytes=await response.arrayBuffer(), head=new DataView(bytes);
  const length=head.getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)));
  function section(i){
    const v=doc.bufferViews[i];
    return new Uint8Array(bytes,28+length+v.byteOffset,v.byteLength);
  }
  const program=gl.createProgram();
  for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc=k=>gl.getUniformLocation(program,k);
  const textures=await Promise.all(doc.images.map(async img=>{
    const bitmap=await createImageBitmap(new Blob([section(img.bufferView)],{type:img.mimeType}),
      {colorSpaceConversion:'none'});
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);bitmap.close();
    return tex;
  }));
  const groups=doc.meshes[0].primitives.map(prim=>{
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    function upload(accessor,target){
      const a=doc.accessors[accessor];
      gl.bindBuffer(target,gl.createBuffer());
      gl.bufferData(target,section(a.bufferView),gl.STATIC_DRAW);
      return a.count;
    }
    ['POSITION','NORMAL','TEXCOORD_0'].forEach((key,i)=>{
      upload(prim.attributes[key],gl.ARRAY_BUFFER);
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,0,0);
    });
    const count=upload(prim.indices,gl.ELEMENT_ARRAY_BUFFER);
    const m=doc.materials[prim.material],p=m.pbrMetallicRoughness;
    const finish=name==='wheel'?['','Graphite','Diamond cut','Oxide red','Rotor'].indexOf(m.name):0;
    return {vao,count,finish:Math.max(0,finish),coat:m.extensions?1:0,alpha:p.baseColorFactor?.[3]??1,
      maps:[p.baseColorTexture,p.metallicRoughnessTexture,m.normalTexture].map(t=>textures[doc.textures[t.index].source])};
  }).sort((a,b)=>b.alpha-a.alpha);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  ['baseMap','ormMap','normalMap'].forEach((k,i)=>gl.uniform1i(loc(k),i));
  gl.uniform1f(loc('size'),name==='timer'?.036:.326);
  return (a,b,zoom,mode,angle=0)=>{
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
    if(!w||!h)return;
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(loc('lightAngle'),angle);gl.uniform2f(loc('orbit'),a,b);gl.uniform1f(loc('aspect'),w/h);
    gl.uniform1f(loc('zoom'),zoom*Math.min(1,w/h));gl.uniform1i(loc('mode'),mode);
    for(const g of groups){
      gl.uniform1i(loc('finish'),g.finish);gl.uniform1f(loc('coat'),g.coat);gl.uniform1f(loc('alpha'),g.alpha);
      g.maps.forEach((tex,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);});
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_INT,0);
    }
  };
}

for(const panel of document.querySelectorAll('[data-model]')){
  const canvas=panel.querySelector('canvas'),start=panel.querySelector('.load'),tools=panel.querySelector('.tools');
  const angle=panel.querySelector('.angle');
  const zoom=panel.querySelector('.zoom'),light=panel.querySelector('select'),spin=panel.querySelector('.spin');
  start.onclick=async()=>{
    start.textContent='Loading model…';start.disabled=true;
    let draw;
    try{draw=await openModel(canvas,panel.dataset.model);}
    catch(error){
      console.error(error);
      start.textContent='3D unavailable · Retry';
      start.disabled=false;
      panel.querySelector('.fallback').hidden=false;return;
    }
    panel.classList.add('ready');tools.hidden=false;start.hidden=true;canvas.hidden=false;
    panel.querySelector('.fallback').hidden=true;
    let a,b,last,playing=false,pointer,frame;
    const refresh=()=>{
      panel.dataset.mode=light.value;
      draw(a,b,+zoom.value,+light.value,+angle.value*Math.PI/180);
    };
    function stop(){cancelAnimationFrame(frame);playing=false;spin.textContent='Orbit';}
    function home(){stop();a=panel.dataset.model==='timer'?-.46:.61;b=.2;zoom.value=1;angle.value=0;light.value='0';refresh();}
    function tick(now){
      if(!playing)return;
      a+=Math.min(80,now-last)*Math.PI/6000;last=now;refresh();frame=requestAnimationFrame(tick);
    }
    spin.onclick=()=>{
      if(playing)return stop();
      playing=true;last=performance.now();spin.textContent='Pause';frame=requestAnimationFrame(tick);
    };
    canvas.onpointerdown=e=>{stop();pointer=e;canvas.setPointerCapture(e.pointerId);};
    canvas.onpointermove=e=>{
      if(!pointer||e.pointerId!==pointer.pointerId)return;
      a-=(e.clientX-pointer.clientX)*.012;
      b=Math.max(-1.5,Math.min(1.5,b+(e.clientY-pointer.clientY)*.012));pointer=e;refresh();
    };
    canvas.onlostpointercapture=()=>{pointer=null;};
    canvas.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();stop();
      a+=(e.key==='ArrowLeft'?1:e.key==='ArrowRight'?-1:0)*.13;
      b=Math.max(-1.5,Math.min(1.5,b+(e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0)));refresh();
    };
    panel.querySelector('.reset').onclick=home;zoom.oninput=refresh;angle.oninput=refresh;light.onchange=refresh;
    new ResizeObserver(refresh).observe(canvas);
    new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stop();}).observe(canvas);
    home();canvas.focus({preventScroll:true});
  };
}

for(const compare of document.querySelectorAll('.compare')){
  const slider=compare.querySelector('input');
  slider.oninput=()=>compare.style.setProperty('--split',slider.value+'%');
}
