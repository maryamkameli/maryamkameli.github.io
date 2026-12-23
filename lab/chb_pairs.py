"""Select additional CHB-MIT one-hour pairs with the original eligibility rules.

Data: John Guttag (2010), CHB-MIT Scalp EEG Database, PhysioNet v1.0.0.
https://doi.org/10.13026/C2K01R  Open Data Commons Attribution 1.0.
Run in a fresh local directory. Only the 60-minute clips are needed here.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from chb_data import DATA, LEADS, WIDTH, cohort, plan, record, timeline

OUT = Path('pairs')


def schedule(case):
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
    # Keep all eligible isolated seizures, in chronological order.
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
    matches = []
    used = []
    for anchor, items in pos:
        if items and neg:
            t, control = min(neg, key=lambda q: abs((q[0]-anchor+43200)%86400-43200))
            assert abs(anchor-t) >= 7200
            matches.append([control, items])
            used.extend([t,anchor])
            neg = [q for q in neg if abs(q[0]-t) >= WIDTH]
    assert (matches[0] if matches else None) == plan(case)
    ordered = sorted(used)
    assert all(y-x >= WIDTH for x,y in zip(ordered,ordered[1:]))
    return matches


def jobs():
    return [(case,i,pair) for case in cohort() for i,pair in enumerate(schedule(case))]


def extract(job):
    case, order, pair = job
    out = OUT / f'{case}_{order:02d}.npz'
    cache = DATA / (case + '.npz')
    if order == 0 and cache.is_file():
        with np.load(cache) as z:
            x = z['eeg'][:,0]
            hashes = z['sha256'][[0,3]]
    else:
        x, hashes = zip(*(record(row[0]) for row in pair))
    assert np.shape(x) == (2,8,256*WIDTH) and len(set(hashes)) == 2
    np.savez(out, eeg=np.asarray(x,dtype='float32'),sha256=hashes)


def run():
    assert LEADS == (60,30,5)
    todo = jobs()
    assert len(todo) == 31 and sum(i==0 for _,i,_ in todo) == 12
    OUT.mkdir(exist_ok=True)
    # Pairs can share an EDF header. Use one worker per child.
    def child(case):
        for job in todo:
            if job[0] == case:
                extract(job)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(child,cohort()))
    print('Extracted 31 one-hour pairs from 12 children.')


if __name__ == '__main__':
    run()
