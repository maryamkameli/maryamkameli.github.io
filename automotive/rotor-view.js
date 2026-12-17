// Two-part CAD viewer for cad/Rotor.glb. The SVG remains usable without WebGL.
(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const asset = name => new URL(name, base).href;
  const vertex = `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  uniform mat3 orbit;
  uniform vec2 scale, center;
  uniform float offset;
  out vec3 n, p, model;
  void main() {
    model = vec3(position.x,position.z,-position.y)/.166;
    p = orbit * (model + vec3(0,0,offset));
    n = orbit * vec3(normal.x,normal.z,-normal.y);
    float w = 6.-p.z;
    gl_Position = vec4((p.xy*6.-center*w)*scale, -p.z*2., w);
  }`;
  const fragment = `#version 300 es
  precision highp float;
  in vec3 n, p, model;
  uniform vec3 tint;
  uniform float carrier, light, gap;
  uniform mat3 orbit;
  out vec4 color;
  float strip(vec3 r, vec3 axis, float width) {
    float d = dot(r,normalize(axis))/width;
    return exp(-d*d);
  }
  void main() {
    vec3 N = normalize(n), V = normalize(vec3(0,0,6)-p);
    if (dot(N,V)<0.) N = -N;
    vec3 R = reflect(-V,N);
    float radius = length(model.xy);
    vec3 radial = orbit*vec3(model.xy/max(.01,radius),0.);
    float face = abs(dot(N,orbit[2]));
    // Long reflection cards, with two broader lobes following the turning marks.
    float key = strip(R,vec3(.52,.8,.23),.29);
    float edge = strip(R,vec3(-.16,.5,.92),.12);
    float rim = strip(R,vec3(.85,-.13,.32),.13);
    vec3 sky = vec3(.10,.13,.18) * (.65 + .45*R.y + light*.55);
    sky += vec3(1.,.94,.85)*1.1*key + vec3(.77,.87,1.)*(0.48*edge+2.25*rim);
    float a = dot(radial,normalize(vec3(.52,.76,-.5)));
    float b = dot(radial,normalize(vec3(-.23,.96,.18)));
    float grain = (.5+.5*sin(radius*995.))*max(0.,1.-fwidth(radius)*143.);
    float turning = .09 + 2.3*exp(-31.*a*a) + .40*exp(-46.*b*b) + .06*grain;
    sky += vec3(.96,.975,1.)*turning*face;
    float fresnel = pow(1.-clamp(dot(V,N),0.,1.),4.);
    vec3 c = sky*mix(tint,vec3(.9),fresnel);
    float shade = smoothstep(.54,.68,radius);
    c *= mix(.45+.55*shade,1.,max(carrier,gap));
    c *= .48+.52*face;
    c = c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
    color = vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);
  }`;

  function createRenderer(gl, file) {
    const head = new DataView(file);
    const uint = offset => head.getUint32(offset,true);
    const end = 20 + uint(12);
    if (uint(0)!==0x46546c67 || uint(4)!==2 || uint(8)!==file.byteLength ||
        uint(16)!==0x4e4f534a || uint(end+4)!==0x004e4942) throw Error('Expected binary glTF 2');
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file,20,end-20)));
    if (doc.nodes.length!==2 || doc.nodes[0].name!=='Friction ring' || doc.nodes[1].name!=='Carrier')
      throw Error('Choose the two-piece Rotor.glb');
    const program = gl.createProgram();
    for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s,src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc = name => gl.getUniformLocation(program,name);
    const u = Object.fromEntries('orbit scale center offset tint light gap carrier'.split(' ').map(k=>[k,loc(k)]));
    const parts = doc.nodes.map((node,i) => {
      const prim = doc.meshes[node.mesh].primitives[0];
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      function upload(index, target) {
        const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
        const element = target===gl.ELEMENT_ARRAY_BUFFER;
        if (a.componentType!==(element?5123:5126) || a.type!==(element?'SCALAR':'VEC3') ||
            view.byteStride || a.count*(element?2:12)!==view.byteLength) throw Error('Unrecognized rotor layout');
        const bytes = new Uint8Array(file,end+8+(view.byteOffset||0),view.byteLength);
        gl.bindBuffer(target,gl.createBuffer());
        gl.bufferData(target,bytes,gl.STATIC_DRAW);
        return a;
      }
      for (const [slot,key] of ['POSITION','NORMAL'].entries()) {
        upload(prim.attributes[key],gl.ARRAY_BUFFER);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot,3,gl.FLOAT,false,0,0);
      }
      const {count} = upload(prim.indices,gl.ELEMENT_ARRAY_BUFFER);
      if (count!==[50208,7764][i]) throw Error('Unexpected CAD tessellation');
      const material = doc.materials[prim.material].pbrMetallicRoughness;
      return {vao,count,tint:material.baseColorFactor.slice(0,3),base:(.01-node.translation[1])/.166};
    });
    gl.enable(gl.DEPTH_TEST);
    return (yaw,pitch,gap,light) => {
      const {width:w,height:h} = gl.canvas;
      const a=Math.cos(yaw), b=Math.sin(yaw), c=Math.cos(pitch), d=Math.sin(pitch);
      const rotation=[a,b*d,-b*c,0,c,d,b,-a*d,a*c];
      // Project both component envelopes, keeping the assembly centered as it turns.
      let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
      parts.forEach((piece,i)=>{
        piece.offset=piece.base+(i ? .75 : -.65)*gap;
        for (let k=0;k<64;++k) {
          const t=k*Math.PI/32, radius=i ? .573 : 1;
          const x=Math.cos(t)*radius, y=Math.sin(t)*radius;
          for (const z of [piece.offset,piece.offset-(i ? .012 : .008)/.166]) {
            const s=6/(6+b*c*x-d*y-a*c*z);
            const px=(a*x+b*z)*s, py=(b*d*x+c*y-a*d*z)*s;
            left=Math.min(left,px); right=Math.max(right,px);
            bottom=Math.min(bottom,py); top=Math.max(top,py);
          }
        }
      });
      const fit=.86*Math.min(w/(right-left),h/(top-bottom),h/2);
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(u.orbit,false,rotation);
      gl.uniform2f(u.scale,2*fit/w,2*fit/h);
      gl.uniform2f(u.center,(left+right)/2,(top+bottom)/2);
      gl.uniform1f(u.light,light);
      gl.uniform1f(u.gap,gap);
      parts.forEach((part,i)=>{
        gl.uniform1f(u.offset,part.offset);
        gl.uniform1f(u.carrier,i);
        gl.uniform3fv(u.tint,part.tint);
        gl.bindVertexArray(part.vao);
        gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_SHORT,0);
      });
    };
  }

  function mount(host) {
    const image = host.querySelector('img');
    if (!image) return;
    const stage = document.createElement('div');
    const canvas = document.createElement('canvas');
    const toolbar = document.createElement('div');
    const help = document.createElement('span');
    canvas.tabIndex=0;
    canvas.setAttribute('aria-label','Brake rotor. Drag or use arrow keys to rotate. Press Home to reset.');
    stage.className='rotor-stage';
    toolbar.className='rotor-bar';
    toolbar.setAttribute('role','group');
    toolbar.setAttribute('aria-label','Rotor controls');
    image.replaceWith(stage);
    stage.append(image,canvas);
    host.append(toolbar);
    function button(label,action) {
      const el=document.createElement('button');
      el.type='button';
      el.textContent=label;
      el.onclick=action;
      toolbar.append(el);
      return el;
    }
    let yaw=-.94, pitch=-.14, split=true, gap=1, render, raf=0, pointer;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const theme=matchMedia('(prefers-color-scheme: dark)');
    const themeDark=()=>document.documentElement.dataset.theme?
      document.documentElement.dataset.theme==='dark':theme.matches;
    let dark=themeDark();
    function draw() {
      stage.classList.toggle('rotor-light',!dark);
      tone.textContent=dark?'Light studio':'Dark studio';
      toggle.textContent=split?'Assemble':'Explode';
      if (!render) {
        image.src=asset(split?'exploded.svg':'assembled.svg');
        image.alt=(split?'Exploded':'Assembled')+' view of the friction ring and carrier';
        return;
      }
      const ratio=Math.min(devicePixelRatio||1,2);
      const w=Math.round(stage.clientWidth*ratio),h=Math.round(stage.clientHeight*ratio);
      if (!w||!h) return;
      if (canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h;}
      render(yaw,pitch,gap,dark?0:1);
    }
    function animate() {
      const target=Number(split), initial=gap, start=performance.now();
      cancelAnimationFrame(raf);
      function step(now) {
        const t=reduced.matches ? 1 : Math.min(1,Math.max(0,(now-start)/480));
        gap=initial+(target-initial)*t*t*(3-2*t);
        draw();
        if (t<1) raf=requestAnimationFrame(step);
      }
      step(start);
    }
    const toggle=button('Assemble',()=>{split=!split;if (render) animate(); else {gap=Number(split);draw();}});
    const reset=button('Reset view',()=>{yaw=-.94;pitch=-.14;split=true;animate();});
    const tone=button('Light studio',()=>{dark=!dark;draw();});
    toolbar.append(help);
    function mode(available) {
      image.hidden=available;
      canvas.hidden=reset.hidden=tone.hidden=!available;
      help.textContent=available?'Drag or use arrow keys':'CAD drawing';
    }
    function load(bytes) {
      render=createRenderer(gl,bytes);
      mode(true);draw();
    }
    function rotate(x,y) {
      yaw+=x;
      pitch=Math.max(-1.5,Math.min(1.5,pitch+y));
      draw();
    }
    canvas.onkeydown=e=>{
      const axis={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};
      if (e.key==='Home') reset.click();
      else if (axis[e.key]) rotate(...axis[e.key]);
      else return;
      e.preventDefault();
    };
    canvas.onpointerdown=e=>{
      if (e.button!==0||!e.isPrimary) return;
      pointer=e; canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if (!pointer || e.pointerId!==pointer.pointerId) return;
      rotate((e.clientX-pointer.clientX)*.009,(e.clientY-pointer.clientY)*.009);
      pointer=e;
    };
    canvas.onlostpointercapture=()=>{pointer=null;};
    canvas.addEventListener('webglcontextlost',()=>{render=null; mode(false); draw();});
    function updateTheme(){dark=themeDark();draw();}
    theme.addEventListener('change',updateTheme);
    new MutationObserver(updateTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    mode(false);draw();
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
    if (!gl) return;
    new ResizeObserver(draw).observe(stage);
    if(location.protocol==='file:'){
      const local=document.createElement('script');
      local.src=asset('cad/Rotor.local.js');
      local.onload=()=>{
        try{load(Uint8Array.from(atob(window.localStudy.Rotor),c=>c.charCodeAt(0)).buffer);}
        catch{render=null;mode(false);draw();}
      };
      document.head.append(local);
      return;
    }
    fetch(asset('cad/Rotor.glb')).then(r=>{
      if (!r.ok) throw Error('Rotor unavailable');
      return r.arrayBuffer();
    }).then(load).catch(()=>{render=null;mode(false);draw();});
  }

  const css=document.createElement('style');
  css.textContent=`
    [data-rotor-view] {min-width:0}
    [data-rotor-view] [hidden]{display:none!important}
    .rotor-stage {position:relative;aspect-ratio:1320/720;border-radius:12px;overflow:hidden;
      background:radial-gradient(ellipse at 52% 42%,#384452 0%,#1b222c 48%,#0b0e12 100%)}
    .rotor-stage.rotor-light {background:radial-gradient(ellipse at 48% 26%,#fff,#d7dadd 81%,#c6cace)}
    .rotor-stage img,.rotor-stage canvas {width:100%;height:100%;object-fit:contain;display:block;margin:0}
    .rotor-stage canvas {touch-action:none;cursor:grab;position:relative}
    .rotor-stage canvas:active {cursor:grabbing}
    .rotor-stage canvas:focus-visible {outline:2px solid #539bff;outline-offset:-4px}
    .rotor-bar {display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 0 0}
    [data-rotor-view] .rotor-bar button {position:static;margin:0;border:1px solid var(--line,#81868c);
      background:var(--paper-alt,transparent);color:inherit;font:inherit;font-size:.82rem;
      padding:8px 14px;min-height:40px;cursor:pointer;border-radius:30px}
    [data-rotor-view] .rotor-bar button:first-child,[data-rotor-view] .rotor-bar button:hover {
      background:var(--ink,#18222a);color:var(--paper,#fff)}
    .rotor-bar span {font-size:.8rem;color:var(--muted,inherit);margin-left:auto}
    @media(max-width:550px){.rotor-stage{aspect-ratio:1.22}.rotor-bar span{margin-left:0;width:100%}
      [data-rotor-view] .rotor-bar button {padding:8px 11px;min-height:44px}}
  `;
  document.head.append(css);
  document.querySelectorAll('[data-rotor-view]').forEach(mount);
})();
