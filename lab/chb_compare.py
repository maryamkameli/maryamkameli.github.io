"""An exploratory comparison of one-hour EEG clip classifiers.

Run chb_pairs.py first. Python 3.12 on CPU. This experiment does not evaluate
continuous warnings. Only aggregate metrics are written to the results file.
"""
import csv
import numpy as np
from scipy.signal import resample_poly
from sklearn.metrics import roc_auc_score, confusion_matrix
import torch
from torch import nn
from torch.nn import functional as F
from chb_models import BANDS, SEEDS, Classifier
from chb_pairs import jobs, OUT

torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
MODELS = ('BiLSTM','Temporal','Bilateral','Waveform')


def signals(eeg):
    # All preprocessing here is per clip. No test-time pairing.
    x = eeg.astype(np.float64).reshape(2,8,90,512)
    x -= x.mean(-1,keepdims=True)
    f = np.fft.rfft(x * np.hanning(512),axis=-1)
    powers, sync = [], []
    for low, high in BANDS:
        z = f[...,2*low:2*high]
        p = (np.abs(z)**2).mean(-1)
        powers.append(p)
        # Real part of normalized cross-spectrum for corresponding left and right leads.
        cross = (z[:,:4] * z[:,4:].conj()).real.mean(-1)
        sync.append(cross / np.sqrt(p[:,:4]*p[:,4:] + 1e-8))
    power = np.stack(powers,-1)
    logp = np.log(power + 1e-8)
    rel = logp - np.log(power.sum(-1,keepdims=True) + 1e-8)
    left,right = rel[:,:4],rel[:,4:]
    mixed = np.concatenate([(left+right)/2, np.abs(left-right), np.stack(sync,-1)],-1)

    def flatten(a):
        return a.transpose(0,2,1,3).reshape(2,90,-1).astype('float32')

    # Apply an anti-aliasing filter, downsample, and scale per channel per clip.
    raw = resample_poly(eeg.astype(np.float64),1,2,axis=-1)
    raw -= np.median(raw,axis=-1,keepdims=True)
    mad = np.median(np.abs(raw),axis=-1,keepdims=True)
    raw = np.clip(raw/(1.4826*mad+1e-5),-8,8)
    raw = raw.reshape(2,8,45,512).transpose(0,2,1,3).astype('float32')
    return flatten(logp), flatten(mixed), raw


def dataset():
    seen, arrays, people, first = set(), [], [], []
    for person, order, _ in jobs():
        with np.load(OUT / f'{person}_{order:02d}.npz') as z:
            for h in z['sha256']:
                assert h not in seen, 'Reused EEG block'
                seen.add(h)
            arrays.append(signals(z['eeg']))
        people.append(person)
        first.append(order==0)
    power, bilateral, wave = [np.stack(a) for a in zip(*arrays)]
    assert all(np.isfinite(a).all() for a in (power,bilateral,wave))
    assert len(seen) == 2*len(people) == 62
    return (np.array(people), np.array(first),
            dict(BiLSTM=power, Temporal=power, Bilateral=bilateral, Waveform=wave))


class Residual(nn.Module):
    def __init__(self, dilation):
        super().__init__()
        self.path = nn.Sequential(
            nn.Conv1d(12,12,3,padding=dilation,dilation=dilation,groups=12),
            nn.Conv1d(12,12,1), nn.GELU(), nn.Dropout(.15))

    def forward(self,x):
        return x + self.path(x)


class Temporal(nn.Module):
    """Pool both the typical response and a learned weighting of all 90 epochs."""
    def __init__(self,channels):
        super().__init__()
        self.block = nn.Sequential(nn.Conv1d(channels,12,1), nn.GELU(),
                                   Residual(1), Residual(4), Residual(16))
        self.weight = nn.Conv1d(12,1,1)
        self.out = nn.Linear(24,1)

    def forward(self,x):
        h = self.block(x.transpose(1,2))
        a = self.weight(h).softmax(-1)
        return self.out(torch.cat([h.mean(-1),(a*h).sum(-1)],1)).flatten()


class Waveform(nn.Module):
    """Four-second crops. Temporal and spatial filters inspired by EEGNet,
    Lawhern et al. (2018), https://doi.org/10.1088/1741-2552/aace8c.
    """
    def __init__(self):
        super().__init__()
        self.bank = nn.Sequential(
            nn.Conv2d(1,4,(1,33),stride=(1,4),padding=(0,16),bias=False),
            nn.BatchNorm2d(4),
            nn.Conv2d(4,8,(8,1),groups=4,bias=False),
            nn.BatchNorm2d(8), nn.ELU(), nn.AvgPool2d((1,4)), nn.Dropout(.2),
            nn.Conv2d(8,8,(1,9),padding=(0,4),groups=8,bias=False),
            nn.Conv2d(8,12,1,bias=False), nn.BatchNorm2d(12), nn.ELU())
        self.out = nn.Linear(24,1)

    def forward(self,x):
        h = self.bank(x[:,None]).squeeze(2)
        return self.out(torch.cat([h.mean(-1),h.std(-1)],1)).flatten()


