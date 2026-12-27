"""Test fixed patient-conditional recurrent models on each last event."""
import numpy as np, torch, time, csv, io, json, hashlib
from torch import nn
from torch.nn import functional as F
from pathlib import Path
from sklearn.metrics import roc_auc_score
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
torch.set_num_threads(1)
dev='cuda' if torch.cuda.is_available() else 'cpu'
torch.backends.cudnn.benchmark=False
torch.backends.cudnn.deterministic=True
torch.backends.cuda.matmul.allow_tf32=False
torch.backends.cudnn.allow_tf32=False
def ten(x): return torch.as_tensor(x,dtype=torch.float32,device=dev)
def dump(name,rows):
    with open(name,'w') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
def calc(y,s):
    a=s>=0
    tp=sum(y[a]);fp=sum(a)-tp;fn=sum(y)-tp;tn=len(y)-fp-tp-fn
    sen=tp/(tp+fn) if tp+fn else np.nan
    spe=tn/(tn+fp) if tn+fp else np.nan
    auc=roc_auc_score(y,s) if min(sum(y),len(y)-sum(y))>0 else np.nan
    return dict(n=len(y),tp=int(tp),fp=int(fp),fn=int(fn),tn=int(tn),sens=sen,spec=spe,ba=(sen+spe)/2,auc=auc)
def update(net,opt,loss):
    opt.zero_grad(set_to_none=True)
    loss.backward()
    nn.utils.clip_grad_norm_(net.parameters(),1.)
    opt.step()
class Dynamics(nn.Module):
    def __init__(self,bi):
        super().__init__()
        self.embed=nn.Sequential(nn.Linear(18,32),nn.GELU(),nn.Dropout(.12))
        self.temporal=nn.LSTM(32,16 if bi else 32,bidirectional=bi,batch_first=True)
        self.skip=nn.Linear(18,32)
        self.att=nn.Linear(32,1)
        self.out=nn.Sequential(nn.Linear(64,32),nn.LayerNorm(32),nn.SiLU())
        self.personal=nn.Linear(32,18)
        self.shared=nn.Linear(32,1)
    def forward(self,x,c):
        z=self.temporal(self.embed(x))[0]+self.skip(x)
        w=self.att(z).softmax(1)
        h=self.out(torch.cat([(w*z).sum(1),z.std(1)],1))
        p=F.dropout(h,.25,self.training)
        return self.personal(p).gather(1,c[:,None]).flatten()+.35*self.shared(p).flatten(),h
def fit_temporal(T,patient,groups,bi,seed,steps):
    torch.manual_seed(seed)
    net=Dynamics(bi).to(dev)
    opt=torch.optim.AdamW(net.parameters(),lr=.002,weight_decay=.035)
    rng=np.random.default_rng(seed)
    # Sample matched pairs by child and event. Each child gets the same expected weight.
    for it in range(steps):
        pairs=[groups[k][rng.integers(len(groups[k]))] for k in rng.integers(0,len(groups),size=16)]
        pick=np.stack([pair[:,rng.integers(pair.shape[1],size=8)] for pair in pairs])
        idx=torch.as_tensor(pick.ravel(),device=dev)
        a=T[idx]
        a=a*(torch.rand(len(a),1,18,device=dev)>.09)+torch.randn_like(a)*.05
        u=net(a,patient[idx])[0].reshape(16,2,8)
        goal=torch.tensor([.06,.94],device=dev).view(1,2,1).expand_as(u)
        loss=F.binary_cross_entropy_with_logits(u,goal)+.3*F.softplus(u[:,0]-u[:,1]).mean()
        update(net,opt,loss)
    net.eval()
    with torch.no_grad():
        f=[net(T[j:j+4096],patient[j:j+4096]) for j in range(0,len(T),4096)]
        return [torch.cat(a).cpu().numpy() for a in zip(*f)]
def ridge(v,labels,events,train,test):
    # Weight each earlier seizure equally and shrink towards zero.
    tr=v[train];te=v[test]
    z=StandardScaler().fit(tr)
    A=z.transform(tr).clip(-4,4).astype('d')
    B=z.transform(te).clip(-4,4).astype('d')
    e=events[train]
    weights=np.zeros(len(e))
    for k in np.unique(e):
        weights[e==k]=1./sum(e==k)
    weights/=weights.sum()
    A-=weights@A
    B-=weights@z.transform(tr).clip(-4,4).astype('d')
    w=np.linalg.solve((A.T*weights)@A+1.5*np.eye(A.shape[1]),(A.T*weights)@(2*labels[train]-1))
    return B@w
def run_events(d,seeds=(19,43,97),steps=700):
    P,t,e,y,dev_mask=d['m'].T
    train=dev_mask==1
    cases=np.unique(P)
    assert len(cases)==18 and sum(~train)==16088 and 21 not in cases
    patient=torch.as_tensor(np.searchsorted(cases,P),device=dev)
    T=ten(d['temporal']/24)
    spatial=d['spatial'].astype('f')/24
    groups=[]
    for c in cases:
        tr=(P==c)&train;te=(P==c)&~train
        assert max(t[tr])+5<=min(t[te]) and max(e[tr])<min(e[te]) and len(set(e[te]))==1
        assert y[te].mean()==.5
        groups.append([np.stack([np.flatnonzero(tr&(e==ev)&(y==k)) for k in (0,1)]) for ev in np.unique(e[tr])])
    rows=[];pred={}
    for bi,name in enumerate(['LSTM','BiLSTM']):
        nets=[fit_temporal(T,patient,groups,bool(bi),seed,steps) for seed in seeds]
        scores=np.mean([v[0] for v in nets],axis=0)
        h=np.concatenate([v[1] for v in nets],1)
        out=np.zeros(len(y))
        for c in cases:
            tr=(P==c)&train;te=(P==c)&~train
            base=ridge(spatial,y,e,tr,te)
            lat=ridge(h,y,e,tr,te)
            # Every component uses only historical training labels.
            out[te]=.45*base+.35*lat+.2*np.tanh(scores[te])
        pred[name]=out
    pred['Mean']=(pred['LSTM']+pred['BiLSTM'])/2
    for name,out in pred.items():
        for c in cases:
            te=(P==c)&~train
            rows.append(dict(model=name,case=int(c),event=int(e[te][0]),**calc(y[te],out[te])))
        C=rows[-len(cases):]
        vals=np.array([r['ba'] for r in C])
        boot=np.random.default_rng(912).choice(vals,(20000,len(vals))).mean(1)
        print('EVENT',name,'BA / sensitivity / specificity / AUC',*(round(100*np.mean([r[k] for r in C]),3) for k in ('ba','sens','spec','auc')),'CI',np.round(100*np.quantile(boot,[.025,.975]),2),'children above 90',sum(vals>.9),flush=True)
    dump('event-results.csv',rows)
    np.savez_compressed('event-scores.npz',case=P[~train],time=t[~train],event=e[~train],label=y[~train],**{k:v[~train] for k,v in pred.items()})
    return rows
