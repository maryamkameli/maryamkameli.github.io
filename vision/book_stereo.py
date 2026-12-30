"""Refine the bookshelf from three calibrated photos and fitted spine planes.

Run from a new output directory with Python 3.12, NumPy 2, OpenCV 4 and SciPy.
Place an sgm shared library in the output directory before running. Example
for a checkout at $SITE on macOS (on Linux use -shared -fPIC for -dynamiclib):

    clang++ -std=c++17 -O3 -ffast-math -dynamiclib "$SITE/vision/sgm.cpp" -o sgm.dylib
    python3 "$SITE/vision/book_stereo.py"

Inputs are the three public bay crops and shelf-data.js beside this script.
Everything is expressed in units of the camera 2 to camera 3 baseline. Pixel
coverage is evaluated using the union of the 25 hand-traced spine masks.
This is a reconstruction with plane priors. It is not a ground-truth depth test.

Outputs in the working directory include three depth estimates, the merged
xyz/rgb samples, book-points.bin for the viewer, offsets.json and the count.
The latter two belong in shelf-data.js as offsets and data.count.
"""
from pathlib import Path
import cv2 as cv
import numpy as np
import ctypes as ct
import json, time, gzip
from scipy.spatial import cKDTree
cv.setNumThreads(3)
root=Path(__file__).resolve().parent
K=np.array([[725.8704154,0,485.14439],[0,725.8704154,391.4288037],[0,0,1.]])
dist=np.array([.0629039,-.0781404,0.,0.,0.])
source=(root/'shelf-data.js').read_text(encoding='utf-8')
data,_=json.JSONDecoder().raw_decode(source.split("const data=",1)[1])
B,O=np.array(data['B']),np.array(data['O'])
crops=[(0,161,916,380),(0,208,800,350),(347,200,653,366)]
cal=[
[.992485217,-.023254251,.120134646,.028480471,.998712836,-.041970638,-.119004018,.045076729,.991870018,-.025915113,-.032258052,-.243344155],
[1,0,0,0,1,0,0,0,1,0,0,0],
[.998638536,-.011516722,.050876707,.012336328,.99979867,-.015825112,-.050684211,.016431198,.998579554,.998055293,-.003229336,-.062251139]]
M=[np.reshape(p[:9],(3,3)) for p in cal]
S=[(r@B,r@O+p[9:]) for r,p in zip(M,cal)]
photos=[]; clean=[]; dirs=[]; orig=[]; labels=[]; priors=[]
for i,(l,t,w,h) in enumerate(crops):
    im=cv.imread(str(root/f'bay-{i+1}.png'))[t:t+h,l:l+w]
    photos.append(im)
    gray=cv.cvtColor(im,cv.COLOR_BGR2GRAY).astype('f')
    a=cv.GaussianBlur(gray,(13,13),2.0)
    deviation=np.sqrt(cv.blur((gray-a)**2,(7,7))+12.)
    lab=cv.cvtColor(im,cv.COLOR_BGR2LAB).astype('f')
    clean.append(np.dstack([(gray-a)/deviation,gray*.012,lab[:,:,1]*.032,lab[:,:,2]*.032]))
    v,u=np.indices((h,w))
    uv=np.dstack((u+l,v+t))
    und=cv.undistortPoints(uv.astype('d').reshape(-1,1,2),K,dist).reshape(h,w,2)
    R,T=S[i]
    o=-T@R
    d=np.dstack((und,np.ones((h,w))))@R
    d/=d[:,:,2:]
    dirs.append(d.astype('f'))
    orig.append((o-d*o[2]).astype('f'))
    front=np.full((h,w),-1.2,'f'); ids=np.zeros((h,w),'u1')
    for j,b in enumerate(data['books']):
        uv=b['uv'] if i==0 else b['transfers'][str(i+1)][1]
        mask=np.zeros_like(ids)
        cv.fillConvexPoly(mask,np.rint(np.array(uv)-[l,t]).astype('i'),1)
        z,dx,dy=b['final']; x0,y0=b['x0'][:2]
        q=orig[i]; r=dirs[i]
        zref=(z+dx*(q[:,:,0]-x0)+dy*(q[:,:,1]-y0))/(1-dx*r[:,:,0]-dy*r[:,:,1])
        sel=(mask==1)&(zref>front)
        front[sel]=zref[sel];ids[sel]=j+1
    priors.append(front);labels.append(ids)

def project(x,i):
    R,T=S[i]
    uv=cv.projectPoints(x.astype('d').reshape(-1,3),R,T,K,dist)[0].reshape((*x.shape[:-1],2))
    return uv-np.array(crops[i][:2])

