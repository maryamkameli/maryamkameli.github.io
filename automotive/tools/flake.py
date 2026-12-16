"""Seamless sparse flake coverage map for a mipmapped linear mask."""
import numpy as np
from pathlib import Path
from PIL import Image
rng=np.random.default_rng(3508)
src=(rng.random((2048,2048))>.945)*rng.uniform(.3,1.,(2048,2048))
f=.7*src+.16*np.roll(src,1,axis=1)+.14*np.roll(src,-1,axis=0)
Image.fromarray(np.uint8(255*f)).convert('RGB').save(Path(__file__).resolve().parents[1]/'Flake.png',optimize=True)
