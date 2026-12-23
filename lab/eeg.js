(() => {
  const buttons=[...document.querySelectorAll('#horizons button')];
  const groups=[...document.querySelectorAll('.eeg-table tbody')];
  function show(i){
    const lead=[60,30,5][i];
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    groups.forEach((g,j)=>g.hidden=i!==j);
    document.getElementById('eeg-summary').textContent=[
      'BiLSTM at 60 minutes · 7 of 12 pre-seizure clips and 7 of 12 control clips correct. Accuracy interval 37.5% to 79.2%.',
      'LSTM at 30 minutes · 6 of 12 pre-seizure clips and 8 of 12 controls correct. Accuracy interval 41.7% to 75.0%.',
      'At five minutes, no model classified more than 8 of the 24 clips correctly.'
    ][i];
    document.getElementById('clip-text').textContent='−'+(lead+3)+' to −'+lead+' min';
    const rail=document.getElementById('clip-bar');
    rail.style.left=((62-lead)/65*100)+'%';
    const txt=document.getElementById('clip-text');
    txt.style.left=lead<20?'auto':rail.style.left;
    txt.style.right=lead<20?'4px':'auto';
  }
  buttons.forEach((b,i)=>b.onclick=()=>show(i));show(0);
})();