def estimate(i):
    now=time.time()
    ref=clean[i];h,w=ref.shape[:2]
    a,b=[j for j in range(3) if j!=i]
    grid=np.arange(-.7425,.086,.00375,dtype='f')
    vol=np.empty((len(grid),h,w),'f')
    proj=[]
    for j in (a,b):
        R,T=S[j]
        A=orig[i]@R.T+T;D=dirs[i]@R.T
        proj.append((np.ascontiguousarray(A.transpose(2,0,1),'f'),np.ascontiguousarray(D.transpose(2,0,1),'f')))
    front=priors[i]
    def cost(j,pack,z):
        A,D=pack
        x,y,d=A+D*z
        x/=d;y/=d
        rr=x*x+y*y
        f=725.8704154*(1.+rr*(.0629039-rr*.0781404))
        l,t,W,H=crops[j]
        x=x*f+np.float32(485.14439-l);y=y*f+np.float32(391.4288037-t)
        other=cv.remap(clean[j],x,y,cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
        d=cv.absdiff(ref,other)
        patch=.48*cv.min(d[:,:,0],.98)+.37*cv.min(d[:,:,1],.8)+.22*cv.min(d[:,:,2]+d[:,:,3],.72)
        c=cv.blur(patch,(5,5))*.6+cv.blur(patch,(9,9))*.4
        c[(x<2)|(x>=W-2)|(y<2)|(y>=H-2)]=.85
        return c
    for k,z in enumerate(grid):
        c1=cost(a,proj[0],z);c2=cost(b,proj[1],z)
        # A second visible camera contributes where it agrees. Use one at occlusions.
        lo=np.minimum(c1,c2);hi=np.maximum(c1,c2)
        raw=lo+.30*np.minimum(hi-lo,.17)
        prior=.045*np.minimum(((front-z)/.027)**2,3.1)
        vol[k]=raw+np.where(front<-1,0.,prior)
    cost3=np.ascontiguousarray(vol.transpose(1,2,0));del vol
    gray=cv.cvtColor(photos[i],cv.COLOR_BGR2GRAY).astype('f')
    agg=np.zeros_like(cost3)
    library=ct.CDLL(str(Path('sgm.dylib').resolve()))
    library.sgm.restype=None
    library.sgm(w,h,len(grid),*[ct.c_void_p(arr.ctypes.data) for arr in (cost3,gray,agg)])
    ids=agg.argmin(2)
    yy,xx=np.indices(ids.shape)
    best=agg[yy,xx,ids]
    raw=cost3[yy,xx,ids]
    l=agg[yy,xx,np.maximum(0,ids-1)]-best
    r=agg[yy,xx,np.minimum(len(grid)-1,ids+1)]-best
    z=grid[ids]+.001875*(l-r)/np.maximum(l+r,1e-7)
    z[(ids==0)|(ids==len(grid)-1)]=-2
    margin=np.full_like(z,10.)
    for k,layer in enumerate(np.ascontiguousarray(agg.transpose(2,0,1))):
        np.minimum(margin,layer-best,out=margin,where=np.abs(k-ids)>6)
    np.savez('sweep%d.npz'%i,z=z,margin=margin,raw=raw,cost=best)
    print(i,round(time.time()-now,2),np.percentile(best,[25,50,75,90]),np.percentile(margin,[10,25,50,90]),flush=True)

def fuse(i):
    m=maps[i];z=m['z'];book=labels[i]>0
    ok=(z>-.78)&(m['cost']<.50)&(m['margin']>.019)&(np.abs(z-cv.medianBlur(z,5))<.017)
    X=orig[i]+dirs[i]*z[:,:,None]
    img=photos[i].astype('f')
    support=np.zeros_like(z)
    for j in range(3):
        if i==j: continue
        uv=project(X,j).astype('f')
        def get(arr,miss=-20):
            return cv.remap(arr,uv,None,cv.INTER_LINEAR,borderMode=cv.BORDER_CONSTANT,borderValue=miss)
        z2=get(maps[j]['z'])
        error=np.abs(z2-z)
        y=get(photos[j].astype('f'))
        diff=np.abs(y-img).mean(2)
        margin=get(maps[j]['margin'])
        agree=(error<.018)&(diff<27)&(margin>.012)&(get(maps[j]['cost'],1)<.50)
        support+=agree
    ok&=support>0
    mask=(abs(X[:,:,0])<data['w']+.05)&(X[:,:,1]>-.042)&(X[:,:,1]<data['h']+.058)&(X[:,:,2]<.045)&(X[:,:,2]>-.69)
    ok&=mask
    # Restrict a spine to matches within the fitted surface's support. Suppress isolated background matches.
    validbook=book&(abs(z-priors[i])<.032)
    ok &= (~book|validbook)
    ok &= cv.boxFilter(ok.astype('f'),-1,(5,5))>.31
    print('camera',i+1,ok.sum(), 'books',(ok&book).sum(),'full',book.sum(), 'residuals',np.round(np.percentile(np.abs(z[ok&book]-priors[i][ok&book]),[50,90,99]),4))
    # Smooth the residual, avoiding bleeding across spine boundaries.
    for k in np.unique(labels[i]):
        if not k:continue
        ys,xs=np.where(labels[i]==k)
        s=(slice(ys.min(),ys.max()+1),slice(xs.min(),xs.max()+1))
        hit=(labels[i][s]==k)&ok[s]
        w=hit.astype('f')
        def blur(x):return cv.GaussianBlur(x,(9,9),1.6)
        delta=blur((z[s]-priors[i][s])*w)/np.maximum(.001,blur(w))
        fit=priors[i][s]+delta
        X[s][hit]=orig[i][s][hit]+dirs[i][s][hit]*fit[hit,None]
    return np.c_[X[ok],photos[i][ok][:,::-1],labels[i][ok],support[ok],np.full(ok.sum(),i)]
def clean_cloud(V):
    xyz=V[:,:3]
    # Deduplicate across views and retain an actual RGB observation for each voxel.
    cells=np.floor(xyz/.00165).astype('i')
    idx=(cells[:,0]+1500)*1000*1000+(cells[:,1]+60)*1000+cells[:,2]+710
    sort=np.argsort(4*V[:,7]-V[:,8],kind='stable')[::-1]
    keep=sort[np.unique(idx[sort],return_index=True)[1]]
    V=V[keep];d=cKDTree(V[:,:3]).query(V[:,:3],k=9,workers=4)[0][:,8]
    return V[d<.011]
def run():
    Q=np.vstack([fuse(i) for i in range(3)])
    V=clean_cloud(Q)
    np.save('shelf3.npy',V)
    print('total',len(V),'book pts',(V[:,6]>0).sum(),'per ID',np.bincount(V[:,6].astype(int)))
    q=np.rint(V[:,:3]*10000).astype('<i2')
    rgb=V[:,3:6].astype('u1')
    raw=np.diff(q,axis=0,prepend=np.zeros((1,3),'<i2')).T.tobytes()+np.diff(rgb,axis=0,prepend=np.zeros((1,3),'u1')).T.tobytes()
    out=Path('book-points.bin')
    out.write_bytes(gzip.compress(raw,compresslevel=8,mtime=0));print('encoded',out.stat().st_size)
    # Count one position per pixel, before using point footprints in the viewer.
    mask=np.zeros_like(labels[0])
    x,y=np.rint(project(q/10000,0)).astype(int).T
    hit=(x>=0)&(y>=0)&(x<mask.shape[1])&(y<mask.shape[0])
    mask[y[hit],x[hit]]=1
    print('covered pixels', mask[labels[0]>0].sum(), 'of', (labels[0]>0).sum())
    # Robust local detail around each original plane.

    grid=np.array([0,.04,.11,.27,.50,.73,.89,.96,1.])
    out=[]
    for i,b in enumerate(data['books']):
        src=V[V[:,6]==i+1,:3]
        uv=project(src,0)+crops[0][:2]
        z,l,m=b['final']
        delta=src[:,2]-z-(src[:,0]-b['x0'][0])*l-(src[:,1]-b['x0'][1])*m
        A,C,D,E=np.array(b['uv'])
        rows=[]
        for v in np.linspace(0,1,25):
            row=[]
            for u in grid:
                point=((1-u)*A+u*C)*(1-v)+((1-u)*E+u*D)*v
                ds=(uv-point)/[2.7,5.2]
                d=(ds*ds).sum(1)
                sel=(d<7)&(np.abs(delta)<.016)
                weight=np.exp(-.5*d[sel])/(1.+(delta[sel]/.006)**2)
                shift=(delta[sel]@weight)/(18.+weight.sum())
                # Taper at the spine perimeter where the cover connects.
                shift*=min(1,u*10,(1-u)*10,v*14,(1-v)*14)
                row.append(round(shift*10000))
            rows.append(row)
        out.append(rows)
    print('relief quantiles',np.percentile(out,[1,10,50,90,99]))
    Path('offsets.json').write_text(json.dumps(out,separators=(',',':')))

if __name__=='__main__':
    for i in range(3):
        estimate(i)
    maps=[dict(np.load('sweep%d.npz'%i)) for i in range(3)]
    run()
