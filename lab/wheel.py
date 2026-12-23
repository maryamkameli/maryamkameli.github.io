"""Studio path tracing on the 83,088 triangles of arc-pace/wheel.glb.

From the site root, run python lab/wheel.py (Mitsuba 3.7.1, NumPy, Python 3.12).
Measurements use linear RGB before the display transform and JPEG encoding.
"""
from pathlib import Path
import json,struct,sys
import numpy as np
import mitsuba as mi
mi.set_variant('scalar_rgb')
root=Path(__file__).parent
T=mi.ScalarTransform4f
preview='--preview' in sys.argv
width=432 if preview else 864
with open('arc-pace/wheel.glb','rb') as f:
    f.seek(12)
    n,tag=struct.unpack('<II',f.read(8))
    spec=json.loads(f.read(n))
    f.read(8)
    binary=f.read()

def array(i):
    a=spec['accessors'][i]
    v=spec['bufferViews'][a['bufferView']]
    t={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]
    return np.frombuffer(binary,t,a['count']*(3 if a['type']=='VEC3' else 1),
                         v.get('byteOffset',0)+a.get('byteOffset',0))

def diffuse(rgb):
    return {'type':'diffuse','reflectance':{'type':'rgb','value':rgb}}
def metal(rgb,alpha):
    return {'type':'roughconductor','material':'none','distribution':'ggx','alpha':alpha,
            'specular_reflectance':{'type':'rgb','value':rgb}}
materials=[diffuse([.019,.018,.017]),metal([.21,.215,.22],.176),metal([.80,.79,.75],.065),
           diffuse([.47,.036,.014]),metal([.46,.43,.40],.23),metal([.1,.095,.081],.25),
           metal([.14,.14,.14],.09),diffuse([.8,.77,.65]),metal([.63,.6,.55],.16)]
scene={'type':'scene','integrator':{'type':'path','max_depth':6},
       'camera':{'type':'perspective','fov':33,'fov_axis':'x',
          'to_world':T.look_at(origin=[.97,.52,1.75],target=[0,0,0],up=[0,1,0]),
          'sampler':{'type':'independent'},
          'film':{'type':'hdrfilm','width':width,'height':width*2//3,'filter':{'type':'box'}}},
       'ambient':{'type':'constant','radiance':{'type':'rgb','value':[.042,.035,.03]}},
       'floor':{'type':'rectangle','to_world':T.translate([0,-.3255,0])@T.rotate([1,0,0],-90)@T.scale(150),
                'bsdf':diffuse([.058,.051,.045])}}
def softbox(key,pos,siz,light):
    scene[key]={'type':'rectangle','to_world':T.look_at(origin=pos,target=[0,0,0],up=[0,1,0])@T.scale([*siz,1]),
                'emitter':{'type':'area','radiance':{'type':'rgb','value':light}}}
softbox('strip',[-.79,.49,.76],[.14,.67],[15,13,10])
softbox('rim',[.39,.84,-.57],[.65,.06],[17,19,22])
softbox('key',[.22,1.17,.5],[.75,.31],[7,7,7])
softbox('fill',[1.2,.22,.16],[.18,.56],[4.5,4.5,4.5])
count=0
for i,p in enumerate(spec['meshes'][0]['primitives']):
    position=array(p['attributes']['POSITION'])
    normal=array(p['attributes']['NORMAL'])
    triangles=array(p['indices']).astype('uint32')
    props=mi.Properties()
    props['bsdf']=mi.load_dict(materials[p['material']])
    shape=mi.Mesh('part'+str(i),len(position)//3,len(triangles)//3,props,True,False)
    params=mi.traverse(shape)
    params['vertex_positions']=position.copy()
    params['vertex_normals']=normal.copy()
    params['faces']=triangles
    params.update()
    scene['part'+str(i)]=shape
    count+=len(triangles)//3
assert count==83088
scene=mi.load_dict(scene)
def render(spp,seed):
    print('Rendering',spp,flush=True)
    img=np.array(mi.render(scene,spp=spp,seed=seed),dtype=float)
    assert np.all(np.isfinite(img))
    mapped=img/(img+.65)
    mi.Bitmap(mapped.astype('float32')).convert(mi.Bitmap.PixelFormat.RGB,mi.Struct.Type.UInt8,True).write(
        str(root/('preview.jpg' if preview else 'wheel-'+str(spp)+'.jpg')),quality=95)
    return img
if preview:
    render(3,27)
else:
    samples=[(s,render(s,42)) for s in (1,8,32)]
    ref=render(128,2026)
    rows=['samples_per_pixel,linear_rgb_rmse_vs_128']
    for s,x in samples:
        rows.append(f'{s},{np.sqrt(np.mean((x-ref)**2)):.7f}')
    (root/'wheel.csv').write_text('\n'.join(rows)+'\n')
