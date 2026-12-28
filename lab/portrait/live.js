// Display a single calibrated pose. The viewer and the 25-camera fit use
// the same perspective projection, opacity convention and directional RGB.
(() => {
  'use strict';
  const root = document.querySelector('.mk-viewer');
  if (!root) return;
  const file = new URL('portrait.bin?v=2', document.currentScript.src);
  const stage = root.querySelector('.mk-stage');
  let canvas = stage.querySelector('canvas');
  const status = root.querySelector('[role=status]');
  const controls = root.querySelectorAll('button');
  const presets = {
    body: [[54,-36,116], -30, 3, 266],
    head: [[50,52,114], -31, -3, 72],
    hair: [[53,57,116], 150, -3, 59],
    left: [[33,-45,91], -60, -3, 37],
    right: [[94,-44,120], 68, -3, 37]
  };
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const rad = Math.PI/180;
  let focus, yaw, pitch, span, view, draw, raf, sorted = false;
  let xx,yy,zz,order,depth,histogram,points,n;
  // One local scale preserves the thin axes of small facial splats.
  // Compute the six independent entries of LL' once, on load.
  function unpack(buffer) {
    const d = new DataView(buffer), u = new Uint8Array(buffer), s = new Int8Array(buffer);
    n = d.getUint32(4,true);
    if (d.getUint32(0)!==0x4d4b4731 || !n || n>500000 || 8+n*32!==buffer.byteLength) throw Error('Incomplete model');
    points = new Float32Array(Math.ceil(n/256)*256*24);
    xx=new Float32Array(n); yy=new Float32Array(n); zz=new Float32Array(n);
    order=new Uint32Array(n); depth=new Uint16Array(n); histogram=new Uint32Array(65536);
    const v=new Float64Array(9);
    for (let i=0, k=8, p=0; i<n; i++,k+=32,p+=24) {
      points[p]=xx[i]=d.getInt16(k,true)/180;
      points[p+1]=yy[i]=d.getInt16(k+2,true)/180;
      points[p+2]=zz[i]=d.getInt16(k+4,true)/180;
      points[p+3]=u[k+20]/255;
      const scale=d.getUint16(k+6,true)/(30000*127);
      for(let j=0;j<9;j++) v[j]=s[k+8+j]*scale;
      let l=p+4;
      for(let a=0;a<3;a++) for(let b=a;b<3;b++)
        points[l++]=v[a]*v[b]+v[a+3]*v[b+3]+v[a+6]*v[b+6];
      for(let j=0;j<3;j++) {
        points[p+10+j]=u[k+17+j]/255;
        points[p+13+j]=s[k+21+j]/500;
        points[p+16+j]=s[k+24+j]/500;
        points[p+20+j]=s[k+27+j]/500;
      }
    }
  }
  // Stable counting sort along the optical axis. Panning and changing
  // the focal length leave the ordering intact.
  function sort(forward) {
    const [a,b,c]=forward;
    histogram.fill(0);
    for(let i=0;i<n;i++) {
      const k=(32768+145*(a*xx[i]+b*yy[i]+c*zz[i]))|0;
      histogram[k]++; depth[i]=k;
    }
    let j=0;
    for(let k=65535;k>=0;k--) {const len=histogram[k];histogram[k]=j;j+=len;}
    for(let i=0;i<n;i++) order[histogram[depth[i]]++]=i;
  }
  function gpu(gl) {
    const program=gl.createProgram();
    function add(type,src) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+src);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    add(gl.VERTEX_SHADER,`
      layout(location=0) in uint id;
      uniform highp sampler2D model;
      uniform vec3 camera, rightAxis, upAxis, forward;
      uniform vec2 viewport;
      uniform float focal;
      out vec2 uv;
      flat out vec4 color;
      vec4 readPoint(int j) {
        return texelFetch(model,ivec2(6*int(id&255u)+j,int(id>>8u)),0);
      }
      void main() {
        vec4 center=readPoint(0);
        vec3 v=center.xyz-camera;
        float z=dot(v,forward);
        vec2 q=vec2(dot(v,rightAxis),dot(v,upAxis))/z;
        vec2 xy=focal*q;
        float scale=focal/z;
        if(z<1.0 || any(greaterThan(abs(xy),viewport*.5+18.*scale+3.))) {
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec4 a=readPoint(1), b=readPoint(2);
        mat3 cov=mat3(a.xyz,vec3(a.y,a.w,b.x),vec3(a.z,b.x,b.y));
        vec3 dx=(rightAxis-q.x*forward)*scale;
        vec3 dy=(upAxis-q.y*forward)*scale;
        float A=dot(dx,cov*dx)+.16;
        float B=dot(dx,cov*dy);
        float D=dot(dy,cov*dy)+.16;
        // Cholesky factor of the projected elliptical footprint.
        float m=sqrt(A), l=B/m;
        uv=vec2((gl_VertexID&1)==0?-3.:3.,gl_VertexID<2?-3.:3.);
        vec2 offset=vec2(m,l)*uv.x+vec2(0.,sqrt(max(.0001,D-l*l)))*uv.y;
        gl_Position=vec4((xy+offset)*2./viewport,0.,1.);
        vec4 c=readPoint(3);
        vec3 dir=normalize(-v);
        vec3 rgb=vec3(b.zw,c.x)+dir.x*c.yzw+dir.y*readPoint(4).xyz+dir.z*readPoint(5).xyz;
        color=vec4(clamp(rgb,0.,1.),center.w);
      }`);
    add(gl.FRAGMENT_SHADER,`
      in vec2 uv;
      flat in vec4 color;
      out vec4 pixel;
      void main() {
        float d=dot(uv,uv);
        if(d>9.) discard;
        float a=color.w*exp(-.5*d);
        pixel=vec4(color.rgb*a,a);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,param,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1536,points.length/(1536*4),0,gl.RGBA,gl.FLOAT,points);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,4*n,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0,1,gl.UNSIGNED_INT,0,0);
    gl.vertexAttribDivisor(0,1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(245/255,247/255,249/255,1);
    const uniforms={};
    for(const key of ['camera','forward','upAxis','rightAxis','focal','viewport'])
      uniforms[key]=gl.getUniformLocation(program,key);
    if (gl.getError()!==gl.NO_ERROR) throw Error('WebGL setup failed');
    return (cam,f,r,u,w,h,resort) => {
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3fv(uniforms.camera,cam); gl.uniform3fv(uniforms.forward,f);
      gl.uniform3fv(uniforms.rightAxis,r); gl.uniform3fv(uniforms.upAxis,u);
      gl.uniform2f(uniforms.viewport,w,h); gl.uniform1f(uniforms.focal,h*650/field());
      if(resort) gl.bufferSubData(gl.ARRAY_BUFFER,0,order);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
    };
  }
  // Keep the same orbit and the same model on devices without WebGL 2.
  function software(ctx) {
    const lut=Float32Array.from({length:2305},(_,i)=>Math.exp(-i/512));
    return (cam,f,r,u,w,h) => {
      const im=ctx.createImageData(w,h), dst=im.data;
      for(let j=0;j<dst.length;j+=4) {dst[j]=245;dst[j+1]=247;dst[j+2]=249;dst[j+3]=255;}
      const a=points, focal=h*650/field();
      for(let t=0;t<n;t++) {
        const p=order[t]*24;
        const x=a[p]-cam[0],y=a[p+1]-cam[1],z=a[p+2]-cam[2];
        const depth=x*f[0]+y*f[1]+z*f[2], k=focal/depth;
        const q=(x*r[0]+y*r[1]+z*r[2])/depth, v=(x*u[0]+y*u[1]+z*u[2])/depth;
        const cx=w/2+focal*q-.5, cy=h/2-focal*v-.5;
        const pad=k*18+3;
        if(cx < -pad || cy < -pad || cx > w+pad || cy > h+pad) continue;
        const i=(r[0]-q*f[0])*k,j=(r[1]-q*f[1])*k,l=(r[2]-q*f[2])*k;
        const m=(v*f[0]-u[0])*k,o=(v*f[1]-u[1])*k,s=(v*f[2]-u[2])*k;
        const g=i*a[p+4]+j*a[p+5]+l*a[p+6], e=i*a[p+5]+j*a[p+7]+l*a[p+8], b=i*a[p+6]+j*a[p+8]+l*a[p+9];
        const A=i*g+j*e+l*b+.16,B=m*g+o*e+s*b;
        const D=m*m*a[p+4]+2*m*o*a[p+5]+2*m*s*a[p+6]+o*o*a[p+7]+2*o*s*a[p+8]+s*s*a[p+9]+.16;
        const rx=3*Math.sqrt(A),ry=3*Math.sqrt(D), inv=256/(A*D-B*B);
        const x0=Math.max(0,Math.ceil(cx-rx)), x1=Math.min(w-1,Math.floor(cx+rx));
        const y0=Math.max(0,Math.ceil(cy-ry)), y1=Math.min(h-1,Math.floor(cy+ry));
        if(x0>x1 || y0>y1) continue;
        const dist=Math.sqrt(x*x+y*y+z*z);
        const red=255*clamp(a[p+10]-(x*a[p+13]+y*a[p+16]+z*a[p+20])/dist,0,1);
        const green=255*clamp(a[p+11]-(x*a[p+14]+y*a[p+17]+z*a[p+21])/dist,0,1);
        const blue=255*clamp(a[p+12]-(x*a[p+15]+y*a[p+18]+z*a[p+22])/dist,0,1);
        for(let row=y0;row<=y1;row++) {
          const dy=row-cy;
          for(let col=x0, dest=4*(row*w+x0);col<=x1;col++,dest+=4) {
            const dx=col-cx, d=((D*dx*dx-2*B*dx*dy+A*dy*dy)*inv)|0;
            if(d>2304) continue;
            const alpha=a[p+3]*lut[d];
            dst[dest]+=alpha*(red-dst[dest]);
            dst[dest+1]+=alpha*(green-dst[dest+1]);
            dst[dest+2]+=alpha*(blue-dst[dest+2]);
          }
        }
      }
      ctx.putImageData(im,0,0);
    };
  }
  const pointers=new Map();
  let cpu=false;
  function axes() {
    const a=Math.sin(yaw),b=Math.cos(yaw),c=Math.sin(pitch),d=Math.cos(pitch);
    return [[-a*d,-c,b*d],[-b,0,-a],[-a*c,d,b*c]];
  }
  // Keep the target in frame on a narrow phone even in the expanded view.
  function field() {
    const width={body:98,head:42,hair:51,left:23,right:24}[view];
    return span*Math.max(1,width*stage.clientHeight/(presets[view][3]*stage.clientWidth));
  }
  function frame() {
    raf=null;
    if(!draw || !stage.clientWidth || !stage.clientHeight) return;
    const [f,r,u]=axes();
    const cam=focus.map((x,i)=>x-650*f[i]);
    const limit=cpu?(pointers.size?360:840):(pointers.size?1260:1920);
    const scale=Math.min(Math.max(1.35,devicePixelRatio),limit/Math.max(stage.clientWidth,stage.clientHeight));
    const w=Math.round(scale*stage.clientWidth), h=Math.round(scale*stage.clientHeight);
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;}
    if(!sorted) sort(f);
    draw(cam,f,r,u,w,h,!sorted);
    sorted=true;
    root.classList.add('ready');
    status.textContent='';
  }
  function request() { if(!raf) raf=requestAnimationFrame(frame); }
  function preset(name) {
    view=name;
    const [target,a,b,size]=presets[name];
    focus=target.slice(); yaw=a*rad; pitch=b*rad; span=size; sorted=false;
    for(const button of root.querySelectorAll('[data-pose]'))
      button.setAttribute('aria-pressed',String(button.dataset.pose===name));
    request();
  }
  function move(dx,dy) {
    const [,r,u]=axes();
    focus=focus.map((v,i)=>v+(-r[i]*dx+u[i]*dy)*field()/stage.clientHeight);
  }
  function orbit(dx,dy) {
    yaw+=dx*.009; pitch=clamp(pitch+dy*.009,-Math.PI*.499,Math.PI*.499);
    sorted=false;
  }
  function zoom(factor,x=0,y=0) {
    const old=span;
    span=clamp(span*factor,9,380);
    move(x*(1-old/span),y*(1-old/span));
  }
  function bind() {
    for(const b of controls) b.disabled=false;
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.pose) preset(b.dataset.pose);
      if(b.dataset.op==='reset') preset(view);
      if(b.dataset.op==='in') zoom(.78);
      if(b.dataset.op==='out') zoom(1/.78);
      if(b.dataset.op==='expand') {
        if(dialog.open) dialog.close();
        else {
          dialog.append(root);
          dialog.showModal();
          full.textContent='Close';
          full.setAttribute('aria-label','Close expanded view');
          stage.focus({preventScroll:true});
        }
      }
      request();
    });
    const full=root.querySelector('[data-op=expand]');
    const dialog=document.createElement('dialog');
    const anchor=document.createComment('inline portrait');
    root.before(anchor);
    dialog.className='mk-expanded';
    dialog.setAttribute('aria-label','Expanded 3D portrait');
    document.body.append(dialog);
    full.hidden=!dialog.showModal;
    dialog.addEventListener('close',()=>{
      anchor.after(root);
      full.textContent='Expand';
      full.removeAttribute('aria-label');
      full.focus({preventScroll:true});
      request();
    });
    stage.addEventListener('contextmenu',e=>e.preventDefault());
    stage.addEventListener('pointerdown',e=>{
      if(pointers.size>=2)return;
      stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,[e.clientX,e.clientY]);
      stage.focus({preventScroll:true});
    });
    stage.addEventListener('pointermove',e=>{
      const last=pointers.get(e.pointerId);
      if(!last)return;
      const x=e.clientX,y=e.clientY,dx=x-last[0],dy=y-last[1];
      if(pointers.size===2) {
        const other=[...pointers.values()].find(t=>t!==last);
        const dist=(x,y)=>Math.max(8,Math.hypot(x-other[0],y-other[1]));
        const box=stage.getBoundingClientRect();
        zoom(dist(...last)/dist(x,y),(x+other[0]-box.width)/2-box.left,(y+other[1]-box.height)/2-box.top);
        move(dx/2,dy/2);
      } else if(e.shiftKey || (e.buttons & 6)) move(dx,dy);
      else orbit(dx,dy);
      pointers.set(e.pointerId,[x,y]);request();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])
      stage.addEventListener(event,e=>{ pointers.delete(e.pointerId);request(); });
    stage.addEventListener('wheel',e=>{
      e.preventDefault();
      const box=stage.getBoundingClientRect();
      const amount=e.deltaY*(e.deltaMode?16:1)*(e.ctrlKey ? .009 : .0016);
      zoom(Math.exp(clamp(amount,-.38,.38)),e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2);
      request();
    },{passive:false});
    stage.addEventListener('keydown',e=>{
      const dir={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
      if(dir) (e.shiftKey?move:orbit)(...dir);
      else if(['=','+','-'].includes(e.key)) zoom(e.key==='-'?1.2:1/1.2);
      else if(e.key==='Home'||e.key==='r')preset(view);
      else return;
      e.preventDefault();request();
    });
    new ResizeObserver(request).observe(stage);
  }
  function startRenderer() {
    try {
      const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false});
      if(gl) {
        draw=gpu(gl);
        canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();toCanvas();},{once:true});
        return;
      }
    } catch (e) { console.warn(e.message); }
    toCanvas();
  }
  function toCanvas() {
    const alt=canvas.cloneNode(false);canvas.replaceWith(alt);canvas=alt;
    cpu=true;draw=software(canvas.getContext('2d',{alpha:false}));request();
  }
  async function load() {
    try {
      status.textContent='Loading 3D portrait…';
      const res=await fetch(file);
      if(!res.ok)throw Error('Model unavailable');
      unpack(await res.arrayBuffer());
      startRenderer();bind();preset('head');
    } catch(e) {
      console.warn(e.message);
      status.textContent='Still image · Reload to retry the 3D view.';
    }
  }
  if ('IntersectionObserver' in window) {
    const io=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){io.disconnect();load();}
    },{rootMargin:'450px'});
    io.observe(root);
  } else load();
})();
