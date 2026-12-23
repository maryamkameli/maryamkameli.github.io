"""Forecast the 17 ViTPose keypoints in a dancer's recording.
python lab/motion.py /path/to/ballerina_pose.csv
Input is from the Fall 2025 CSCI 5607 project with Aaron Glick. NumPy only.
Coordinate ordering: the CSV's 17 groups of x,y,vx,vy,vt columns.
"""
import sys, json, csv
from pathlib import Path
import numpy as np
root=Path(__file__).parent
pose=np.genfromtxt(sys.argv[1],delimiter=',',skip_header=1).reshape(-1,17,5)[:,:,:2]
valid=np.isfinite(pose).all((1,2)) & ((pose>=0)&(pose<[1920,1080])).all((1,2))
print('rows, in bounds',len(pose),int(valid.sum()))
rows=[]
def forecast(i,k):
    return [pose[i],pose[i]+(pose[i]-pose[i-4])*k/4]
for lag in (1,4,8,12):
    ids=np.array([i for i in range(4,len(pose)-lag) if valid[i] and valid[i-4] and valid[i+lag]])
    truth=pose[ids+lag]
    for name,pred in zip(['Last pose','Linear'],forecast(ids,lag)):
        diff=np.linalg.norm(pred-truth,axis=2).mean(1)
        rows.append([lag,name,len(ids),round(float(np.median(diff)),2),round(float(np.percentile(diff,90)),2)])
print(rows)
with open(root/'motion.csv','w',newline='') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['frames_ahead','method','pairs','median_error_px','p90_error_px'])
    w.writerows(rows)
# One contiguous example with in-frame tracks, chosen for inspection only.
speed=np.linalg.norm(np.diff(pose,axis=0),axis=2).mean(1)
i=next(i for i in range(0,len(pose)-90) if valid[i:i+90].all() and speed[i:i+89].max()<80)
print('example begins at row',i,'range',pose[i:i+90].min((0,1)),pose[i:i+90].max((0,1)))
(root/'pose.json').write_text(json.dumps(dict(start=i,xy=pose[i:i+90].round(1).tolist()),separators=(',',':'))+'\n')
