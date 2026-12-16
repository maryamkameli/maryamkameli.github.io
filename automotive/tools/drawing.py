"""Axonometric technical diagram using the same profiles as rotor.py."""
import math,re,sys
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'cad'))
from rotor import array,circle
bolts=array(10,3.5,87)
profiles=[circle(95)+circle(35)+array(5,7.5,57.15)+bolts+array(5,10,68,math.pi/5),
          circle(166)+circle(79)+bolts+''.join(array(30,2.75,110+j*11,j*.036) for j in range(5))]
def outline(profile):
    result=''
    for a,b,c,d in re.findall(r'center ([-.\d]+) ([-.\d]+)\)\(end ([-.\d]+) ([-.\d]+)',profile):
        x,y,r=float(a),float(b),float(c)-float(a)
        result+=f'M{x-r:.3f} {y:.3f}a{r:g} {r:g} 0 1 0 {2*r:g} 0a{r:g} {r:g} 0 1 0 {-2*r:g} 0Z'
    return result
for exploded in (True,False):
    side=875 if exploded else 650
    hub=330 if exploded else 639
    svg=['''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1320" height="720" viewBox="0 0 1320 720">
    <title>Brake rotor assembly • axonometric drawing</title>
    <defs>
    <linearGradient id="steel" x2=".85" y2="1"><stop stop-color="#708797"/><stop offset=".24" stop-color="#ecf3f4"/><stop offset=".53" stop-color="#91a3ad"/><stop offset=".83" stop-color="#d6e1e4"/><stop offset="1" stop-color="#768a95"/></linearGradient>
    <linearGradient id="hub" x2="1" y2=".7"><stop stop-color="#894832"/><stop offset=".37" stop-color="#fdba85"/><stop offset=".75" stop-color="#c87042"/><stop offset="1" stop-color="#f3b586"/></linearGradient>
    <radialGradient id="field"><stop stop-color="#203343"/><stop offset="1" stop-color="#0d1722"/></radialGradient>
    <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="#a3c5dc" opacity=".08"/></pattern>''']
    for i,p in enumerate(profiles):
        svg.append(f'<path id="p{i}" fill-rule="evenodd" d="{outline(p)}"/>')
    svg.append('''</defs><rect width="1320" height="720" fill="url(#field)"/><rect width="1320" height="720" fill="url(#grid)"/>
    <g stroke="#96b4c7" stroke-width="1" stroke-dasharray="10 9" fill="none"><path d="M65 360H1255"/></g>''')
    if exploded:
        for i in range(10):
            x=87*math.cos(i*math.pi/5)*1.43
            y=360+87*math.sin(i*math.pi/5)*1.94
            svg.append(f'<path d="M{hub+x} {y}h{side-hub}" stroke="#fbb482" stroke-dasharray="6 8" opacity=".58"/>')
    for i,x,dim,fill,shadow in [(0,hub,12,'hub','#75432f'),(1,side,8,'steel','#364957')]:
        svg.append(f'<g transform="translate({x} 360) scale(1.43 1.94)">')
        for j in range(dim,0,-1):
            svg.append(f'<use xlink:href="#p{i}" x="{-j*.92}" fill="{shadow}" stroke="#18212c" stroke-width=".14"/>')
        svg.append(f'<use xlink:href="#p{i}" fill="url(#{fill})" stroke="#eef4f8" stroke-width=".29"/>')
        svg.append('</g>')
    if exploded:
        svg.append('''<g font-family="Arial,sans-serif" font-size="20" fill="#e0ebf1" letter-spacing="2"><text x="62" y="113">01  /  CARRIER</text><text x="1080" y="610">02  /  RING</text></g>
        <path d="M63 133H248L302 204M1026 513L1080 573H1258" stroke="#e0ebf1" fill="none"/><circle fill="#fff" cx="302" cy="204" r="4"/><circle fill="#fff" cx="1026" cy="513" r="4"/>''')
    svg.append('</svg>')
    (base/('exploded.svg' if exploded else 'assembled.svg')).write_text(''.join(svg))
