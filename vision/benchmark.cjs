// Node 18+. Run node vision/benchmark.cjs <raw-or-gz-MNIST-test-images> <raw-or-gz-test-labels> > positions.csv
const fs=require("node:fs"), zlib=require("node:zlib"), {predict,move,recenter}=require("./digit-model.js");
function read(path,magic){
  let b=fs.readFileSync(path);
  if(b[0]===31 && b[1]===139)b=zlib.gunzipSync(b);
  if(b.readUInt32BE()!==magic || b.readUInt32BE(4)!==10000)throw Error("Expected MNIST test set");
  if(magic===2051 && (b.readUInt32BE(8)!==28||b.readUInt32BE(12)!==28))throw Error("Expected 28 by 28 pixels");
  return b.subarray(magic===2051?16:8);
}
const imgs=read(process.argv[2],2051), label=read(process.argv[3],2049);
console.log("test_index,true_digit,shift_px,prediction,recentered_prediction");
for(let dx of [0,4,-4,2,-2]){
  let n=0, corrected=0, verySure=0;
  for(let i=0;i<1000;i++){
    let x=move(imgs.subarray(784*i,784*(i+1)),dx);
    let first=predict(x),second=predict(recenter(x));
    n+=+(first.label===label[i]);corrected+=+(second.label===label[i]);
    verySure+=+(first.label!==label[i]&&first.prob>.99);
    console.log([i,label[i],dx,first.label,second.label].join(","));
  }
  console.error({dx,n,corrected,verySure});
}
