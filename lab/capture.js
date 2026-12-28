(() => {
"use strict";
// Camera aliases are shuffled. Diagram coordinates are unitless and rounded.
const data={"aliases":["C01","C02","C03","C04","C05","C06","C07","C08","C09","C10","C11","C12","C13","C14","C15","C16","C17","C18","C19","C20","C21","C22","C23","C24","C25"],"centers":[[0.34,-0.06,0.34],[0.28,0.04,0.51],[-0.13,-0.06,-0.39],[-0.32,0.03,-0.16],[0.26,0.03,-0.18],[0.34,0.03,0.36],[0.07,0.03,-0.33],[-0.44,0.03,0.13],[0.03,0,-0.33],[-0.46,0.03,0.17],[-0.11,0.03,-0.36],[0.46,-0.05,0.09],[0.34,0.04,-0.18],[-0.45,-0.09,0.16],[0.31,0.04,0.46],[-0.24,0.03,-0.3],[0.43,-0.06,0.18],[0.01,0.03,-0.33],[0.19,0.03,0.51],[0.42,0.03,-0.04],[-0.45,0,0.15],[-0.2,-0.06,-0.36],[-0.36,-0.06,-0.03],[-0.46,-0.06,0.17],[0.15,0.03,-0.23]],"axes":[[[0.52,0.02,-0.86],[0,-1,-0.02],[-0.86,0.01,-0.52]],[[0.84,-0.03,-0.54],[0.03,-0.99,0.1],[-0.54,-0.1,-0.84]],[[-0.91,0.03,0.41],[0.04,-0.99,0.16],[0.41,0.16,0.9]],[[-0.55,0,0.84],[-0.08,-1,-0.06],[0.83,-0.1,0.54]],[[-0.85,0,-0.53],[0.01,-1,0],[-0.53,-0.01,0.85]],[[0.49,-0.02,-0.87],[0.08,-0.99,0.07],[-0.87,-0.1,-0.48]],[[-1,-0.04,0],[0.04,-1,-0.05],[0,-0.05,1]],[[-0.22,0,0.97],[-0.09,-1,-0.02],[0.97,-0.09,0.22]],[[-1,-0.07,0],[0.07,-1,0.02],[0,0.02,1]],[[-0.09,-0.02,1],[-0.08,-1,-0.03],[0.99,-0.08,0.09]],[[-0.93,-0.02,0.37],[0.01,-1,-0.02],[0.37,-0.01,0.93]],[[-0.17,-0.16,-0.97],[-0.16,-0.97,0.18],[-0.97,0.18,0.14]],[[-0.73,0.02,-0.68],[-0.02,-1,0],[-0.68,0.01,0.73]],[[0.03,-0.11,0.99],[0.03,-0.99,-0.12],[1,0.03,-0.02]],[[0.59,0.01,-0.8],[0.08,-1,0.04],[-0.8,-0.09,-0.59]],[[-0.77,-0.03,0.63],[-0.11,-0.98,-0.19],[0.63,-0.21,0.75]],[[0.14,-0.04,-0.99],[-0.2,-0.98,0.01],[-0.97,0.2,-0.14]],[[-0.99,0.01,0.12],[-0.02,-1,-0.04],[0.12,-0.04,0.99]],[[0.94,0.01,-0.35],[0.06,-0.99,0.13],[-0.34,-0.14,-0.93]],[[-0.46,0.02,-0.89],[0.15,-0.98,-0.1],[-0.88,-0.18,0.45]],[[-0.13,-0.03,0.99],[-0.1,-0.99,-0.04],[0.99,-0.1,0.13]],[[-0.84,-0.04,0.54],[0.1,-0.99,0.08],[0.54,0.13,0.83]],[[-0.45,-0.03,0.89],[0.05,-1,-0.01],[0.89,0.04,0.46]],[[-0.19,0.02,0.98],[0.04,-1,0.03],[0.98,0.04,0.19]],[[-0.96,-0.02,-0.29],[0.06,-0.99,-0.13],[-0.28,-0.14,0.95]]],"misses":[{"set":"A","query":"C06","guess":"C15","neighbor":2},{"set":"B","query":"C05","guess":"C13","neighbor":1},{"set":"C","query":"C07","guess":"C18","neighbor":2}]};
function view(data, spin, tilt, pair, poster=false) {
  const rad=Math.PI/180, si=Math.sin(spin*rad), co=Math.cos(spin*rad), sn=Math.sin(tilt*rad), cs=Math.cos(tilt*rad);
  function project([x,y,z]) {
    const u=co*x+si*z, v=co*z-si*x;
    return [u, -cs*y-sn*v, cs*v-sn*y];
  }
  const projected=data.centers.map(project);
  const range=d=>[Math.min(...projected.map(p=>p[d])),Math.max(...projected.map(p=>p[d]))];
  const [x1,x2]=range(0),[y1,y2]=range(1), k=Math.min(701/(x2-x1),416/(y2-y1));
  function at(p) {
    const [x,y]=project(p);
    return [(420+k*(x-(x1+x2)*.5)).toFixed(1),(275+k*(y-(y1+y2)*.5)).toFixed(1)];
  }
  function path(ps) {return ps.map(at).join(' ')}
  const parts=['<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 840 550" aria-label="Camera geometry. Blue marks the query and rust marks the incorrect match."><rect width="840" height="550" fill="#f3f6fa"/>'];
  parts.push('<g fill="none" stroke="#cfdae6" stroke-width="1">');
  for (let j=-6;j<=6;j++) {
    const r=j*.1, half=Math.sqrt(.61**2-r*r);
    for(const side of [true,false]) {
      const p=[-half,half].map(h=>side?[h,-.112,r]:[r,-.112,h]);
      parts.push('<polyline points="'+path(p)+'"/>');
    }
  }
  parts.push('</g>');
  const selected=[data.aliases.indexOf(pair.query),data.aliases.indexOf(pair.guess)];
  const ink=i=>i===selected[0]?'#1459c2':i===selected[1]?'#ac4114':'#3a526b';
  const offset=(i,w,h,d)=>data.centers[i].map((x,a)=>x+w*data.axes[i][0][a]+h*data.axes[i][1][a]+d*data.axes[i][2][a]);
  const order=projected.map((_,i)=>i).sort((a,b)=>projected[b][2]-projected[a][2]);
  for(const i of order) {
    const c=data.centers[i], len=Math.hypot(...c), on=selected.includes(i);
    parts.push('<polyline fill="none" points="'+path([c,offset(i,0,0,len)])+'" stroke="'+ink(i)+'" stroke-width="'+(on?2:1.35)+'" opacity="'+(on?.84:.29)+'" '+(on?'':'stroke-dasharray="5 5"')+'/>');
  }
  for(const i of [...order.filter(i=>!selected.includes(i)),...selected]){
    const c=data.centers[i], on=selected.includes(i), stroke=ink(i);
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>offset(i,x*.026,y*.018,.051));
    const [x,y]=at(c);
    parts.push('<g stroke="'+stroke+'" stroke-width="'+(on?2.5:1.7)+'" stroke-linejoin="round"><title>Camera '+data.aliases[i]+'</title>');
    parts.push('<polygon points="'+path(corners)+'" fill="'+(on?stroke:'#d1dfed')+'" fill-opacity="'+(on?.38:.84)+'"/>');
    parts.push('<path fill="none" d="'+corners.map(p=>'M'+at(p)+'L'+at(c)).join('')+'"/>');
    parts.push('<circle cx="'+x+'" cy="'+y+'" r="'+(on?6.3:3.8)+'" fill="'+stroke+'"/>');
    if(on) parts.push('<circle cx="'+x+'" cy="'+y+'" r="11" stroke-width="2" fill="none"/>');
    parts.push('</g>');
  }
  if(!poster) {
    const tags=selected.slice().sort((a,b)=>at(data.centers[a])[1]-at(data.centers[b])[1]);
    const side=tags.reduce((a,i)=>a+Number(at(data.centers[i])[0]),0)>840?1:-1;
    const mid=Math.max(61,Math.min(489,tags.reduce((a,i)=>a+Number(at(data.centers[i])[1]),0)/2));
    tags.forEach((i,j)=>{
      const [x,y]=at(data.centers[i]), x0=side>0?801:39,y0=mid+(j?28:-28);
      parts.push('<path d="M'+x+','+y+' L'+x0+','+y0+'" fill="none" stroke="'+ink(i)+'" stroke-width="1.5"/><circle cx="'+x0+'" cy="'+y0+'" r="26" fill="'+ink(i)+'"/><text x="'+x0+'" y="'+(y0+6)+'" font-family="inherit" text-anchor="middle" fill="white" font-size="19" font-weight="600">'+data.aliases[i]+'</text>');
    });
  }
  return parts.join('')+'</svg>';
}
const byId=id=>document.getElementById(id);
const panel=byId("rig-preview"), spin=byId("rig-spin"), tilt=byId("rig-tilt"), msg=byId("rig-result");
const choices=[...document.querySelectorAll("#mistakes button")];
let pick=1;
function draw(){
  panel.innerHTML=view(data,Number(spin.value),Number(tilt.value),data.misses[pick]);
  byId('spin-value').textContent=spin.value+'°';
  byId('tilt-value').textContent=tilt.value+'°';
}
function choose(n) {
  pick=n;
  const p=data.misses[n];
  choices.forEach((b,j)=>b.setAttribute('aria-pressed',String(n===j)));
  msg.innerHTML='In set '+p.set+', CLIP matched <b>'+p.query+'</b> to <strong>'+p.guess+'</strong>, its '+(p.neighbor===1?'nearest':'second-nearest')+' neighbor in 3D.';
  spin.value=[-29,28,66][n];tilt.value=[32,33,42][n];
  draw();
}
choices.forEach((b,j)=>b.addEventListener('click',()=>choose(j)));
spin.addEventListener('input',draw);tilt.addEventListener('input',draw);
let start=null;
panel.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  start=[e.clientX,Number(spin.value)];panel.setPointerCapture(e.pointerId);
});
panel.addEventListener('pointermove',e=>{
  if(!start||!panel.hasPointerCapture(e.pointerId))return;
  spin.value=((start[1]+Math.round(280*(e.clientX-start[0])/panel.clientWidth)+180)%360+360)%360-180;
  draw();
});
panel.addEventListener('lostpointercapture',()=>{start=null});
choose(1);
if(typeof mountScene==="function")mountScene(data);
})();