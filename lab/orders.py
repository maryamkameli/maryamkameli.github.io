"""Generate a first-order balanced schedule for nine conditions. Standard library."""
from itertools import chain
from collections import Counter
import csv
from pathlib import Path
avatars=('Captured','MetaHuman','Stylized')
rooms=('Captured','Modeled','Stylized')
base=(0,1,8,2,7,3,6,4,5)
orders=[[(i+j)%9 for i in pattern] for pattern in (base,base[::-1]) for j in range(9)]*2
assert len(orders)==36 and all(sorted(o)==list(range(9)) for o in orders)
for column in zip(*orders):
    assert set(Counter(column).values())=={4}
pairs=Counter(chain.from_iterable(zip(o,o[1:]) for o in orders))
assert len(pairs)==72 and set(pairs.values())=={4}
with open(Path(__file__).with_name('orders.csv'),'w',newline='') as f:
    out=csv.writer(f,lineterminator='\n')
    out.writerow(['planned_session','order','trial','avatar','room'])
    for i,row in enumerate(orders):
        for j,k in enumerate(row):
            out.writerow([i+1,i%18+1,j+1,avatars[k//3],rooms[k%3]])
