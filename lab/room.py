"""Triangulate scene features from the published Unreal walkthrough.
From the site root, run python lab/room.py (numpy, opencv-python-headless==4.11.0.86).
"""
from pathlib import Path
import cv2 as cv
import numpy as np
import json
cv.setNumThreads(1)
cv.setRNGSeed(42)
out = Path(__file__).parent
movie = cv.VideoCapture('automotive/frames/walkthrough.mp4')
frames = []
for frame in (0,240,479):
    movie.set(cv.CAP_PROP_POS_FRAMES, frame)
    ok, im = movie.read()
    assert ok and im.shape[:2] == (1080,1920)
    frames.append(im)

# Positions in cm and the fixed optical axis from automotive/Scripts/build_levels.py.
def unit(v):
    return v / np.linalg.norm(v)
start, end = np.array([123.,300.,160.]), np.array([-32.,48.,160.])
fwd = unit(np.array([-60.,-190.,135.])-start)
right = unit(np.cross([0,0,1], fwd))
R = np.stack([right, np.cross(right, fwd), fwd])
K = np.array([[1280.,0,960],[0,1280.,540],[0,0,1]])
def projection(c):
    return K @ np.c_[R,-R@c]
def project(X,center):
    points = (X-center)@R.T@K.T
    return points[:,:2]/points[:,2:]
sift = cv.SIFT_create(nfeatures=16000,contrastThreshold=0.016)
features = [sift.detectAndCompute(cv.cvtColor(f,cv.COLOR_BGR2GRAY),None) for f in frames]
def pairs(i,j):
    a,b=features[i][1],features[j][1]
    bf=cv.BFMatcher()
    def one(x,y):
        return {m.queryIdx:m.trainIdx for m,n in bf.knnMatch(x,y,k=2) if m.distance < .78*n.distance}
    f,r=one(a,b),one(b,a)
    return {u:v for u,v in f.items() if r.get(v)==u}
def uv(i, ids):
    return np.array([features[i][0][k].pt for k in ids],dtype=float)
ends = pairs(0,2)
p,q = uv(0,ends),uv(2,ends.values())
hom = cv.triangulatePoints(projection(start),projection(end),p.T,q.T).T
X = hom[:,:3]/hom[:,3:]
err = np.maximum(np.linalg.norm(project(X,start)-p,axis=1),np.linalg.norm(project(X,end)-q,axis=1))
valid = ((X-end)@fwd>10)&((X-start)@fwd < 1300)&(err < 2.)
# The middle view is used to evaluate tracks, never to estimate the 3D coordinates.
first, last = pairs(0,1),pairs(2,1)
tracks = [(i,first[a]) for i,(a,b) in enumerate(ends.items())
          if valid[i] and a in first and first[a]==last.get(b)]
ids,refs = zip(*tracks)
target = uv(1,refs)
pred = project(X[list(ids)],(start+end)*.5)
e = np.linalg.norm(pred-target,axis=1)
print('matches, retained, checked',len(ends),valid.sum(),len(e))
print('middle reprojection median, p90 (px)',np.percentile(e,[50,90]))
print('scene extents (cm)', np.percentile(X[valid],[5,50,95],axis=0))
bgr = frames[0][p[valid,1].astype(int),p[valid,0].astype(int)]
data = np.column_stack((X[valid].round(1),bgr[:,::-1]))
np.savetxt(out/'cloud.csv',data,fmt=['%.1f']*3+['%d']*3,delimiter=',',header='x_cm,y_cm,z_cm,r,g,b',comments='')
np.savetxt(out/'residuals.csv',np.c_[target,pred,e],fmt='%.3f',delimiter=',',
           header='observed_u,observed_v,projected_u,projected_v,error_px',comments='')

# Separate, denser visualization. Track points in short steps to cover more surfaces.
# It is not used for the three-view measurements above.
movie.set(cv.CAP_PROP_POS_FRAMES,0)
previous = cv.cvtColor(frames[0],cv.COLOR_BGR2GRAY)
a=cv.goodFeaturesToTrack(previous,24000,.00008,4,blockSize=5).reshape(-1,2)
b=a.copy()
for k in range(480):
    movie.grab()
    if not k or (k%10 and k!=479): continue
    cur=cv.cvtColor(movie.retrieve()[1],cv.COLOR_BGR2GRAY)
    def step(img0,img1,x):
        loc,mask,_=cv.calcOpticalFlowPyrLK(img0,img1,x,None,winSize=(17,17),maxLevel=3)
        return loc,mask[:,0].astype(bool)
    c,check=step(previous,cur,b)
    d,reverse=step(cur,previous,c)
    ok=check & reverse & (np.linalg.norm(d-b,axis=1)<1) & (c[:,0]>1) & (c[:,1]>1) & (c[:,0]<1919) & (c[:,1]<1079)
    previous,a,b=cur,a[ok],c[ok]
hom = cv.triangulatePoints(projection(start),projection(end),a.T,b.T).T
X=hom[:,:3]/hom[:,3:]
ok=(np.linalg.norm(project(X,end)-b,axis=1)<2)&((X-end)@fwd>10)&((X-start)@fwd<1300)
rgb=frames[0][a[ok,1].astype(int),a[ok,0].astype(int)][:,::-1]
print('tracked',len(a),'kept',ok.sum())
np.savetxt(out/'tracks.csv',np.c_[X[ok],rgb],fmt=['%.1f']*3+['%d']*3,delimiter=',',header='x_cm,y_cm,z_cm,r,g,b',comments='')
