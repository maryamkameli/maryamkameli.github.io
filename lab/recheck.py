"""Re-score saved CHB-MIT predictions without refitting or changing the alert threshold.
Run after history_run() in forecasting.ipynb with the forecast timeline function in scope.
E.g. from recheck import audit
     audit("secondary.npz", timeline)
"""
from pathlib import Path
import csv, json
import numpy as np

def audit(predictions, timeline, folder="."):
    out=Path(folder)
    out.mkdir(parents=True,exist_ok=True)
    data=np.load(predictions,allow_pickle=False)
    p,t,Y,personal=[data[k] for k in ("p","t","y","adapt")]
    assert len(Y)==822 and Y.sum()==44 and personal.sum()==378
    for i,c in enumerate(p):
        known=(p==c)&(t+7200<=t[i])
        assert personal[i]==(Y[known].sum()>=1 and np.sum(Y[known]==0)>=4)
    events={c:timeline("chb%02d"%c)[1] for c in np.unique(p)}
    gaps=[[a-now for a,b in events[c] if now<=a<now+5400] for c,now in zip(p,t)]
    original=np.array([any(dt>=3600 for dt in g) for g in gaps])
    assert np.array_equal(original,Y)
    strict=np.array([bool(g) and min(g)>=3600 for g in gaps])
    assert np.all(strict<=original)
    series=["Lead LSTM + history","Lead BiLSTM + history","History alone","Lead LSTM","Lead BiLSTM"]
    def counts(y,pred,ix):
        tp,fp,fn,tn=[int((w&ix).sum()) for w in (y&pred,~y&pred,y&~pred,~y&~pred)]
        ba=.5*(tp/(tp+fn)+tn/(tn+fp)) if (tp+fn)*(tn+fp) else None
        return tp,fp,fn,tn,ba
    rows=[]; curves=[]
    for rule,y in [("any",original),("next",strict)]:
        for period,mask in [("personal",personal),("all",p>0),("initial",~personal)]:
            people=np.unique(p[mask])
            prior=data["History alone"]>=0
            for name in series:
                s=data[name]; pred=s>=0
                tp,fp,fn,tn,ba=counts(y,pred,mask)
                mat=np.array([counts(y,pred,mask&(p==c))[:4] for c in people])
                def bal(a):
                    hit,false,miss,quiet=a.T
                    with np.errstate(invalid="ignore"):
                        return .5*(hit/(hit+miss)+quiet/(quiet+false))
                # Resample children, keeping decisions within each selected child together.
                sample=np.random.default_rng(858).integers(len(mat),size=(10000,len(mat)))
                ci=np.nanquantile(bal(mat[sample].sum(1)),[.025,.975])
                individual=bal(mat)
                change=[int((mask&w).sum()) for w in (y&pred&~prior,y&~pred&prior,~y&pred&~prior,~y&~pred&prior)]
                delta=[]
                for c in people:
                    k=mask&(p!=c)
                    delta.append(counts(y,pred,k)[4]-counts(y,prior,k)[4])
                rows.append([rule,period,name,len(people),int(mask.sum()),tp,fp,fn,tn,ba,*ci,int(np.isfinite(individual).sum()),float(np.nanmean(individual)),*change,min(delta),max(delta)])
                # Each point is a distinct score threshold. Resolve ties as a group.
                if period!="personal" or rule!="any":continue
                ground=y[mask];v=s[mask]
                order=np.argsort(-v);a=np.cumsum(ground[order]);b=np.cumsum(~ground[order])
                ends=np.r_[v[order][1:]!=v[order][:-1],True]
                path=np.vstack(([0,0],np.column_stack((a[ends],b[ends]))))
                assert [tp,fp] in path.tolist()
                curves.append(dict(model=name,atZero=path.tolist().index([tp,fp]),path=path.tolist()))
    fields="rule period model children windows TP FP FN TN pooled_BA low95 high95 eligible_children mean_child_BA gained_hits lost_hits added_false_alerts removed_false_alerts min_change_drop_one_child max_change_drop_one_child"
    with (out/"warning-rules.csv").open("w",newline="") as f:
        w=csv.writer(f);w.writerow(fields.split());w.writerows(rows)
    (out/"thresholds.json").write_text(json.dumps(curves,separators=(",",":")))
    return rows