def fit_predict(kind,train,test,seed):
    torch.manual_seed(seed)
    x = torch.from_numpy(train).flatten(0,1)
    z = torch.from_numpy(test).flatten(0,1)
    y = torch.tensor([0.,1.]).repeat(len(train))
    if kind == 'BiLSTM':
        # Repeat the original six 30-second sequences and training-only scaling.
        rows = train.reshape(-1,15,40)
        mean,sd = rows.mean((0,1)),np.maximum(rows.std((0,1)),1e-5)
        x = torch.from_numpy((rows-mean)/sd)
        z = torch.from_numpy((test.reshape(-1,15,40)-mean)/sd)
        y = y.repeat_interleave(6)
        model,steps = Classifier('BiLSTM'),20
    elif kind == 'Waveform':
        model,steps = Waveform(),80
    else:
        mean = x.mean((0,1))
        sd = x.std((0,1),unbiased=False).clamp_min(1e-5)
        x,z = ((x-mean)/sd).clamp(-5,5),((z-mean)/sd).clamp(-5,5)
        model,steps = Temporal(x.size(-1)),30

    opt = torch.optim.Adam(model.parameters(),lr=.004,weight_decay=.001)
    for _ in range(steps):
        batch = x
        if kind == 'Waveform':
            crop = torch.randint(x.size(1),(len(x),))
            batch = x[torch.arange(len(x)),crop]
        opt.zero_grad()
        logits = model(batch)
        loss = F.binary_cross_entropy_with_logits(logits,y)
        if kind in ('Bilateral','Temporal'):
            # Apply a paired ranking term only to the training set.
            loss = loss + .5*F.softplus(logits[0::2]-logits[1::2]).mean()
        loss.backward()
        opt.step()
    model.eval()
    with torch.no_grad():
        if kind == 'Waveform':
            z = z.flatten(0,1)
        prob = torch.cat([model(b).sigmoid() for b in z.split(128)])
    return prob.reshape(len(test),2,-1).mean(-1).numpy()


def folds(person,first,expanded):
    for held in np.unique(person):
        test = person == held
        train = (~test) & (expanded | first)
        assert not set(person[train]) & set(person[test])
        assert np.sum(test & first) == 1 and len(np.unique(person[train])) == 11
        yield train,test


def benchmark(kind,x,person,first,expanded):
    probs = np.full((len(person),2),np.nan)
    for train,test in folds(person,first,expanded):
        assert np.isnan(probs[test]).all()
        scores = [fit_predict(kind,x[train],x[test],seed) for seed in SEEDS]
        probs[test] = np.mean(scores,axis=0)
    assert np.isfinite(probs).all()
    return probs


def summarize(person,prob):
    actual = np.tile([0,1],len(prob))
    pred = (prob.ravel() >= .5).astype(int)
    tn,fp,fn,tp = confusion_matrix(actual,pred,labels=[0,1]).ravel()
    n = len(actual)
    # Resample people with all their pairs. Intervals omit refitting uncertainty.
    ids,group = np.unique(person,return_inverse=True)
    count = np.bincount(group)*2
    correct = np.bincount(group,weights=(actual==pred).reshape(-1,2).sum(1))
    idx = np.random.default_rng(2026).integers(len(ids),size=(10000,len(ids)))
    lo,hi = np.percentile(correct[idx].sum(1)/count[idx].sum(1),[2.5,97.5])
    return [len(ids),n,tp,fn,tn,fp,*np.round([
        (tp+tn)/n,tp/(tp+fn),tn/(tn+fp),roc_auc_score(actual,prob.ravel()),
        lo,hi,(correct/count).mean()],6)]


def run():
    person,first,data = dataset()
    rows = []
    for expanded in [False,True]:
        for kind in MODELS:
            scores = benchmark(kind,data[kind],person,first,expanded)
            for split,mask in [('first',first),('later',~first),('all',first | ~first)]:
                stats = summarize(person[mask],scores[mask])
                rows.append(['all' if expanded else 'first',kind,split,*stats])
                print(*rows[-1][:5],'correct',stats[2]+stats[4],'AUC',stats[9],flush=True)
    with open('eeg-comparison.csv','w',newline='') as out:
        w = csv.writer(out,lineterminator='\n')
        w.writerow(('train_pairs model test_pairs children clips TP FN TN FP accuracy sensitivity '
                    'specificity AUROC bootstrap_low bootstrap_high mean_child_accuracy').split())
        w.writerows(rows)


if __name__ == '__main__':
    run()
