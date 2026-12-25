"""Follow the first 2.5 seconds of the published walkthrough. Run from the website root."""
import numpy as np
import cv2 as cv
from pathlib import Path
import json
cv.setNumThreads(1)
movie=cv.VideoCapture("automotive/frames/walkthrough.mp4")
frames=[movie.read()[1]]
movie.set(cv.CAP_PROP_POS_FRAMES,0)
previous = cv.cvtColor(frames[0],cv.COLOR_BGR2GRAY)
a=cv.goodFeaturesToTrack(previous,24000,.00008,4,blockSize=5).reshape(-1,2)
b=a.copy()
paths=[a.copy()]
for k in range(61):
    movie.grab()
    if not k or k%10: continue
    cur=cv.cvtColor(movie.retrieve()[1],cv.COLOR_BGR2GRAY)
    def step(img0,img1,x):
        loc,mask,_=cv.calcOpticalFlowPyrLK(img0,img1,x,None,winSize=(17,17),maxLevel=3)
        return loc,mask[:,0].astype(bool)
    c,check=step(previous,cur,b)
    d,reverse=step(cur,previous,c)
    ok=check & reverse & (np.linalg.norm(d-b,axis=1)<1) & (c[:,0]>1) & (c[:,1]>1) & (c[:,0]<1919) & (c[:,1]<1079)
    paths=[x[ok] for x in paths]+[c[ok]]
    previous,a,b=cur,a[ok],c[ok]

# Retain at most one trajectory per source cell, so textured regions cannot dominate.
cells=(a[:,0]//33+59*(a[:,1]//33)).astype(int)
ix=np.unique(cells,return_index=True)[1]
traces=np.stack(paths,axis=1)[ix]
print(len(a),len(traces),movie.get(cv.CAP_PROP_FPS))
Path('vision/paths.json').write_text(json.dumps(np.rint(traces).astype(int).tolist(),separators=(',',':')))
