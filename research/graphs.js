(() => {
  const $=s=>document.querySelector(s);
  const names=['Full color','Sketch','Teleport'];
  const colors=['var(--line-a)','var(--line-b)','var(--line-c)'];
  function svg(parent,t,attrs={},text){
    const el=document.createElementNS('http://www.w3.org/2000/svg',t);
    for (const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if (text!==undefined) el.textContent=text;
    parent.append(el);
    return el;
  }
  function line(el,pts,color,width=1){
    return svg(el,'polyline',{points:pts.map(p=>p.join(',')).join(' '),stroke:color,'stroke-width':width,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'});
  }
  function label(el,x,y,s,anchor='start',color='var(--muted)'){
    return svg(el,'text',{x,y,fill:color,'text-anchor':anchor},s);
  }
  function dot(el,x,y,r,color){svg(el,'circle',{cx:x,cy:y,r,fill:color});}
  function toggle(root,fn){
    const buttons=Array.from(root.querySelectorAll('button'));
    buttons.forEach((b,i)=>b.onclick=()=>{
      buttons.forEach(item=>item.setAttribute('aria-pressed',item===b));
      fn(i);
    });
  }
  if($('#angle-bars')){
    function trail(i){
      const field=$('#angle-bars'), rows=museumResults.pointing[i];
      field.replaceChildren();
      const x=v=>105+v/27*342;
      for(let j=0;j<=25;j+=5){
        line(field,[[x(j),6],[x(j),153]],'var(--line)');
        label(field,x(j),178,j+'°','middle');
      }
      names.forEach((s,k)=>{
        const [v,l,h]=rows[k],y=30+k*51,c=colors[k];
        label(field,0,y+5,s,'start',c);
        line(field,[[x(l),y],[x(h),y]],c,2);
        for(const a of [l,h])line(field,[[x(a),y-6],[x(a),y+6]],c,1.7);
        dot(field,x(v),y,5.7,c);
        label(field,514,y+5,v.toFixed(2)+'°','end','var(--ink)');
      });
      const [d,lo,hi]=rows[3];
      $('#angle-summary').textContent='Sketch reduced mean error by '+(-d+1e-9).toFixed(2)+'° relative to teleportation (paired 95% interval '+(-hi).toFixed(2)+'° to '+(-lo).toFixed(2)+'°).';
      field.setAttribute('aria-label',names.map((name,k)=>name+' '+rows[k][0]+' degrees, interval '+rows[k][1]+' to '+rows[k][2]).join('. '));
    }
    toggle($('#lags'),trail);trail(0);
    const f=$('#fms-graph'),data=museumResults.stations, X=i=>35+470*i/31,Y=n=>176-52*n;
    for(let v=0;v<=3;v++){
      line(f,[[X(0),Y(v)],[X(31),Y(v)]],'var(--line)');
      label(f,18,Y(v)+5,v,'end');
    }
    for(let n of [1,8,16,24,32]) label(f,X(n-1),200,n,'middle');
    // Break the lines when the group contributing to a mean changes.
    colors.forEach((c,i)=>{
      let segment=[];
      data.forEach((s,j)=>{
        if(j&&s[1]!==data[j-1][1]){
          line(f,segment,c,2.4);
          dot(f,...segment.at(-1),2.5,c);
          segment=[];
        }
        const xy=[X(j),Y(s[i+2])];
        if(!segment.length)dot(f,...xy,2.5,c);
        segment.push(xy);
      });
      line(f,segment,c,2.4);
    });
    const probe=svg(f,'g');
    const station=$('#station');
    function explore(){
      const i=+station.value-1, row=data[i];
      probe.replaceChildren();
      line(probe,[[X(i),10],[X(i),178]],'var(--muted)',1.4);
      colors.forEach((c,k)=>{
        dot(probe,X(i),Y(row[k+2]),4.5,c);
        $('#fms'+k).textContent=row[k+2].toFixed(2);
      });
      $('#station-now').textContent='Stop '+(i+1)+' of 32  ·  n = '+row[1];
      station.setAttribute('aria-valuetext',$('#station-now').textContent+' '+names.map((n,k)=>n+' '+row[k+2].toFixed(2)).join(', '));
    }
    station.oninput=explore;explore();
    f.addEventListener('click',e=>{
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(f.getScreenCTM().inverse());
      station.value=1+Math.round((p.x-35)*31/470);explore();
    });
  }
  function glyph(arr){
    const v=document.createElementNS('http://www.w3.org/2000/svg','svg');
    v.setAttribute('viewBox','0 0 8 8');v.setAttribute('aria-hidden','true');
    arr.forEach((a,i)=>{
      svg(v,'rect',{x:i%8+.03,y:Math.floor(i/8)+.03,width:.94,height:.94,rx:.07,fill:'currentColor',opacity:.055+.945*a/255});
    });
    return v;
  }
  if($('#digit-tray')){
    const preview=$('#digit-tray');
    const marks=digitRuns[2].examples;
    function grid(i){
      preview.replaceChildren();
      marks.forEach(m=>{
        const cell=document.createElement('div');
        cell.append(glyph(i?m.clean:m.noisy));
        const desc=document.createElement('span');
        desc.textContent=i?'Label '+m.label:'Read as '+m.prediction;
        cell.append(desc);preview.append(cell);
      });
    }
    toggle($('#look'),grid);grid(0);
  }
  if($('#coverage-chart')){
    const plot=$('#coverage-chart'),keep=$('#coverage');
    const X=k=>42+4.65*(k-1);
    const labels=['Probability','Margin','Low entropy'];
    let state=2,active=0,example=0;
    function inspect(){
      const m=digitRuns[state].examples[example];
      $('#input-glyph').replaceChildren(glyph(m.noisy));
      $('#true-glyph').replaceChildren(glyph(m.clean));
      $('#predicted').textContent=m.prediction;
      $('#correct').textContent=m.label;
      $('#certainty').textContent=(100*m.confidence).toFixed(2)+'%';
      $('#sample').textContent='Error '+(example+1)+' / 12  ·  Image '+m.index;
    }
    function draw(){
      const run=digitRuns[state], pct=Number(keep.value), n=Math.round(1797*pct/100);
      const series=run.series;
      plot.replaceChildren();
      const top=[5,10,25,50][state],Y=r=>219-195*r/top;
      for(let j=0;j<=top;j+=top/5){
        line(plot,[[42,Y(j)],[506,Y(j)]],'var(--line)');
        label(plot,34,Y(j)+5,j+'%','end');
      }
      for(let m of [1,20,40,60,80,100])label(plot,X(m),243,m+'%','middle');
      const expected=series[0].curve[99];
      line(plot,[[42,Y(expected)],[505,Y(expected)]],'var(--muted)',1.3).setAttribute('stroke-dasharray','3 4');
      line(plot,[[X(pct),18],[X(pct),219]],'var(--ink-2)',1.1);
      const order=[0,1,2].filter(i=>i!==active).concat(active);
      order.forEach(i=>{
        const s=series[i];
        line(plot,s.curve.map((v,k)=>[X(k+1),Y(v)]),colors[i],i===active?3.2:1.6).setAttribute('opacity',i===active?1:.75);
        dot(plot,X(pct),Y(s.curve[pct-1]),i===active?5.5:3,colors[i]);
        $('#metric'+i).textContent=s.curve[pct-1].toFixed(2)+'%';
        $('#auc'+i).textContent=s.aurc.toFixed(4);
      });
      const rate=series[active].curve[pct-1].toFixed(2);
      $('#fraction').textContent=pct+'%';
      $('#selected-risk').textContent=rate+'%';
      $('#misses').textContent=series[active].errors[pct-1]+' errors in '+n.toLocaleString('en-US')+' kept images';
      $('#base-error').textContent=expected.toFixed(2)+'%';
      $('#how-many').textContent=(1797-n).toLocaleString('en-US')+' deferred';
      plot.setAttribute('aria-label','Coverage '+pct+'%. '+labels.map((l,i)=>l+' risk '+series[i].curve[pct-1].toFixed(2)+'%').join('. '));
      keep.setAttribute('aria-valuetext',pct+'% retained, '+labels[active]+' error rate '+rate+'%');
    }
    toggle($('#levels'),i=>{state=i;example=0;inspect();draw();});
    toggle($('#measures'),i=>{active=i;draw();});
    keep.oninput=draw;
    plot.onclick=e=>{
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(plot.getScreenCTM().inverse());
      keep.value=1+Math.round((p.x-42)/4.65);draw();
    };
    $('#next-error').onclick=()=>{example=(example+1)%12;inspect();};
    $('#prev-error').onclick=()=>{example=(example+11)%12;inspect();};
    draw();inspect();
  }
})();
