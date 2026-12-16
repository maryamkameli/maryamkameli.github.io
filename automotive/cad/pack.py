"""Merge per-face Open CASCADE primitives without changing triangle positions or normals."""
import struct, json
from pathlib import Path
import numpy as np

def pack(blob):
    size=struct.unpack_from('<I',blob,12)[0]
    src=json.loads(blob[20:20+size])
    buf=memoryview(blob)[28+size:]
    def read(i):
        acc=src['accessors'][i]
        view=src['bufferViews'][acc['bufferView']]
        dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[acc['componentType']]
        arr=np.frombuffer(buf,dtype=dt,count=acc['count']*(3 if acc['type']=='VEC3' else 1),offset=view.get('byteOffset',0)+acc.get('byteOffset',0))
        return arr.reshape(-1,3) if acc['type']=='VEC3' else arr
    binary=bytearray()
    doc={'asset':{'version':'2.0','generator':'Rotor assembly'},'scene':0,'scenes':[{'nodes':[0,1]}],'nodes':[],'meshes':[],'bufferViews':[],'accessors':[],'materials':[]}
    def emit(a,idx=False):
        while len(binary)%4:binary.append(0)
        n=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(binary),byteLength=a.nbytes,target=34963 if idx else 34962))
        doc['accessors'].append(dict(bufferView=n,componentType=5123 if idx else 5126,count=len(a),type='SCALAR' if idx else 'VEC3',min=np.atleast_1d(a.min(axis=0)).tolist(),max=np.atleast_1d(a.max(axis=0)).tolist()))
        binary.extend(a.tobytes())
        return n
    count=tris=0
    for i,(label,name,y,color) in enumerate([('Ring_PCB','Friction ring',.012,[.44,.45,.48,1]),('Rotor_PCB','Carrier',0,[.11,.13,.15,1])]):
        mesh=next(m for m in src['meshes'] if m['name']==label)
        chunks=[]
        for p in mesh['primitives']:
            q=p['attributes']
            chunks.append(np.column_stack([read(q['POSITION']),read(q['NORMAL'])])[read(p['indices'])])
            count+=1
        raw=np.vstack(chunks)
        v,idx=np.unique(raw,axis=0,return_inverse=True)
        idx=idx.ravel()
        assert len(v)<65536 and len(idx)%3==0 and np.array_equal(v[idx],raw)
        tris+=len(idx)//3
        doc['nodes'].append(dict(mesh=i,translation=[0,y,0],name=name))
        doc['materials'].append(dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=color,metallicFactor=.91,roughnessFactor=.36)))
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=dict(POSITION=emit(v[:,:3]),NORMAL=emit(v[:,3:])),indices=emit(idx.astype('<u2'),True),material=i)]))
    binary.extend(b'\0'*(-len(binary)%4))
    doc['buffers']=[dict(byteLength=len(binary))]
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    result=struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(binary),len(js),b'JSON')+js+struct.pack('<I4s',len(binary),b'BIN\0')+binary
    print(count,'primitives to 2,',tris,'triangles preserved')
    return result
