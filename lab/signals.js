// Unfiltered, mean-centered excerpts from the same EDF segments used by the model.
// CHB-MIT v1.0.0. Each little-endian sample stores tenths of a microvolt.
function signalPlate(row,labels){
 const bytes=Uint8Array.from(atob(row.s),ch=>ch.charCodeAt(0)),v=new DataView(bytes.buffer);
 const ox=91,step=1,base=44,dy=42,sy=.158;
 let lines='',grid='';
 for(let j=0;j<9;j++){
  const x=ox+j*64;
  grid+='<path d="M'+x+' 12V368" stroke="var(--line)" stroke-width="'+(j%4?.56:1)+'"/>';
 }
 for(let k=0;k<8;k++){
  const y=base+dy*k;
  const d=Array.from({length:512},(_,j)=>((j?'L':'M')+(ox+j*step)+' '+(y-sy*v.getInt16(2*(512*k+j),true)/10).toFixed(1))).join('');
  lines+='<text x="0" y="'+(y+5)+'">'+labels[k]+'</text><path d="'+d+'" stroke="'+(k<4?'var(--line-a)':'var(--line-b)')+'" fill="none" stroke-width="1.36" stroke-linejoin="round"/>';
 }
 return '<svg class="e-waves" viewBox="0 0 616 399" role="img" aria-label="Two seconds of EEG from eight leads recorded before the forecast in '+row.source+'"><g font-size="17" fill="var(--muted)">'+grid+lines+
 '<text x="91" y="391">−2 s</text><text x="347" y="391" text-anchor="middle">−1 s</text><text x="603" y="391" text-anchor="end">Decision</text>'+
 '<path d="M0 374h8v-15.8h13V374h8" fill="none" stroke="currentColor" stroke-width="1.6"/><text x="0" y="392" font-size="15">100 µV</text></g></svg>';
}
if(typeof document!=='undefined')(()=>{
 const at=id=>document.getElementById(id);
 document.querySelector('a[href="#examples"]').addEventListener('click',()=>{at('examples').open=true});
 if(location.hash==='#examples')at('examples').open=true;
 fetch('lab/case-traces.json').then(r=>r.json()).then(data=>{
  const controls=at('samples'),picks=[...controls.querySelectorAll('button')];
  function show(k){
    const a=data.examples[k];
    picks.forEach((b,i)=>b.setAttribute('aria-pressed',i===k));
    at('eeg-plate').innerHTML=signalPlate(a,data.labels);
    const minutes=u=>Math.floor(u/60)+' min '+String(u%60).padStart(2,'0')+' s';
    at('trace-caption').textContent=a.source+'  ·  '+(a.end-2)+'–'+a.end+' s. '+(a.alert?'Alert. ':'No alert. ')+(a.events.length?'Onset'+(a.events.length>1?'s':'')+' after '+a.events.map(minutes).join(' and ')+'.':'No onset in the next 90 minutes.');
  }
  picks.forEach((b,i)=>b.onclick=()=>show(i));
  show(0);controls.hidden=false;
 }).catch(()=>{at('samples').hidden=true});
 const rules=[...at('rule-choice').querySelectorAll('button')];
 const updateRule=idx=>{
   const isNext=!!idx;
   rules.forEach((b,k)=>b.setAttribute('aria-pressed',k===idx));
   at('window-case').setAttribute('data-rule',isNext?'next':'any');
   at('case-verdict').textContent=isNext?'False alert. The first onset came just 15 min 42 s after this decision.':'Hit. The second onset fell inside the target window, 63 min 52 s after the alert.';
   at('rule-table').querySelectorAll('[data-endpoint]').forEach(tr=>tr.classList.toggle('emphasis',tr.dataset.endpoint===(isNext?'next':'any')))
 };
 rules.forEach((b,i)=>b.onclick=()=>updateRule(i));at('rule-choice').hidden=false;
 fetch('lab/thresholds.json').then(r=>r.json()).then(models=>{
  const box=at('threshold-tool'),slider=at('trade'),select=at('trade-model');
  const px=a=>55+a[1]*475/355,py=a=>238-a[0]*206/23;
  function plot(reset){
   const r=models[+select.value],p=r.path;
   if(reset){slider.max=p.length-1;slider.value=r.atZero}
   const i=+slider.value,point=p[i],[tp,fp]=point,ref=p[r.atZero];
   const scale=value=>value.toFixed(1)+'%';
   const coords=pt=>px(pt).toFixed(1)+' '+py(pt).toFixed(1);
   const chair=at('curve-line');
   chair.setAttribute('d','M'+p.map(coords).join('L'));
   at('curve-ref').setAttribute('transform','translate('+coords(ref)+')');
   at('curve-point').setAttribute('transform','translate('+coords(point)+')');
   at('curve-hair').setAttribute('d','M55 '+py(point)+'H'+px(point)+'V238');
   at('trade-text').textContent=tp+' of 23 caught   /   '+fp+' false alerts';
   at('trade-sub').textContent='Sensitivity '+scale(100*tp/23)+'   ·   Balanced accuracy '+scale(50*(tp/23+(355-fp)/355));
   slider.setAttribute('aria-valuetext',at('trade-text').textContent);
  }
  select.onchange=()=>plot(true); slider.oninput=()=>plot(false);
  at('trade-default').onclick=()=>plot(true);
  at('trade-high').onclick=()=>{slider.value=models[+select.value].path.findIndex(([tp])=>tp>=21);plot(false)};
  plot(true);box.hidden=false;
 }).catch(()=>{at('threshold-tool').hidden=true});
})();
if(typeof module!=='undefined')module.exports=signalPlate;
