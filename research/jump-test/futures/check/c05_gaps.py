import numpy as np, pandas as pd
from eng import *
C=load()
print('== coins with gaps of over 24 hours in the price file (possible relisting inside one file)')
for s,d in C.items():
    m=np.isnan(d['g'][:,0]).astype(int)
    if m.sum()>=24:
        dd=np.diff(np.r_[0,m,0]); a=np.where(dd==1)[0]; b=np.where(dd==-1)[0]
        for i,j in zip(a,b):
            if j-i>=24: print(s,'first',T(d['t0']),'gap',T(d['t0']+i*H),'->',T(d['t0']+j*H),j-i,'h; close before',d['g'][i-1,3],'open after',d['g'][j,0])
print('== long runs of zero volume followed by trading again (taken off and listed again under the same name)')
for s,d in C.items():
    z=(np.nan_to_num(d['g'][:,4])==0).astype(int)
    dd=np.diff(np.r_[0,z,0]); a=np.where(dd==1)[0]; b=np.where(dd==-1)[0]
    for i,j in zip(a,b):
        if j-i>=24 and j<len(z): print(s,'first',T(d['t0']),'dead',T(d['t0']+i*H),'->',T(d['t0']+j*H),j-i,'h; close before',d['g'][i-1,3],'open after',d['g'][j,0],'dollars in next 24h %.0f'%np.nansum(d['g'][j:j+24,4]))
print('== funding holes: funding jumps over 24 h while the coin trades')
n=0
for s,d in C.items():
    fc=d['fc']; k=np.where(fc>0)[0]
    if len(k)<2: continue
    g=np.diff(k)
    for i in np.where(g>24)[0]:
        n+=1; print(s,T(d['t0']+k[i]*H),'->',T(d['t0']+k[i+1]*H),g[i],'h')
print(n)
print('== hours holding two or more funding payments', sum((d['fc']>1).sum() for d in C.values()))
for s,d in C.items():
    if (d['fc']>1).sum(): print(s,(d['fc']>1).sum(),T(d['t0']+np.where(d['fc']>1)[0][0]*H), end='; ')
