"""Earlier, same-child reference for the one-hour CHB-MIT comparison.

Run after chb_pairs.py. Each prediction has two past recordings. No labels,
subject IDs, filenames, time offsets or other test clips enter the network.
"""
from concurrent.futures import ThreadPoolExecutor
import csv
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from chb_data import WIDTH, timeline, cohort, record
from chb_models import BANDS, SEEDS
from chb_pairs import OUT, jobs
from chb_compare import Temporal, Residual, folds, summarize


def reference(case, row):
    # The second clip ends 60 minutes before the anchor. Look back another
    # 25 minutes. If a file boundary intervenes, pick the nearest whole-minute
    # shift with an intact 3-minute segment in the previous two hours.
    files, _ = timeline(case)
    filename, offset = row[0]
    start = next(a for a,b,f in files if f==filename) + offset
    for lag in sorted(range(20,31),key=lambda x:(abs(x-25),x)):
        t = start - lag*60
        choices = [(f,t-a) for a,b,f in files if a<=t and t+WIDTH<=b-2]
        if len(choices)==1:
            assert t+WIDTH < start
            return choices[0],lag
    raise ValueError('No intact reference in the specified interval')


def read_earlier(job):
    case, i, pair = job
    past, hashes, gaps = [],[],[]
    for row in pair:
        loc,lag = reference(case,row)
        x,h = record(loc)
        past.append(x)
        hashes.append(h)
        gaps.append(lag)
    return np.array(past,dtype='float32'), hashes, gaps


def spectrum(x):
    a = x.astype('float64').reshape(2,8,90,512)
    f = np.fft.rfft((a-a.mean(-1,keepdims=True))*np.hanning(512),axis=-1)
    p = np.abs(f)**2
    bands = np.stack([np.log(p[...,2*l:2*h].mean(-1)+1e-8) for l,h in BANDS],axis=-1)
    return bands.transpose(0,2,1,3).reshape(2,90,40).astype('float32')


def data():
    todo = jobs()
    def child(c):
        return [(job,read_earlier(job)) for job in todo if job[0]==c]
    rows,person,first,hashes,lags = [],[],[],[],[]
    with ThreadPoolExecutor(max_workers=4) as pool:
        for group in pool.map(child,cohort()):
            for (case,i,_),(past,h,gaps) in group:
                with np.load(OUT / f'{case}_{i:02d}.npz') as z:
                    rows.append(np.stack([spectrum(past),spectrum(z['eeg'])],1))
                    hashes.extend(z['sha256'])
                hashes.extend(h)
                lags.extend(gaps)
                person.append(case)
                first.append(i==0)
    assert len(set(hashes))==len(hashes)==124
    rows = np.stack(rows)
    assert rows.shape==(31,2,2,90,40) and np.isfinite(rows).all()
    print('Reference lag counts (minutes)',dict(zip(*[a.tolist() for a in np.unique(lags,return_counts=True)])))
    return rows,np.array(person),np.array(first)


class History(nn.Module):
    """Shared encoders. Compare the mean and variability of learned responses."""
    def __init__(self):
        super().__init__()
        self.bank = nn.Sequential(nn.Conv1d(40,12,1),nn.GELU(),
                                  Residual(1),Residual(4),Residual(16))
        self.head = nn.Linear(24,1,bias=False)

    def forward(self,x):
        a = self.bank(x.flatten(0,1).transpose(1,2))
        h = torch.cat([a.mean(-1),a.std(-1)],dim=1).reshape(len(x),2,24)
        return self.head(h[:,1]-h[:,0]).flatten()


def fit(kind,train,test,seed):
    torch.manual_seed(seed)
    x = torch.from_numpy(train).flatten(0,1)
    z = torch.from_numpy(test).flatten(0,1)
    y = torch.tensor([0.,1.]).repeat(len(train))
    if kind=='Change':
        # Identical temporal architecture and loss to the single-clip version.
        def center(u):
            return u[:,1] - torch.quantile(u[:,0],.5,dim=1,keepdim=True)
        x,z = center(x),center(z)
        model = Temporal(40)
    else:
        model = History()
    mu = x.reshape(-1,40).mean(0)
    sd = x.reshape(-1,40).std(0,unbiased=False).clamp_min(1e-5)
    x,z = ((x-mu)/sd).clamp(-5,5),((z-mu)/sd).clamp(-5,5)
    opt = torch.optim.Adam(model.parameters(),lr=.004,weight_decay=.001)
    for _ in range(30):
        opt.zero_grad()
        logits = model(x)
        loss = F.binary_cross_entropy_with_logits(logits,y)
        loss = loss + .5*F.softplus(logits[0::2]-logits[1::2]).mean()
        loss.backward()
        opt.step()
    model.eval()
    with torch.no_grad():
        return model(z).sigmoid().reshape(-1,2).numpy()


def run():
    x,groups,first = data()
    rows = []
    for expanded in [False,True]:
        for kind in ('Change','History'):
            scores = np.full((len(groups),2),np.nan)
            for train,test in folds(groups,first,expanded):
                assert np.isnan(scores[test]).all()
                scores[test] = np.mean([fit(kind,x[train],x[test],s) for s in SEEDS],axis=0)
            assert np.isfinite(scores).all()
            for split,mask in [('first',first),('later',~first),('all',first | ~first)]:
                stats = summarize(groups[mask],scores[mask])
                rows.append(['all' if expanded else 'first',kind,split,*stats])
    with open('eeg-history.csv','w',newline='') as f:
        w = csv.writer(f,lineterminator='\n')
        w.writerow(('train_pairs model test_pairs children clips TP FN TN FP accuracy sensitivity '
                    'specificity AUROC bootstrap_low bootstrap_high mean_child_accuracy').split())
        w.writerows(rows)


if __name__ == '__main__':
    run()
