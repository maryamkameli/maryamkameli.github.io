(() => {
  const $=id=>document.getElementById(id),list=$('trial-order'),picker=$('order-id');
  for(let i=1;i<=18;i++)picker.add(new Option(i,i));
  let n=0;
  function render(){
    const row=Number(picker.value)-1;
    const k=([0,1,8,2,7,3,6,4,5][row<9?n:8-n]+row)%9;
    const avatar=['Captured','MetaHuman','Stylized'][Math.floor(k/3)];
    $('identity').src='assets/img/realism-'+['captured','crafted','stylized'][Math.floor(k/3)]+'.jpg';
    $('identity').alt=avatar+' avatar of Maryam';
    $('trial-count').textContent='Trial '+(n+1)+' of 9';
    $('trial-avatar').textContent=avatar+' avatar';
    $('trial-room').textContent=['Captured','Modeled','Stylized'][k%3]+' room';
    [...list.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
    $('previous').disabled=n===0;$('next').disabled=n===8;
  }
  for(let i=0;i<9;i++){
    const b=document.createElement('button');b.textContent=i+1;
    b.onclick=()=>{n=i;render()};list.append(b);
  }
  $('previous').onclick=()=>{n--;render()};
  $('next').onclick=()=>{n++;render()};
  picker.onchange=()=>{n=0;render()};render();
})();
