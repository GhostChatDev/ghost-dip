"""plain price change by age of the coin (no exits): is day 30 really different, and in both windows?"""
import numpy as np, pandas as pd
from eng import *
C=load()
# market: equal-weight mean hourly change of coins older than 90 days with $1M/24h  -> cumulative index
t0=min(d['t0'] for d in C.values()); t1=max(d['t0']+len(d['g'])*H for d in C.values()); N=(t1-t0)//H
S=np.zeros(N); K=np.zeros(N)
for s,d in C.items():
    g=d['g']; c=g[:,3]; o=(d['t0']-t0)//H
    r=np.r_[0,np.diff(np.log(c))]; v=pd.Series(np.nan_to_num(g[:,4])).rolling(24).sum().values
    ok=(np.arange(len(c))>=90*24)&(v>=1e6)&~np.isnan(r)&(np.abs(r)<.7)
    i=o+np.where(ok)[0]; S[i]+=np.expm1(r[ok]); K[i]+=1
mk=np.cumsum(np.log1p(np.where(K>0,S/np.maximum(K,1),0)))
np.save(D+'check1/mk.npy',mk); open(D+'check1/mk0','w').write(str(t0))
rows=[]
for w,(a,b) in {'pre':(ts(2019,1,1),ts(2025,1,1)),'test':(ts(2025,1,1),ts(2026,12,1))}.items():
    for low in (1,0):
        for day in range(20,45):
            x=[];y=[]
            for s,d in C.items():
                g=d['g']; i=day*24
                if i+25>=len(g): continue
                t=d['t0']+(i+1)*H
                if not a<=t<b: continue
                if np.nansum(g[i-23:i+1,4])<1e6 or np.isnan(g[i+1,0]) or np.isnan(g[i+24,3]): continue
                if low and not g[i,3]<g[3,3]: continue
                r=g[i+24,3]/g[i+1,0]-1; j=(d['t0']-t0)//H+i
                x.append(r); y.append(r-(np.exp(mk[j+24]-mk[j])-1))
            x=np.array(x); y=np.array(y); rows.append((w,low,day,len(x),x.mean()*100,np.median(x)*100,y.mean()*100,y.mean()/y.std()*np.sqrt(len(y)),np.median(y)*100,(y<0).mean()*100))
X=pd.DataFrame(rows,columns='win low day n mean median exmkt t med_exmkt down%'.split()).round(2)
for low in (1,0):
    a=X[(X.low==low)&(X.win=='pre')].drop(columns=['win','low']).set_index('day'); b=X[(X.low==low)&(X.win=='test')].drop(columns=['win','low']).set_index('day')
    print('24-hour price change that starts at this age; condition lower-than-listing =',low); print(a.join(b,lsuffix='_pre',rsuffix='_test').to_string())
