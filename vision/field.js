// Show the original frame at left and its Sobel gradient with observed tracks at right.
(()=>{
const $=s=>document.getElementById(s), canvas=$('viewfinder'), image=$('camera-negative');
if(!canvas)return;
const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
const plate=document.createElement('canvas');plate.width=w;plate.height=h;
const g=plate.getContext('2d',{willReadFrequently:true});
const split=$('reveal'), duration=$('extent');
let tracks=[];
function prepare(){
 g.drawImage(image,0,0,w,h);
 const pix=g.getImageData(0,0,w,h), a=pix.data, L=new Float32Array(w*h);
 for(let k=0;k<L.length;k++)L[k]=a[k*4]*.2126+a[k*4+1]*.7152+a[k*4+2]*.0722;
 for(let i=0;i<L.length;i++){
   let dx=L[i-w+1]+2*L[i+1]+L[i+w+1]-L[i-w-1]-2*L[i-1]-L[i+w-1];
   let dy=L[i+w-1]+2*L[i+w]+L[i+w+1]-L[i-w-1]-2*L[i-w]-L[i-w+1];
   let v=Math.min(1,Math.sqrt(dx*dx+dy*dy)/176)||0, base=L[i]/255;
   a[4*i]=10+base*14+185*v;a[4*i+1]=24+base*22+201*v;a[4*i+2]=39+base*29+185*v;
 }
 g.putImageData(pix,0,0);draw()
}
function draw(){
 const age=+duration.value, edge=Math.round(split.value*w/100);
 ctx.drawImage(plate,0,0);ctx.lineWidth=3.4;ctx.lineJoin='round';
 ctx.save();ctx.beginPath();ctx.rect(edge,0,w-edge,h);ctx.clip();
 for(const line of tracks){
   const a=line[0],b=line[age],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
   ctx.strokeStyle=d>20?'#ffc278':'#65ddea';ctx.globalAlpha=.86;ctx.beginPath();ctx.moveTo(...a);
   for(let j=1;j<=age;j++)ctx.lineTo(...line[j]);ctx.stroke();
   ctx.fillStyle=d>20?'#ffd392':'#e6feff';ctx.globalAlpha=1;ctx.beginPath();ctx.arc(...b,4.15,0,7);ctx.fill()
 }
 ctx.restore();
 if(edge)ctx.drawImage(image,0,0,edge,h,0,0,edge,h);
 $('lens').style.left=split.value+'%';
 $('frames-out').textContent=(age*10/24).toFixed(2)+' s';
 split.setAttribute('aria-valuetext',split.value+' percent original image')
}
function ready(){if(image.naturalWidth)prepare()}
image.complete?ready():image.addEventListener('load',ready);
fetch('vision/paths.json').then(r=>r.json()).then(a=>{tracks=a;ready()}).catch(()=>{$('track-label').textContent='Motion data unavailable'});
duration.oninput=draw;split.oninput=draw;
const screen=$('screen');
function revealAt(e){const rect=screen.getBoundingClientRect();split.value=Math.max(0,Math.min(100,(e.clientX-rect.left)*100/rect.width));draw()}
screen.onpointerdown=e=>{screen.setPointerCapture(e.pointerId);revealAt(e)};
screen.onpointermove=e=>{if(screen.hasPointerCapture(e.pointerId))revealAt(e)};
$('screen').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();split.value=+split.value+(e.key==='ArrowRight'?3:-3);draw()}};
$('show-tracks').onclick=()=>{split.value=0;draw()};
$('show-photo').onclick=()=>{split.value=100;draw()};
$('show-both').onclick=()=>{split.value=48;draw()};
// The bottom strip indexes the benchmark in its original order. No selected subset.
const grid=$('ledger'),select=$('shift-ledger'),align=$('align-ledger'),note=$('mistakes'),record=$('sample-info');
let lines=[],position=0;
const tiles=new Image(),work=document.createElement('canvas');
work.width=work.height=28;
const ink=work.getContext('2d',{willReadFrequently:true});
tiles.onload=()=>{paint();$('examples').hidden=false};
tiles.src='vision/digits.png';
function inspectDigit(i,dx,label,pred,alt){
 if(!tiles.naturalWidth)return;
 ink.drawImage(tiles,(i%40)*28,Math.floor(i/40)*28,28,28,0,0,28,28);
 const input=ink.getImageData(0,0,28,28).data.filter((v,index)=>index%4===0);
 const moved=window.digitStudy.move(input,dx);
 const centered=window.digitStudy.recenter(moved);
 [input,moved,centered].forEach((array,k)=>{
  const paint=$('tile'+k).getContext('2d');
  const im=paint.createImageData(28,28);
  for(let j=0;j<784;j++){
   const v=array[j]/255;
   im.data.set([8+235*v,21+218*v,32+191*v,255],j*4);
  }
  paint.putImageData(im,0,0);
  const n=[label,pred,alt][k];
  const item=$('value'+k);
  item.textContent=['Label ','Shifted ','Centered '][k]+n;
  item.style.color=n===label?'#b9ebe7':'#ffbc8e';
 })
}
function paint(){
 if(!lines.length)return;
 const data=lines.filter(r=>r[2]===+select.value),which=align.checked?4:3;

 const fail=data.filter(r=>r[1]!==r[which]).length;
 note.textContent=fail+' errors in '+data.length.toLocaleString('en-US')+' images';
 const ctx=grid.getContext('2d');
 ctx.clearRect(0,0,grid.width,grid.height);
 data.forEach(([i,truth,,pred,alt])=>{
  const x=(i%50)*20+10,y=Math.floor(i/50)*20+10,miss=truth!==(align.checked?alt:pred);
  if(!miss){ctx.fillStyle='#6791a5';ctx.beginPath();ctx.arc(x,y,3.1,0,7);ctx.fill()}
  else{ctx.lineWidth=3.3;ctx.strokeStyle='#fc9b65';ctx.beginPath();ctx.moveTo(x-5,y-5);ctx.lineTo(x+5,y+5);ctx.moveTo(x-5,y+5);ctx.lineTo(x+5,y-5);ctx.stroke()}
 });
 const x=(position%50)*20,y=Math.floor(position/50)*20;
 ctx.strokeStyle='#ffffff';ctx.lineWidth=1.8;ctx.strokeRect(x+1,y+1,18,18);
 const [i,label,,pred,alt]=data[position];
 inspectDigit(i,+select.value,label,pred,alt);
 const info='Image '+i+'   /   Label '+label+'   /   Shifted '+pred+'   /   Centered '+alt;
 record.textContent=tiles.naturalWidth?'Image '+i+'   ·   '+(pred===label?(alt===label?'Both correct':'Centering introduced an error'):(alt===label?'Centering corrected the error':'Both predictions missed')):info;
 record.setAttribute('aria-label',info);
}
function inspect(e){const r=grid.getBoundingClientRect();position=Math.min(19,Math.max(0,Math.floor((e.clientY-r.top)*20/r.height)))*50+Math.min(49,Math.max(0,Math.floor((e.clientX-r.left)*50/r.width)));paint()}
grid.onpointerdown=inspect;grid.onpointermove=e=>{if(e.pointerType==='mouse')inspect(e)};
grid.onkeydown=e=>{const delta={ArrowUp:-50,ArrowDown:50,ArrowRight:1,ArrowLeft:-1}[e.key];if(delta){e.preventDefault();position=Math.min(999,Math.max(0,position+delta));paint()}};
select.onchange=align.onchange=paint;
fetch('vision/positions.csv').then(r=>r.text()).then(txt=>{
 lines=txt.trim().split(/\r?\n/).slice(1).map(row=>row.split(',').map(Number));if(lines.length!==5000)throw Error();
 position=lines.find(row=>row[2]===4&&row[1]!==row[3])[0];paint()
}).catch(()=>{note.textContent='See the full results table below.'});
})();
