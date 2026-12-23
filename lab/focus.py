"""Train a small patch network and measure reconstruction error.
From the site root, run python lab/focus.py with Python 3.12, numpy 1.26.4,
opencv-python-headless 4.11.0.86, scikit-learn 1.6.1, scipy 1.15.2.
The browser evaluates the network on demand in a region around the pointer.
"""
import json
from pathlib import Path
import numpy as np
from sklearn.neural_network import MLPRegressor
from threadpoolctl import threadpool_limits
import cv2 as cv
root=Path(__file__).parent
def prepare(path):
    full=cv.imread(str(path))[:,:,::-1]
    if 'compare' in path:
        full=full[:len(full)//2]
    rgb=cv.resize(full,(640,360),interpolation=cv.INTER_AREA)
    low=cv.resize(rgb,(320,180),interpolation=cv.INTER_AREA)
    luminance=low.astype(float).mean(2)
    patches=np.lib.stride_tricks.sliding_window_view(np.pad(luminance,2,'edge'),(5,5)).reshape(-1,25)
    features=(patches-patches[:,12:13])/64
    target=(rgb.astype(float).mean(2).reshape(180,2,320,2).transpose(0,2,1,3).reshape(-1,4)-patches[:,12:13])/64
    return features,target,rgb,low
training=['assets/studies/sunroom.jpg']+['automotive/frames/'+s+'.jpg' for s in ('angle','west','fjord','tide','caliper','rear')]
xs,ys,*_=zip(*(prepare(p) for p in training))
model=MLPRegressor(hidden_layer_sizes=(20,),random_state=42,max_iter=60,batch_size=512,
                   alpha=.002,early_stopping=True,n_iter_no_change=5,tol=.0005)
with threadpool_limits(limits=1):
    model.fit(np.vstack(xs),np.vstack(ys))
print('epochs:',model.n_iter_)
x,y,truth,low=prepare('assets/video/npr-compare-poster.jpg')
weights={'w':[z.round(7).ravel().tolist() for z in model.coefs_],
         'b':[z.round(7).tolist() for z in model.intercepts_]}
(root/'network.json').write_text(json.dumps(weights,separators=(',',':'))+'\n')
low.tofile(root/'museum.rgb')
baseline=cv.resize(low,(640,360),interpolation=cv.INTER_LINEAR)
nn=model.predict(x).reshape(180,320,2,2).transpose(0,2,1,3).reshape(360,640)
pred=(np.repeat(np.repeat(low,2,axis=0),2,axis=1)+64*nn[:,:,None]).clip(0,255).round()
def psnr(a,b):
    return 10*np.log10(255**2/np.mean((a.astype(float)-b)**2))
Y,X=np.ogrid[:180,:320]
print('full neural:',psnr(truth,pred),'bilinear:',psnr(truth,baseline))
rows=['radius_px,neural_patches,full_psnr_db,center_psnr_db']
for radius in (0,48,96,160,400):
    region=(X-160)**2+(Y-90)**2 < (radius/2)**2
    mask=np.repeat(np.repeat(region,2,axis=0),2,axis=1)
    out=np.where(mask[:,:,None],pred,baseline)
    rows.append(f'{radius},{region.sum()},{psnr(truth,out):.3f},{psnr(truth[132:228,272:368],out[132:228,272:368]):.3f}')
print(rows)
(root/'focus.csv').write_text('\n'.join(rows)+'\n')
