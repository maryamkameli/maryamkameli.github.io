(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  // Rows in display coordinates: height, contact centers, number read by the left die.
  const rows = {
    thigh: [
      [14,[13,52,91,130,169,208,246,285,324,363,402,441,480,519,558,597],8],
      [47,[41,79,117,154,192,230,267,305,343,381,418,456,494,531,569,604],8],
      [81,[32,68,105,141,178,214,251,287,324,360,397,433,470,506,543,579],8],
      [115,[58,94,129,164,200,235,270,306,341,376,412,447,482,518,553,587],8],
      [148,[50,84,118,152,187,221,255,289,323,357,391,426,460,494,528,562],8],
      [182,[76,109,142,175,208,240,273,306,339,372,405,438,471,504,537,570],8],
      [216,[69,100,132,164,196,227,259,291,322,354,386,418,449,481,513,545],8],
      [250,[93,124,154,185,215,246,276,307,338,368,398,429,460,490,521,551],8]
    ],
    calf: [
      [97,[11,29,53,76,100,123,147,170,217,241,264,288,311,335,358,382],8],
      [117,[17,41,64,88,111,135,158,182,229,252,276,299,323,346,370],8],
      [138,[29,53,76,100,123,147,170,217,241,264,288,311,335,358,376],7],
      [158,[41,64,88,111,135,158,182,229,252,276,299,323,346,370],7],
      [178,[53,76,100,123,147,170,217,241,264,288,311,335,358],6],
      [199,[41,64,88,111,135,158,182,229,252,276,299,323,346],7],
      [219,[53,76,100,123,147,170,217,241,264,288,311,335],6],
      [239,[64,88,111,135,158,182,229,252,276,299,323,345],6],
      [260,[76,100,123,147,170,217,241,264,288,311,335],5],
      [280,[111,135,158,182,229,252,276],4]
    ]
  };
  const sizes = {thigh:[620,376,97],calf:[399,288,109]};
  const points = {};
  for (const [part,layout] of Object.entries(rows)) {
    let left = 0, right = 64;
    points[part] = [];
    layout.forEach(([y,centers,count],row) => {
      centers.forEach((x,i) => {
        const chip = i<count ? 'U1' : 'U2';
        // The thigh is numbered across each row. The calf counts out from the gap.
        const number = part==='thigh' ? row*16+i+1 :
          (i<count ? left+count-i : right+i-count+1);
        points[part].push({number,chip,x,y});
      });
      left+=count;
      right+=centers.length-count;
    });
  }

  function contactMap() {
    let part = 'thigh', number = 9;
    const photo=byId('layout'), menu=byId('electrode'), dot=byId('spot');
    const buttons=document.querySelectorAll('[data-part]');
    const title=() => part==='thigh' ? 'Thigh' : 'Calf';
    for (let n=1;n<=128;n++) menu.add(new Option('E'+n, n));
    function select(n) {
      number=n;
      const p=points[part].find(pt=>pt.number===n);
      menu.value=n;
      byId('prev').disabled=n===1;
      byId('next').disabled=n===128;
      dot.setAttribute('transform','translate('+p.x+' '+p.y+') scale('+(part==='thigh'?1:.69)+')');
      for(const name of ['U1','U2']) byId(name).classList.toggle('selected',p.chip===name);
      byId('route').textContent=title()+' E'+number+' → '+p.chip;
    }
    function change(partName) {
      part=partName;
      const [width,height,holes]=sizes[part];
      for(const button of buttons) button.setAttribute('aria-pressed',button.dataset.part===part);
      byId('sheet').dataset.sleeve=part;
      photo.src='neuroremap/'+part+'.webp';
      photo.width=width*3;
      photo.height=height*3;
      photo.alt=title()+' sleeve, contact side. '+rows[part].length+' rows with 128 contacts in total.';
      byId('marker').setAttribute('viewBox','0 0 '+width+' '+height);
      byId('dimensions').textContent=title()+' · '+width+' × '+height+' mm';
      byId('count').textContent=rows[part].length+' rows of contacts · '+holes+' cutouts';
      select(number);
    }
    for(const button of buttons) button.addEventListener('click',()=>change(button.dataset.part));
    byId('prev').addEventListener('click',()=>select(number-1));
    byId('next').addEventListener('click',()=>select(number+1));
    menu.addEventListener('change',()=>select(Number(menu.value)));
    byId('sheet').addEventListener('click',e=>{
      const rect=photo.getBoundingClientRect();
      const [w,h]=sizes[part];
      const x=(e.clientX-rect.left)*w/rect.width, y=(e.clientY-rect.top)*h/rect.height;
      const distance=p=>Math.hypot(p.x-x,p.y-y);
      const nearest=points[part].reduce((a,b)=>distance(a)<distance(b)?a:b);
      if(distance(nearest)<w*.038) select(nearest.number);
    });
    change(part);
    byId('marker').removeAttribute('hidden');
    byId('map-tools').hidden=false;
    byId('how').hidden=false;
    byId('sheet').classList.add('active');
  }

  async function texture(part) {
    const source=new Image();
    source.src='neuroremap/'+part+'.webp';
    await source.decode();
    const canvas=document.createElement('canvas');
    canvas.width=source.naturalWidth;
    canvas.height=source.naturalHeight;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(source,0,0);
    return ctx.getImageData(0,0,canvas.width,canvas.height);
  }

  async function model() {
    const canvas=byId('surface'), ctx=canvas.getContext('2d',{alpha:false});
    const slider=byId('fold'), poster=byId('poster');
    if(!ctx || typeof drawSleeves!=='function') return;
    const textures=await Promise.all([texture('thigh'),texture('calf')]);
    let angle=0, grab=null, frame, timer;
    const images=new Map();
    function render(preview) {
      const width=preview?800:1600;
      if(!images.has(width)) images.set(width,ctx.createImageData(width,width*9/16));
      const image=images.get(width);
      if(canvas.width!==width) {
        canvas.width=width;
        canvas.height=image.height;
      }
      drawSleeves(image,textures,Number(slider.value)/100,angle*Math.PI/180);
      ctx.putImageData(image,0,0);
    }
    function update(turn) {
      angle=Math.max(-65,Math.min(65,Math.round(turn)));
      canvas.setAttribute('aria-valuenow',angle);
      canvas.setAttribute('aria-valuetext',angle+' degrees');
      slider.setAttribute('aria-valuetext',slider.value+' percent wrapped');
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      frame=requestAnimationFrame(()=>render(true));
      timer=setTimeout(()=>render(false),160);
    }
    slider.addEventListener('input',()=>update(angle));
    for (const [key,bend] of [['flat',0],['wrapped',100],['reset',70]]) {
      byId(key).addEventListener('click',()=>{slider.value=bend;update(0);});
    }
    canvas.addEventListener('keydown',e=>{
      const keys={ArrowLeft:angle-5,ArrowDown:angle-5,ArrowRight:angle+5,ArrowUp:angle+5,Home:-65,End:65};
      if(!Object.hasOwn(keys,e.key)) return;
      e.preventDefault();
      update(keys[e.key]);
    });
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0) return;
      grab={start:e.clientX,angle,id:e.pointerId};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      if(grab && e.pointerId===grab.id) update(grab.angle+180*(e.clientX-grab.start)/canvas.clientWidth);
    });
    canvas.addEventListener('lostpointercapture',()=>{grab=null;});
    render(false);
    canvas.hidden=false;
    poster.hidden=true;
    byId('fold-tools').hidden=false;
    byId('turn').hidden=false;
  }

  contactMap();
  // Retain the static illustration if the browser cannot decode the canvas textures.
  model().catch(()=>{byId('poster').hidden=false;byId('surface').hidden=true;});
})();
