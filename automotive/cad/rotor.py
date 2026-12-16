"""Generate circular B-rep profiles in KiCad, assemble and round-trip via Open CASCADE."""
import math, os, shutil, subprocess, tempfile
from pack import pack
from pathlib import Path
K=os.environ.get('KICAD_CLI') or shutil.which('kicad-cli') or '/Applications/KiCad/KiCad.app/Contents/MacOS/kicad-cli'
out=Path(__file__).resolve().parent
def circle(r,pcd=0,a=0):
    x,y=pcd*math.cos(a),pcd*math.sin(a)
    return f'(gr_circle (center {x:.7f} {y:.7f})(end {x+r:.7f} {y:.7f})(stroke (width 0.05)(type default))(fill none)(layer "Edge.Cuts"))'
def array(n,r,pcd,phase=0):
    return '\n'.join(circle(r,pcd,phase+2*math.pi*i/n) for i in range(n))
def part(name,t,profile,components=(),fmt='step'):
    s=f'''(kicad_pcb (version 20240108)(generator "pcbnew")
    (general (thickness {t+0.07}))(paper "A3")
    (layers (0 "F.Cu" signal)(31 "B.Cu" signal)(44 "Edge.Cuts" user "Edge.Cuts"))
    (setup (pad_to_mask_clearance 0))
    {profile}
    '''
    for i,(f,z) in enumerate(components):
        s+=f'''(footprint "Mechanical:{f}" (layer "F.Cu")(at 0 0)
        (property "Reference" "M{i+1}" (at 0 0 0)(layer "F.SilkS"))
        (property "Value" "{f}" (at 0 1 0)(layer "F.Fab"))
        (model "{Path(f+'.step').resolve().as_posix()}" (offset (xyz 0 0 {z}))(scale (xyz 1 1 1))(rotate (xyz 0 0 0))))'''
    file=Path(name+'.kicad_pcb')
    file.write_text(s+')')
    cmd=[K,'pcb','export',fmt,'--force','--user-origin','0x0mm','--output',name+'.'+fmt]

    p=subprocess.run(cmd+[str(file)],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)

    if p.returncode or not Path(name+'.'+fmt).exists(): raise RuntimeError(p.stdout)
    return Path(name+'.'+fmt)
def main():
    with tempfile.TemporaryDirectory() as tmp:
        os.chdir(tmp)
        # Coincident hole centres across components. All profiles in mm.
        bolts=array(10,3.5,87)
        carrier=circle(95)+circle(35)+array(5,7.5,57.15)+bolts+array(5,10,68,math.pi/5)
        part('Carrier',12,carrier)
        part('Ring',8,circle(166)+circle(79)+bolts+''.join(array(30,2.75,110+j*11,j*.036) for j in range(5)))
        p=part('Rotor',12,carrier,[('Ring',-0.085)])
        data=p.read_text(errors='replace')
        info={k:data.count(k+'(') for k in ['MANIFOLD_SOLID_BREP','CYLINDRICAL_SURFACE','NEXT_ASSEMBLY_USAGE_OCCURRENCE','FACETED_BREP']}
        print(info)
        assert info['MANIFOLD_SOLID_BREP']==2 and info['NEXT_ASSEMBLY_USAGE_OCCURRENCE']>=2 and info['CYLINDRICAL_SURFACE']>=180 and not info['FACETED_BREP']
        for name in ('Ring','Carrier','Rotor'):
            d=Path(name+'.step').read_text()
            d=d.replace(str(Path.cwd()),'.')
            (out/(name+'.step')).write_text(d)
        glb=part('Check',1.6,circle(0.5),[('Rotor',0)],'glb').read_bytes()
        (out/'Rotor.glb').write_bytes(pack(glb))
if __name__=='__main__':main()
