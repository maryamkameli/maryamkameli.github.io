// From the root of this portfolio, run node vision/gallery.cjs
// Reconstruct the block averages directly to keep the input independent of browser JPEG resampling.
const fs = require("node:fs");
function blockMeans(bytes) {
  // The twenty full-size gallery JPEGs use one baseline scan, 4:4:4, with two
  // vertical blocks per component and no restart markers. Use all AC symbols
  // for entropy decoding, but reconstruct only the 8x8 mean from each DC.
  let p=2, q0, scan, huffman={};
  const check=v=>{if(!v)throw Error("Expected the study's baseline JPEG encoding")};
  while(p<bytes.length) {
    check(bytes[p++]===255);const type=bytes[p++],end=p+(bytes[p]<<8)+bytes[p+1];p+=2;
    if(type===219)q0=bytes[p+1];
    if(type===192)check(bytes[p+1]===4&&bytes[p+2]===56&&bytes[p+3]===7&&bytes[p+4]===128&&[7,10,13].every(k=>bytes[p+k]===18&&bytes[p+k+1]===0));
    if(type===196)while(p<end) {
      const id=bytes[p++], counts=bytes.slice(p,p+16);p+=16;
      const table=[];let code=0;
      for(let k=1;k<=16;k++){
        code*=2;table[k]=[];
        for(let i=0;i<counts[k-1];i++)table[k][code++]=bytes[p++];
      }
      huffman[id]=table;
    }
    if(type===218){scan=bytes.slice(p,end);p=end;break}
    p=end;
  }
  let length=0,buffer=0;
  function bits(n){
    while(length<n){const b=bytes[p++];if(b===255)check(bytes[p++]===0);buffer=(buffer<<8)|b;length+=8}
    length-=n;return (buffer>>>length)&((1<<n)-1)
  }
  function symbol(tab){let c=0;for(let n=1;n<=16;n++){c=2*c+bits(1);if(tab[n][c]!==undefined)return tab[n][c]}throw Error("Invalid Huffman code")}
  const dc=[0,0,0], result=dc.map(()=>new Float32Array(240*135));
  for(let y=0;y<135;y+=2)for(let x=0;x<240;x++)for(let c=0;c<3;c++) {
    const id=scan[2+c*2],dct=huffman[id>>4],act=huffman[16+(id&15)];
    for(let row=0;row<2;row++) {
      const n=symbol(dct),v=bits(n);
      dc[c]+= n && v<1<<(n-1) ? v-(1<<n)+1:v;
      if(y+row<135)result[c][(y+row)*240+x]=128+dc[c]*q0/8;
      for(let i=1;i<64;i++){
        const z=symbol(act);if(!z)break;
        i+=z>>4;bits(z&15);
      }
    }
  }
  return result;
}
function descriptors([Y,U,V]){
  const color=new Float64Array(6*6*6), edges=new Float64Array(6*4*8);
  const bin=n=>Math.max(0,Math.min(5,Math.floor(n*6/256)));
  for(let y=1;y<134;y++)for(let x=1;x<239;x++){
    const i=y*240+x,l=Y[i],u=U[i]-128,v=V[i]-128;
    color[36*bin(l+1.402*v)+6*bin(l-.344136*u-.714136*v)+bin(l+1.772*u)]++;
    const dx=Y[i+1]-Y[i-1],dy=Y[i+240]-Y[i-240];
    const angle=(Math.atan2(dy,dx)/Math.PI+1)*8;
    edges[8*(6*Math.floor(y*4/135)+Math.floor(x/40))+(Math.floor(angle)%8)]+=Math.hypot(dx,dy);
  }
  return [color,edges].map(hist=>Array.from(hist,v=>Math.sqrt(v/hist.reduce((sum,x)=>sum+x,0))));
}
function rankings(features){
  const dot=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0);
  return features.map((f,i)=>f.map((channel,k)=>features.map((g,j)=>[j,dot(channel,g[k])]).filter(([j])=>j!==i).sort((a,b)=>b[1]-a[1])));
}
const shots=["fjord","front","pearl","side","rear","evening","original","overcast","dusk","caliper","daylight","tide","dial","angle","west","detail","brake","orbit","dolly","walkthrough"], subject=["Car","Car","Car","Car","Car","Wheel","Wheel","Wheel","Wheel","Wheel","Wheel","Watch","Watch","Sunroom","Sunroom","Sunroom","Wheel","Watch","Wheel","Sunroom"], family=["A","A","A","B","C","D","D","D","D","D","D","E","F","G","G","H","I","E","D","G"];
const list=rankings(shots.map(s=>descriptors(blockMeans(fs.readFileSync('automotive/frames/'+s+'.jpg')))));
for(const [k,method] of ['color','edges'].entries())for(const omit of [false,true]){
  let count=0;
  list.forEach((entry,i)=>{
    const [j,score]=entry[k].find(([j])=>!omit||family[j]!==family[i]);
    count+=Number(subject[i]===subject[j]);
    console.log(shots[i],shots[j],score.toFixed(5));
  });
  console.log(method,omit?'other setups':'all setups',count,'/',shots.length);
}
