"""Inspect Unreal package signatures and references, without claiming an editor render."""
import json,hashlib,re,sys
from pathlib import Path
def audit(root):
    content=root/'Content'/'Studies'
    entries=[]
    for f in sorted(content.glob('*/*')):
        if f.suffix not in ('.umap','.uasset'):continue
        b=f.read_bytes()
        assert b[:4]==bytes.fromhex('c1832a9e'),f
        assert not re.search(rb'(?i)SecurityToken=|@umn.edu|/Users/[^/]+/Desktop',b.replace(b'\0',b'')),f
        entries.append(dict(file=f.relative_to(root).as_posix(),bytes=len(b),sha256=hashlib.sha256(b).hexdigest()))
    maps=sorted(p.stem for p in (content/'Maps').glob('*.umap'))
    seq=sorted(p.stem for p in (content/'Sequences').glob('*.uasset'))
    assert len(maps)==8 and len(seq)==21
    for name in seq:
        assert name.split('_')[1] in maps
        assert b'MovieSceneCameraCutTrack' in (content/'Sequences'/(name+'.uasset')).read_bytes(),name
    studio=(content/'Maps'/'Studio.umap').read_bytes()
    cameras=set(re.findall(rb'PersistentLevel\.CineCameraActor_\d+',studio))
    lights=set(re.findall(rb'PersistentLevel\.RectLight_\d+',studio))
    assert (len(cameras),len(lights))==(6,5)
    assert b'/Game/Studies/Models/Studio' in studio
    return dict(engine='5.5.4',maps=maps,sequences=seq,studio_cameras=len(cameras),studio_rect_lights=len(lights),packages=entries)
if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    result=audit(root)
    if (root/'inventory.json').exists():assert result==json.loads((root/'inventory.json').read_text())
    print(len(result['packages']),'native packages verified')
