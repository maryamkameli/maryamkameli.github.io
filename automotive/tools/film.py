"""Validate a complete MRQ export and assemble a Rec.709 delivery copy."""
from pathlib import Path
import argparse,subprocess,json
from PIL import Image
def encode(root):
    root=Path(root)
    for name in ['Front','Side','Rear','Caliper','Evening','Daylight','Original','Turntable']:
        movie=name=='Turntable'
        count=576 if movie else 1
        files=sorted((root/name).glob('*.png'))
        if len(files)!=count:raise ValueError(f'{name} requires {count} frames, found {len(files)}')
        for i,f in enumerate(files):
            if f.name!=f'{name}_{i:04d}.png':raise ValueError(f)
            with Image.open(f) as im:
                if im.size!=((1920,1080) if movie else (3840,2160)):raise ValueError(f)
                im.verify()
    target=root/'Turntable.mp4'
    subprocess.run(['ffmpeg','-n','-framerate','24','-i',str(root/'Turntable'/'Turntable_%04d.png'),'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-crf','16','-preset','slow','-colorspace','bt709','-color_primaries','bt709','-color_trc','iec61966-2-1','-movflags','+faststart',str(target)],check=True)
    x=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(target)]))['streams'][0]
    if (int(x['nb_frames']),float(x['duration']))!=(576,24):raise ValueError(x)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('renders',type=Path)
    encode(p.parse_args().renders)
