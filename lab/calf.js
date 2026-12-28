(() => {
  'use strict';
  const $ = id => document.getElementById('calf-' + id);
  const url = new URL('calf.json?v=1',document.currentScript.src);
  const short = 'var(--short)', long = 'var(--accent)', ink = 'var(--ink)';
  const muted = 'var(--muted)', line = 'var(--line)', paper = 'var(--paper)';
  const num = v => String(+v.toFixed(2)).replace('-', '−');
  const signed = v => (v>0?'+':'')+num(v);
  const relative = v => v===0?'at the same time':num(Math.abs(v))+' ms '+(v>0?'later':'earlier');
  const median = sorted => (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
  const txt = (x,y,s,anchor='start',color=muted,size=13,weight=420) =>
    '<text x="'+x+'" y="'+y+'" fill="'+color+'" text-anchor="'+anchor+'" font-size="'+size+'" font-weight="'+weight+'">'+s+'</text>';
  const rule = (x,y,u,v,color=line,extra='') =>
    '<path d="M'+x+','+y+'L'+u+','+v+'" stroke="'+color+'" fill="none" '+extra+'/>';
  const dot = (x,y,r,fill,attr='') => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" '+attr+'/>';
  const svg = (width,height,desc,body) => '<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+desc+'">'+body+'</svg>';
  let data, guide;
  const width = e => Math.max(275,Math.round(e.clientWidth));
  function traces(ex,mode,choice,ms) {
    const box=$('traces'), w=width(box), small=w<450;
    const a=ex[mode][0], b=ex[mode][choice];
    const half=ex.length/2, l=small?36:44, r=w-6;
    const x=t=>l+t/half*(r-l);
    const yRaw=79, yRMS=274, yKnee=385;
    const maxRaw=Math.ceil(Math.max(...ex.hi,-Math.min(...ex.lo))/100)*100;
    const maxRMS=Math.ceil(Math.max(a.peak,b.peak)/50)*50;
    const raw=y=>yRaw-y*49/maxRaw, rms=y=>yRMS-y*104/maxRMS;
    const knee=y=>yKnee-y*64/50;
    const trace=(samples,y,color,weight,peak)=>{
      let points=samples.map((z,j)=>[j*2,z]);
      if(peak) points.splice(Math.ceil(peak.t/2),0,[peak.t,peak.peak]);
      const d=points.map(([t,v])=>x(t).toFixed(2)+','+y(v).toFixed(2)).join('L');
      return '<path d="M'+d+'" fill="none" stroke="'+color+'" stroke-width="'+weight+'" stroke-linejoin="round"/>';
    };
    let g='';
    const label=(y,s)=>txt(0,y,s,'start',ink,14,550);
    g+=label(14,'Right calf EMG (µV)')+label(153,small?'RMS (µV)':'Root mean square (µV)')+label(305,'Knee flexion (°)');
    for(const [d,c,caption] of [[r-122,short,'20 ms'],[r-56,long,ms+' ms']]){
      g+=rule(d-16,148,d-3,148,c,'stroke-width="2.4"')+txt(d+1,153,caption,'start',c,13.5,540);
    }
    const tick=small?250:200;
    for(let t=0;t<=half;t+=tick){
      const u=x(t);
      for(const [start,end] of [[28,129],[166,yRMS],[320,yKnee]]) g+=rule(u,start,u,end,line,'stroke-opacity=".52"');
      if(u<r-7)g+=txt(u,404,num(t),'middle');
    }
    for(const [y,vals] of [[raw,[-maxRaw,0,maxRaw]],[rms,[0,maxRMS]],[knee,[0,50]]]){
      for(const v of vals) g+=rule(l,y(v),r,y(v))+txt(l-7,y(v)+4,num(v),'end',muted,12);
    }
    g+=txt((l+r)/2,426,'Time from stride start (ms)','middle',muted,13);
    // Show the samples contributing to each peak. The bars move with
    // the selected stride and window. Timestamping changes the peak labels.
    for(const [peak,duration,c,top] of [[b,ms,long,24],[a,20,short,30]]){
      const start=peak.t-(mode==='end'?duration-.5:duration/2);
      const x0=x(start),x1=x(start+duration);
      g+='<rect x="'+x0+'" y="'+top+'" width="'+(x1-x0)+'" height="'+(129-top)+'" fill="'+c+'" opacity=".105"/>';
      g+=rule(x0,top,x1,top,c,'stroke-width="3"');
    }
    let range='';
    for(let i=0;i<ex.hi.length;i++) {
      const u=x(i*2).toFixed(2);
      range+='M'+u+','+raw(ex.hi[i]).toFixed(2)+'V'+raw(ex.lo[i]).toFixed(2);
    }
    g+='<path d="'+range+'" stroke="var(--ink-2)" stroke-width="1" opacity=".88"/>';
    g+=trace(a.trace,rms,short,1.55,a)+trace(b.trace,rms,long,2.35,b)+trace(ex.knee,knee,ink,1.9);
    for(const [p,c] of [[a,short],[b,long]]){
      g+=rule(x(p.t),rms(p.peak),x(p.t),yRMS,c,'stroke-dasharray="3 3"');
      g+=dot(x(p.t),rms(p.peak),4.2,c,'stroke="'+paper+'" stroke-width="1.6"');
    }
    g+='<g id="calf-cursor" visibility="hidden" pointer-events="none">';
    for(const [s,e] of [[26,130],[163,yRMS],[317,yKnee]]) g+=rule(0,s,0,e,ink,'stroke-dasharray="2 2"');
    g+='<circle id="calf-k" r="3.6" fill="'+ink+'"/><circle id="calf-a" r="3.8" fill="'+short+'"/><circle id="calf-b" r="3.8" fill="'+long+'"/></g>';
    g+='<g id="calf-read" visibility="hidden" pointer-events="none"><rect x="-4" y="-13" width="133" height="72" fill="'+paper+'" stroke="'+line+'"/>';
    for(const [id,cy,c] of [['at',0,ink],['v1',18,short],['v2',36,long],['deg',53,ink]])
      g+='<text id="calf-'+id+'" x="3" y="'+cy+'" font-size="12" font-weight="500" fill="'+c+'"></text>';
    g+='</g>';
    box.innerHTML=svg(w,432,'Recorded right calf EMG, two RMS envelopes and knee angle over '+num(half)+' milliseconds',g);
    guide=e=>{
      const bounds=box.querySelector('svg').getBoundingClientRect();
      const u=(e.clientX-bounds.left)*w/bounds.width;
      const j=Math.max(0,Math.min(ex.knee.length-1,Math.round(half*(u-l)/(r-l)/2)));
      const px=x(j*2);
      $('cursor').setAttribute('transform','translate('+px+' 0)');
      $('read').setAttribute('transform','translate('+(px+148<w?px+11:px-139)+' 45)');
      for(const k of ['cursor','read']) $(k).setAttribute('visibility','visible');
      $('k').setAttribute('cy',knee(ex.knee[j]));
      $('a').setAttribute('cy',rms(a.trace[j]));$('b').setAttribute('cy',rms(b.trace[j]));
      $('at').textContent=j*2+' ms';
      $('v1').textContent='20 ms  ·  '+a.trace[j].toFixed(1)+' µV';
      $('v2').textContent=ms+' ms  ·  '+b.trace[j].toFixed(1)+' µV';
      $('deg').textContent='Knee  ·  '+ex.knee[j].toFixed(1)+'°';
    };
    $('caption').textContent='The bars above the EMG mark the samples used for each peak. The 20 ms trace peaks at '+num(a.t)+' ms. The '+ms+' ms trace peaks at '+num(b.t)+' ms, '+relative(b.t-a.t)+'.';
  }

  function cohort(mode,choice,ms) {
    const box=$('dots'), w=width(box),l=16,r=w-24;
    const [min,max,step]=choice===3?[-50,100,25]:choice===2?[-20,50,10]:[-10,25,5];
    const x=v=>l+(v-min)/(max-min)*(r-l);
    let g='',bottom=0;
    const estimates={};
    for (const [key,caption] of [['end','Last sample'],['center','Window center']]) {
      const vals=data.records.map(v=>v[key][choice-1][1]).sort((a,b)=>a-b);
      const middle=median(vals), color=key===mode?long:muted;
      estimates[key]=middle;
      // Stack points vertically while preserving every measured x coordinate.
      const placed=[];
      for(const value of vals) {
        const u=x(value);
        let offset=0;
        while(placed.some(([px,py])=>(px-u)**2+(py-offset)**2<42))
          offset=offset>0?-offset:6.6-offset;
        placed.push([u,offset]);
      }
      const offsets=placed.map(p=>p[1]);
      const y=bottom+32-Math.min(...offsets);
      g+=txt(0,bottom+13,caption,'start',color,14,550);
      g+=txt(w,bottom+13,signed(middle)+' ms','end',color,14,570);
      bottom=y+Math.max(...offsets)+12;
      g+=rule(l,y,r,y,line);
      g+=rule(x(0),y+Math.min(...offsets)-8,x(0),bottom-4,muted,'stroke-dasharray="3 3"');
      for(const [u,v] of placed)g+=dot(u,y+v,2.8,color,'opacity=".83"');
      g+=rule(x(middle),y+Math.min(...offsets)-7,x(middle),bottom-5,ink,'stroke-width="2.2"');
      bottom+=8;
    }
    g+=rule(l,bottom-5,r,bottom-5,line);
    for(let v=min;v<=max;v+=step)g+=txt(x(v),bottom+12,num(v),'middle',muted,12);
    g+=txt((l+r)/2,bottom+33,'Peak shift from 20 ms reference (ms)','middle',muted,13);
    box.innerHTML=svg(w,bottom+39,'Median shift with last sample '+signed(estimates.end)+' ms. Median shift with center '+signed(estimates.center)+' ms.',g);
    const alt=mode==='end'?'center':'end';
    $('finding').innerHTML='Going from 20 to '+ms+' ms moved the peak <strong>'+relative(estimates[mode])+'</strong> with '+(mode==='end'?'end':'center')+' timestamps. With '+(alt==='center'?'center':'end')+' timestamps it was <strong>'+relative(estimates[alt])+'</strong>.';
    $('why').textContent='For a live recording I can report the value as soon as the window ends. If I label it with the center time, the '+ms+' ms trace moves back '+num((ms-20)/2)+' ms more than the 20 ms trace.';
  }
  function render() {
    const mode=$('stamp').querySelector('input:checked').value, choice=Number($('width').value);
    const ex=data.examples[Number($('stride').value)], ms=data.widths[choice];
    traces(ex,mode,choice,ms);
    cohort(mode,choice,ms);
  }
  async function start() {
    const res=await fetch(url);
    if(!res.ok)throw Error('Study 7 data unavailable');
    data=await res.json();
    if(data.records.length!==28 || data.examples.length!==5)throw Error('Incomplete recording data');
    render();
    for(const key of ['stride','width','stamp']) {
      $(key).disabled=false;
      $(key).addEventListener('change',render);
    }
    $('traces').addEventListener('pointermove',e=>guide(e));
    $('traces').addEventListener('pointerdown',e=>guide(e));
    const hide=()=>{ for(const k of ['cursor','read']) $(k).setAttribute('visibility','hidden'); };
    $('traces').addEventListener('pointerleave',hide);
    $('traces').addEventListener('pointercancel',hide);
    let last=0;
    const resize=new ResizeObserver(entries=>{
      const w=entries[0].contentRect.width;
      if(w!==last){last=w;render();}
    });
    resize.observe(document.querySelector('#muscle .calf-layout'));
  }
  start().catch(()=>{
    $('caption').textContent='The interactive figure could not load. The measurements are available below under Results by recording.';
  });
})();
