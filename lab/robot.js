// Simulated differential-drive robot. No hardware connection.
(() => {
  const $=s=>document.getElementById(s);
  const map=$('route'),c=map.getContext('2d');
  const walls=[[2,2.55,0,3.7],[4,4.55,2.3,6],[5.9,6.45,0,3.7]];
  const keys=new Set(),taps=new Set(),speed=.8,dt=1/60,rad=.18;
  let x,y,a,q,step,hit,goal,last,rest=0,active=false,axis=[0,0],session=null;
  const delay=()=>Number($('lag').value);
  function reset(){
    x=1;y=1;a=0;q=[];step=0;hit=false;goal=false;last=0;
    rest=0;axis=[0,0];active=false;keys.clear();taps.clear();show();
  }
  const engaged=k=>keys.has(k)||taps.has(k);
  function tick(){
    const f=Number(engaged('ArrowUp'))-Number(engaged('ArrowDown'))+axis[0];
    const w=Number(engaged('ArrowRight'))-Number(engaged('ArrowLeft'))+axis[1];
    taps.clear();
    q.push([Math.max(-1,Math.min(1,f)),Math.max(-1,Math.min(1,w))]);
    const [u,v]=q.length>Math.round(delay()*.06)?q.shift():[0,0];
    a+=dt*v*1.7;
    const nx=x+u*dt*speed*Math.sin(a),ny=y+u*dt*speed*Math.cos(a);
    hit=nx<rad||ny<rad||nx>8-rad||ny>6-rad||walls.some(([l,r,b,t])=>nx>l-rad&&nx<r+rad&&ny>b-rad&&ny<t+rad);
    if(!hit&&!goal){x=nx;y=ny;}
    goal=goal||Math.hypot(7.2-x,5-y)<.52;
    step++;
  }
  const held=key=>{keys.add(key);taps.add(key);active=true};
  map.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();held(e.key)}};
  map.onkeyup=e=>keys.delete(e.key);
  map.onblur=()=>keys.clear();
  for(const b of document.querySelectorAll('[data-drive]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);held(b.dataset.drive)};
    b.onlostpointercapture=()=>keys.delete(b.dataset.drive);
    b.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();held(e.key)}else if(e.key===' '||e.key==='Enter'){e.preventDefault();held(b.dataset.drive)}};
    b.onkeyup=e=>keys.delete(e.key.startsWith('Arrow')?e.key:b.dataset.drive);
    b.onblur=()=>keys.clear();
    b.oncontextmenu=e=>e.preventDefault();
  }
  window.addEventListener('blur',()=>keys.clear());
  function show(){
    c.fillStyle='#eee8db';c.fillRect(0,0,640,480);
    c.strokeStyle='#ccc4b5';c.lineWidth=1;
    for(let u=0;u<8;u++)for(let v=0;v<6;v++)c.strokeRect(u*80,v*80,80,80);
    c.fillStyle='#514a41';for(const [l,r,b,t] of walls)c.fillRect(80*l,480-80*t,80*(r-l),80*(t-b));
    c.beginPath();c.arc(576,80,40,0,Math.PI*2);c.fillStyle='#227d70';c.fill();
    c.save();c.translate(x*80,480-y*80);c.rotate(a);c.fillStyle='#ac4127';
    c.beginPath();c.arc(0,0,15,0,Math.PI*2);c.fill();
    c.beginPath();c.moveTo(-9,-9);c.lineTo(0,-29);c.lineTo(9,-9);c.fill();c.restore();
    $('rover-status').textContent=goal?'Dock reached. Reset for another run.':hit?'At a wall. Reverse or turn.':
      'Distance to dock '+Math.hypot(7.2-x,5-y).toFixed(2)+' m';
    $('overrun').textContent='Travel after stop command at full speed  '+Math.round(delay()*.08)+' cm';
  }
  function advance(time){
    if(active&&!goal){
      rest+=Math.min(.1,(time-(last||time))*.001);
      while(rest>=dt){tick();rest-=dt}
      show();
      if(!keys.size&&!taps.size&&!axis.some(v=>v)&&!q.some(p=>p.some(v=>v)))active=false;
    }
    last=time;
  }
  $('lag').onchange=reset;$('rover-reset').onclick=reset;reset();
  const view=$('rover-view');
  const gl=view.getContext('webgl2',{antialias:false,alpha:false});
  function loop(t){
    if(!session){const moving=active;advance(t);if(moving&&gl)drawFlat()}
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  if(!gl){view.hidden=true;map.parentElement.classList.add('map-only');return;}
  function shader(type,str){
    const s=gl.createShader(type);gl.shaderSource(s,str);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`#version 300 es
  out vec2 p;
  void main(){p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(p,0.,1.);}`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  in vec2 p;out vec4 outColor;
  uniform mat4 eye;
  uniform vec4 proj;
  uniform vec3 robot;
  vec3 box(vec3 o,vec3 d,vec3 lo,vec3 hi){
    vec3 t0=(lo-o)/d,t1=(hi-o)/d,u=min(t0,t1),v=max(t0,t1);
    float a=max(max(u.x,u.y),u.z),b=min(min(v.x,v.y),v.z);
    return vec3(a<=b&&a>0.?a:1000.,a==u.x?.64:a==u.y?1.:.8,0.);
  }
  void main(){
    vec3 ro=eye[3].xyz;
    vec3 rd=normalize(mat3(eye)*vec3((p+proj.zw)/proj.xy,-1.));
    mat2 turn=mat2(cos(robot.z),sin(robot.z),-sin(robot.z),cos(robot.z));
    ro.xz=turn*ro.xz+vec2(robot.x,-robot.y);ro.y+=.66;rd.xz=turn*rd.xz;
    vec3 dist=max((vec3(0.,0.,-6.)-ro)/rd,(vec3(8.,2.8,0.)-ro)/rd);
    float t=min(min(dist.x,dist.z),dist.y);
    vec3 q=ro+t*rd;
    vec3 col=dist.y==t?(rd.y<0.?vec3(.72,.67,.59)-.046*mod(floor(q.x*2.)+floor(q.z*2.),2.):vec3(.98,.96,.89)):
              mix(vec3(.68,.65,.56),vec3(.9,.86,.78),step(.66,q.y));
    if(q.y<.01&&distance(q.xz,vec2(7.2,-5.))<.52)col=vec3(.1,.51,.42);
    for(int i=0;i<3;i++){
      float x=i==0?2.:i==1?4.:5.9;
      vec3 a=box(ro,rd,vec3(x,0.,i==1?-6.:-3.7),vec3(x+.55,1.85,i==1?-2.3:0.));
      if(a.x<t){t=a.x;col=a.y*mix(vec3(.54,.29,.19),vec3(.87,.61,.41),step(1.45,ro.y+rd.y*t));}
    }
    outColor=vec4(mix(col,vec3(.88,.86,.82),min(.43,.042*t)),1.);
  }`));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const uniform=k=>gl.getUniformLocation(program,k);
  function draw(matrix,projection,vp){
    gl.viewport(...vp);gl.useProgram(program);
    gl.uniform3f(uniform('robot'),x,y,a);
    gl.uniform4fv(uniform('proj'),projection);gl.uniformMatrix4fv(uniform('eye'),false,matrix);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function drawFlat(){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    draw([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],[.96,1.28,0,-.23],[0,0,640,480]);
  }
  drawFlat();
  $('rover-reset').addEventListener('click',drawFlat);
  $('lag').addEventListener('change',drawFlat);
  const vr=$('immersive');
  if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>vr.hidden=!ok).catch(()=>{});
  vr.onclick=async()=>{
    try{
      await gl.makeXRCompatible();
      session=await navigator.xr.requestSession('immersive-vr');
      session.addEventListener('end',()=>{session=null;reset();drawFlat()});
      const reference=await session.requestReferenceSpace('local');
      const layer=new XRWebGLLayer(session,gl);session.updateRenderState({baseLayer:layer});
      let initial;
      function xrFrame(now,frame){
        if(!session)return;
        session.requestAnimationFrame(xrFrame);
        axis=[0,0];
        for(const source of session.inputSources){
          const s=source.gamepad?.axes;
          if(s?.length>=2&&Math.hypot(s.at(-2),s.at(-1))>.12){axis=[-s.at(-1),s.at(-2)];active=true}
        }
        advance(now);
        const head=frame.getViewerPose(reference);
        if(!head)return;
        initial??=head.transform.position;
        gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
        for(const v of head.views){
          const p=v.projectionMatrix,r=layer.getViewport(v),m=v.transform.matrix.slice();
          m[12]-=initial.x;m[13]-=initial.y;m[14]-=initial.z;
          draw(m,[p[0],p[5],p[8],p[9]],[r.x,r.y,r.width,r.height]);
        }
      }
      session.requestAnimationFrame(xrFrame);
    }catch(e){if(session)await session.end();$('rover-status').textContent='VR unavailable. Drive with the arrow keys.'}
  };
})();
