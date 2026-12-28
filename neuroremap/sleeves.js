// A tapered sheet swept around a vertical axis. The contact face is on the inside.
// Software rendering keeps the figure usable on browsers without a WebGL context.
function drawSleeves(image, textures, bend, rotation) {
  const {width, height, data} = image;
  const depth = new Float32Array(width * height).fill(-Infinity);
  const {sin, cos, abs, exp, min, max, ceil} = Math;
  const clamp = n => min(1, max(0, n));
  const bell = n => exp(-n*n);
  const models = [];

  function sleeve(texture, thigh) {
    const w = thigh ? 620 : 399, h = thigh ? 376 : 288;
    const first = thigh ? 0 : 73, last = thigh ? 276 : 288;
    const yaw = rotation + (thigh ? -.44 : .54)*bend;
    const roll = (thigh ? -.16 : .12)*bend;
    const pitch = (thigh ? .51 : .39)*bend;
    const angle = bend*5.92, cols = 144;
    const vertices = [], triangles = [];
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;

    function vertex(t, y, back) {
      const span = w - (thigh ? 134 : 129)*clamp((y-first)/(last-first));
      const u = span*t;
      const a = angle*t;
      const x = angle ? span*sin(a)/angle : u;
      const z = angle ? span*(1-cos(a))/angle : 0;
      const xx = x*cos(yaw)+z*sin(yaw), zz = z*cos(yaw)-x*sin(yaw);
      const yy = (y-h/2)*cos(pitch)+zz*sin(pitch);
      const X = xx*cos(roll)-yy*sin(roll), Y = xx*sin(roll)+yy*cos(roll);
      const Z = zz*cos(pitch)-(y-h/2)*sin(pitch);
      left=min(left,X);right=max(right,X);top=min(top,Y);bottom=max(bottom,Y);
      const normal = yaw-a + (back ? Math.PI : 0);
      const light = max(0, cos(normal+.72));
      const gradient = clamp(y/h);
      const shade = .54 + .42*light + .12*(1-gradient) - (back ? 0 : .19*bend*gradient);
      const gloss = 60*bell((sin(normal)+.58)*6) + 36*bell((sin(normal)-.79)*11)
                  + 38*bell((sin(normal)+.51)*28) + 54*(1-abs(cos(normal)))**4;
      const v = {x:X,y:Y,z:Z,u:u/w+.5,v:y/h,shade,gloss};
      vertices.push(v);
      return v;
    }

    for (const [start, end, tail] of [[first,last,false],thigh?[last,h,true]:[0,first,true]]) {
      const count = tail ? 12 : cols;
      const reach = tail ? 26/(thigh ? w-134 : w) : .5;
      for (let i=0;i<count;i++) {
        const t = reach*(2*i/count-1), next = t+reach*2/count;
        const back = cos(yaw-angle*(t+next)/2)<0;
        const a=vertex(t,start,back), b=vertex(next,start,back);
        const c=vertex(t,end,back), d=vertex(next,end,back);
        triangles.push([a,b,c,back],[b,d,c,back]);
      }
    }
    models.push({texture,vertices,triangles,left,right,top,bottom,w:right-left,h:bottom-top});
  }
  sleeve(textures[0],true);
  sleeve(textures[1],false);

  const gap=width*.055;
  const scale=min((width*.91-gap)/(models[0].w+models[1].w),
                  height*.855/max(models[0].h,models[1].h));
  let cursor=(width-gap-(models[0].w+models[1].w)*scale)/2;
  for (const m of models) {
    const base=height*.504 - m.h*scale/2;
    m.x=cursor+m.w*scale/2;
    m.y=base+m.h*scale;
    for (const v of m.vertices) {
      v.x=cursor+(v.x-m.left)*scale;
      v.y=base+(v.y-m.top)*scale;
    }
    cursor+=m.w*scale+gap;
  }

  // Cool paper backdrop and two soft studio shadows.
  for (let y=0;y<height;y++) {
    const f=y/height;
    const shadows=models.map(m=>bell((y-m.y-height*.018)/(height*.054)));
    for (let x=0;x<width;x++) {
      const i=(y*width+x)*4;
      const shadow=shadows[0]*bell((x-models[0].x)/(models[0].w*scale*.40))
                  +shadows[1]*bell((x-models[1].x)/(models[1].w*scale*.40));
      const fill=10*f-15*(x/width-.15)**2;
      data[i]=228+fill-59*shadow; data[i+1]=236+fill-51*shadow;
      data[i+2]=244+fill-43*shadow; data[i+3]=255;
    }
  }

  function paint({data:tex,width:tw,height:th},a,b,c,back) {
    const bx=b.x-a.x, by=b.y-a.y, cx=c.x-a.x, cy=c.y-a.y;
    const det=bx*cy-by*cx;
    if(abs(det)<.001) return;
    const x0=max(0,ceil(min(a.x,b.x,c.x))), x1=min(width,ceil(max(a.x,b.x,c.x)));
    const y0=max(0,ceil(min(a.y,b.y,c.y))), y1=min(height,ceil(max(a.y,b.y,c.y)));
    for(let y=y0;y<y1;y++) {
      let p=((x0-a.x)*cy-(y-a.y)*cx)/det, q=((y-a.y)*bx-(x0-a.x)*by)/det;
      for(let x=x0;x<x1;x++,p+=cy/det,q-=by/det) {
        const r=1-p-q;
        if(p<-.00001 || q<-.00001 || r<-.00001) continue;
        const z=a.z*r+b.z*p+c.z*q, index=y*width+x;
        if(z<depth[index]) continue;
        const u=(a.u*r+b.u*p+c.u*q)*tw, v=(a.v*r+b.v*p+c.v*q)*th;
        const j=((v|0)*tw+(u|0))*4;
        if(tex[j+3]<112 || u<0 || u>=tw || v>=th) continue;
        depth[index]=z;
        const i=index*4;
        const light=a.shade*r+b.shade*p+c.shade*q;
        const spec=a.gloss*r+b.gloss*p+c.gloss*q;
        let R=tex[j], G=tex[j+1], B=tex[j+2];
        if(back) {
          // Through the backing film the pads look like dull copper islands.
          R=184+R*.18; G=60+G*.38; B=9+B*.24;
        }
        data[i]=R*light+spec+11;
        data[i+1]=G*light+spec*.91+3;
        data[i+2]=B*light+spec*.80+1;
      }
    }
  }
  for(const model of models) for (const tri of model.triangles) paint(model.texture,...tri);
}
