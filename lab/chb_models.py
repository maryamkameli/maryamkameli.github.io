"""Matched EEG window classification. Educational retrospective analysis only.
Run after chb_data.py in the same directory with numpy 1.26.4, torch 2.6.0
and scikit-learn 1.6.1. Metrics are based on windows, not clinical alarms.
No EEG samples or case identifiers are written to the results CSV.
"""
import csv
from pathlib import Path
import numpy as np
import torch
from torch import nn
from sklearn.metrics import roc_auc_score,confusion_matrix
from chb_data import DATA,LEADS,cohort,plan

torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
BANDS=[(1,4),(4,8),(8,13),(13,30),(30,45)]
SEEDS=(17,41,73)

def features(eeg):
    # 8 channels, 90 non-overlapping two-second epochs per three-minute segment.
    a=eeg.reshape(2,3,8,90,512)
    spectrum=np.fft.rfft((a-a.mean(-1,keepdims=True))*np.hanning(512),axis=-1)
    power=np.abs(spectrum)**2
    bands=np.stack([np.log(power[...,2*lo:2*hi].mean(-1)+1e-8) for lo,hi in BANDS],-1)
    return bands.transpose(1,0,3,2,4).reshape(3,2,6,15,40).astype('float32')

class Classifier(nn.Module):
    def __init__(self,kind):
        super().__init__()
        self.conv=kind=='CNN'
        if self.conv:
            self.encoder=nn.Sequential(nn.Conv1d(40,16,3,padding=1),nn.ReLU(),
                                       nn.Conv1d(16,16,3,padding=1),nn.ReLU())
        else:
            self.encoder=nn.LSTM(40,8 if kind=='BiLSTM' else 16,batch_first=True,
                                 bidirectional=kind=='BiLSTM')
        self.head=nn.Linear(16,1)
    def forward(self,x):
        if self.conv:
            h=self.encoder(x.transpose(1,2)).mean(2)
        else:
            _,(state,_)=self.encoder(x)
            h=state.transpose(0,1).reshape(len(x),-1)
        return self.head(h).flatten()

def score(data,kind,held):
    # Split children before standardization. Each 30-second piece stays in its original fold.
    train=np.delete(data,held,axis=0).reshape(-1,15,40)
    labels=torch.tensor(np.tile(np.repeat([0,1],6),len(data)-1),dtype=torch.float32)
    mean=train.mean((0,1)); sd=np.maximum(train.std((0,1)),1e-5)
    x=torch.from_numpy((train-mean)/sd)
    test=torch.from_numpy((data[held].reshape(-1,15,40)-mean)/sd)
    trials=[]
    for seed in SEEDS:
        torch.manual_seed(seed)
        model=Classifier(kind)
        opt=torch.optim.Adam(model.parameters(),lr=.004,weight_decay=.001)
        for _ in range(20):
            opt.zero_grad()
            loss=nn.functional.binary_cross_entropy_with_logits(model(x),labels)
            loss.backward()
            opt.step()
        model.eval()
        with torch.no_grad():
            trials.append(model(test).sigmoid().reshape(2,6).mean(1).numpy())
    return np.mean(trials,axis=0)

def run():
    subjects=[c for c in cohort() if plan(c)]
    rows=[];hashes=[]
    for c in subjects:
        with np.load(DATA/(c+'.npz')) as z:
            rows.append(features(z['eeg']))
            hashes+=list(z['sha256'])
    assert len(set(hashes))==len(hashes)==6*len(subjects)
    data=np.stack(rows)
    assert data.shape==(len(subjects),3,2,6,15,40) and np.isfinite(data).all()
    y=np.tile([0,1],len(subjects))
    result=[]
    for j,lead in enumerate(LEADS):
        for kind in ['CNN','LSTM','BiLSTM']:
            prob=np.vstack([score(data[:,j],kind,i) for i in range(len(data))])
            assert np.isfinite(prob).all()
            pred=(prob>=.5).astype(int).ravel()
            tn,fp,fn,tp=confusion_matrix(y,pred,labels=[0,1]).ravel()
            correct=(pred==y).reshape(-1,2).mean(1)
            boot=np.random.default_rng(2026).choice(correct,size=(10000,len(correct))).mean(1)
            lo,hi=np.percentile(boot,[2.5,97.5])
            metrics=[correct.mean(),tp/(tp+fn),tn/(tn+fp),roc_auc_score(y,prob.ravel()),lo,hi]
            result.append([lead,kind,len(subjects),len(y),tp,fn,tn,fp,*np.round(metrics,5)])
            print(lead,kind,'correct',tp+tn,'/',len(y),'TP TN',tp,tn,'AUC',round(metrics[3],3),flush=True)
    with open('eeg-results.csv','w',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow('lead_minutes model children clips TP FN TN FP accuracy sensitivity specificity AUROC bootstrap_low bootstrap_high'.split())
        writer.writerows(result)
if __name__=='__main__':run()
