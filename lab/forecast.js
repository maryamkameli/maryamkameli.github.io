(()=>{
const one=id=>document.getElementById(id);
const format=v=>Number.isFinite(v)?(100*v).toFixed(1)+'%':'—';
const exp=one('experiment'),sub=one('subset'),box=one('person-rows');
let chosen='01';
const tally=s=>Array.from(s).reduce((r,d)=>{r[d]++;return r},[0,0,0,0]);
const ba=([tn,fp,fn,tp])=>.5*(tp/(tp+fn)+tn/(tn+fp));
const detail=(id,s)=>{
 chosen=id;
 for(const button of box.children)button.setAttribute('aria-pressed',String(button.dataset.case===id));
 const counts=tally(s),[tn,fp,fn,tp]=counts;
 one('case-detail').textContent='CHB'+id+'   ·   '+(s.length?s.length+' decisions, '+tp+' of '+(tp+fn)+' positive windows caught, '+fp+' false alerts. '+(Number.isFinite(ba(counts))?'Balanced accuracy '+format(ba(counts))+'.':'Both classes are needed to calculate balanced accuracy.'):'No decisions in this period.');
};
function paint(data){
 const model=+exp.value,group=sub.value,ci=data.ci[sub.selectedIndex][model];
 let total='',rows=data.children.map(c=>[c.case,group==='personal'?c.r[model].slice(c.initial):group==='initial'?c.r[model].slice(0,c.initial):c.r[model]]);
 const max=Math.max(...rows.map(a=>a[1].length));
 box.replaceChildren();
 for(const [id,s] of rows){
  total+=s;
  const button=document.createElement('button'),[tn,fp,fn,tp]=tally(s);
  button.type='button';button.dataset.case=id;button.setAttribute('aria-label','CHB'+id+', '+s.length+' decisions, '+tp+' caught, '+fn+' missed and '+fp+' false alerts');
  const strip=document.createElement('span');strip.className='tape';
  if(s.length){
   let svg='<svg aria-hidden="true" viewBox="0 0 '+(max*9)+' 16" preserveAspectRatio="none">';
   for(let i=0;i<s.length;i++){
    const c=+s[i],x=9*i;
    svg+=c===0?'<rect x="'+x+'" y="5" width="7" height="6" fill="var(--quiet)"/>':
      c===1?'<rect x="'+x+'" y="3" width="7" height="10" fill="var(--alarm)"/>':
      c===2?'<path d="M'+x+' 1l7 14m-7 0l7-14" stroke="var(--miss)" stroke-width="2.6"/>':
      '<rect x="'+x+'" width="7" height="16" fill="var(--hit)"/>';
   }
   strip.innerHTML=svg+'</svg>';
  }else strip.textContent='No eligible decisions';
  const code=document.createElement('span'),stat=document.createElement('span');
  code.textContent='CHB'+id;stat.textContent=tp+fn?tp+' / '+(tp+fn):'—';
  button.append(code,strip,stat);button.onclick=()=>detail(id,s);box.append(button);
 }
 const totals=tally(total),[tn,fp,fn,tp]=totals;
 const individual=rows.map(r=>ba(tally(r[1]))).filter(Number.isFinite);
 const mean=individual.reduce((a,b)=>a+b,0)/individual.length;
 one('numbers').innerHTML=[[format(ba(totals)),'pooled balanced accuracy'],[format(mean),'mean by child'],[tp+' / '+(tp+fn),'caught'],[fp,'false alerts']].map(([n,k])=>'<div><strong>'+n+'</strong><span>'+k+'</span></div>').join('');
 one('sample-size').textContent=total.length+' decisions in '+rows.filter(v=>v[1].length).length+' children. The mean gives equal weight to the '+individual.length+' with both outcomes. Precision '+format(tp/(tp+fp))+', sensitivity '+format(tp/(tp+fn))+', specificity '+format(tn/(tn+fp))+'. 95% interval for the pooled score '+ci[0].toFixed(1)+'–'+ci[1].toFixed(1)+'%.';
 detail(chosen,rows.find(a=>a[0]===chosen)[1])
}
fetch('lab/decisions.json').then(r=>r.json()).then(d=>{
 d.labels.forEach((name,i)=>exp.add(new Option(name,String(i))));
 exp.onchange=sub.onchange=()=>paint(d);paint(d);one('raster').hidden=false
}).catch(()=>{one('raster').hidden=true;document.querySelector('.forecast-caption').textContent='The results for each child are available in the CSV below.'});
})();

