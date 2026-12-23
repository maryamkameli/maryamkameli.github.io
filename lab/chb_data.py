"""Download only the public CHB-MIT slices needed for a matched-window benchmark.
Run in a new local working directory: python chb_data.py
Python 3.12, NumPy 1.26.4, requests 2.32.5. No login or cloud storage.
Source: J. Guttag (2010), CHB-MIT Scalp EEG Database v1.0.0, PhysioNet.
https://doi.org/10.13026/C2K01R   Open Data Commons Attribution v1.0.
"""
from pathlib import Path
import re, time, hashlib, threading
from concurrent.futures import ThreadPoolExecutor,as_completed
import numpy as np
import requests

BASE='https://physionet.org/files/chbmit/1.0.0/'
DATA=Path('data')
LEADS=(60,30,5)
WIDTH=180
CHANNELS='FP1-F7 F7-T7 T7-P7 P7-O1 FP2-F8 F8-T8 T8-P8 P8-O2'.split()
sessions=threading.local()

def read(name,begin=None,end=None):
    file=DATA/name
    if begin is not None:
        if file.is_file() and file.stat().st_size>end:
            with open(file,'rb') as f:
                f.seek(begin)
                return f.read(end-begin+1)
        file=Path(str(file)+f'.{begin}-{end}')
    if file.is_file() and file.stat().st_size>0:
        return file.read_bytes()
    if not hasattr(sessions,'conn'):
        sessions.conn=requests.Session()
    file.parent.mkdir(parents=True,exist_ok=True)
    for attempt in range(5):
        try:
            hdr={'Range':f'bytes={begin}-{end}'} if begin is not None else {}
            r=sessions.conn.get(BASE+name,headers=hdr,timeout=(12,45))
            r.raise_for_status()
            if begin is not None:
                if r.status_code!=206 or not r.headers.get('Content-Range','').startswith(f'bytes {begin}-{end}/') or len(r.content)!=end-begin+1:
                    raise ValueError('incorrect byte range')
            tmp=file.with_suffix(file.suffix+'.tmp')
            tmp.write_bytes(r.content)
            tmp.replace(file)
            return r.content
        except (requests.RequestException,ValueError) as exc:
            if attempt==4:raise
            time.sleep(1+attempt)
def seconds(stamp):
    h,m,s=map(int,stamp.split(':'))
    return 3600*h+60*m+s

def timeline(case):
    text=read(f'{case}/{case}-summary.txt').decode('ascii','ignore')
    files,events=[],[]
    for entry in text.split('File Name:')[1:]:
        name=entry.splitlines()[0].strip()
        a,b=[seconds(q) for q in re.findall(r'File (?:Start|End) Time:\s*([0-9:]+)',entry)]
        while b<a:b+=86400
        while files and a<files[-1][1]-3:a+=86400;b+=86400
        files.append((a,b,case+'/'+name))
        starts=re.findall(r'Seizure(?:\s+\d+)? Start Time:\s*(\d+)',entry)
        ends=re.findall(r'Seizure(?:\s+\d+)? End Time:\s*(\d+)',entry)
        assert len(starts)==len(ends)==int(re.search(r'Number of Seizures in File:\s*(\d+)',entry)[1])
        events.extend((a+int(s),a+int(e)) for s,e in zip(starts,ends))
    return files,sorted(events)

def plan(case):
    files,events=timeline(case)
    def sample(t):
        span=[(a,b,f) for a,b,f in files if b>t-7200 and a<=t]
        if not span or span[0][0]>t-7200 or span[-1][1]<t:return
        if any(q[0]-p[1]>60 for p,q in zip(span,span[1:])):return
        pairs=[]
        for lead in LEADS:
            stop=t-lead*60
            match=[(f,stop-a-WIDTH) for a,b,f in span if a<=stop-WIDTH and stop<=b-2]
            if len(match)!=1:return
            pairs.append(match[0])
        return pairs
    # First eligible isolated seizure per child, one negative from that child.
    pos=[(s,sample(s)) for s,_ in events if all(e<=s-7200 or u>=s for u,e in events)]
    neg=[]
    for a,b,_ in files:
        for t in range(a+300,b-120,600):
            if any(e>t-7200 and s<t+7200 for s,e in events):continue
            if t+7200>files[-1][1]:continue
            span=[(l,h) for l,h,_ in files if h>t and l<=t+7200]
            if not span or span[-1][1]<t+7200 or any(q[0]-p[1]>60 for p,q in zip(span,span[1:])):continue
            seq=sample(t)
            if seq:neg.append((t,seq))
    for anchor,items in pos:
        if items and neg:
            # closest time of day among eligible negative anchors
            t,control=min(neg,key=lambda q:abs((q[0]-anchor+43200)%86400-43200))
            assert abs(anchor-t)>=7200
            return [control,items]

def cohort():
    people=read('SUBJECT-INFO').decode().splitlines()
    # chb21 is a repeat recording of chb01. chb24 has no age listed.
    return [line.split()[0] for line in people if line.startswith('chb') and
            line.split()[0]!='chb21' and float(line.split()[-1])<18]

def record(pair):
    file,offset=pair
    h=read(file,0,8191)
    assert h[:8].strip()==b'0' and float(h[244:252])==1
    head,n=int(h[184:192]),int(h[252:256])
    if head>len(h):h=read(file,0,head-1)
    assert head==256*(1+n) and int(h[236:244])>=offset+WIDTH
    def field(k,w):
        return [h[256+k*n+w*i:256+k*n+w*(i+1)].decode().strip() for i in range(n)]
    labels=field(0,16)
    sel=[labels.index(k) for k in CHANNELS] # first T8-P8, ignore duplicated lead
    def numbers(k):return np.array(field(k,8),dtype=float)[sel]
    assert all(field(96,8)[j].lower()=='uv' for j in sel)
    ns=np.array(field(216,8),dtype=int)
    assert (ns[sel]==256).all()
    size=2*ns.sum()
    start=head+size*offset
    block=read(file,int(start),int(start+WIDTH*size-1))
    data=np.frombuffer(block,dtype='<i2').reshape(WIDTH,-1)
    indices=np.cumsum(ns)-ns
    raw=np.stack([data[:,indices[j]:indices[j]+256].reshape(-1) for j in sel]).astype(float)
    lo,hi,d0,d1=[numbers(k)[:,None] for k in [104,112,120,128]]
    x=(raw-d0)*(hi-lo)/(d1-d0)+lo
    if not np.isfinite(x).all() or (x.std(1)<.01).any():raise ValueError('flat or nonfinite lead')
    return x,hashlib.sha256(block).hexdigest()

def child(case):
    pairs=plan(case)
    if not pairs:return case,'no matched pair'
    arr,hashes=[],[]
    for seq in pairs:
        for pair in seq:
            x,h=record(pair)
            arr.append(x);hashes.append(h)
    assert len(set(hashes))==6
    np.savez(DATA/(case+'.npz'),eeg=np.array(arr).reshape(2,3,8,-1),sha256=hashes)
    return case,'ready'

if __name__=='__main__':
    cases=cohort()
    for case in cases:plan(case)
    with ThreadPoolExecutor(4) as pool:
        runs={pool.submit(child,c):c for c in cases}
        for task in as_completed(runs):
            try:print(*task.result(),flush=True)
            except Exception as err:print(runs[task],type(err).__name__,str(err)[:100],flush=True)
