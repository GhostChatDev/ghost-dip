# The frozen new-coin bet (B6b) on 1-25 December 2026: days that were in no file when the rule was picked or scored. Hourly day files from the same store.
import numpy as np,time,io,zipfile,datetime as dt,concurrent.futures as cf
from dl import get,B
from b1 import *
from tp import bet2
import pandas as pd
O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];T0=hour(2026,12)
ev=first+720 # 30 days after the first hour
J=[j for j in range(len(S)) if ev[j]>=T0-1 and ev[j]<T0+25*24 and last[j]>=T0-3];print('coins that turn 30 days old on 1-25 December',len(J),flush=True)
days=[(dt.date(2026,12,1)+dt.timedelta(d)).isoformat() for d in range(25)]
def day(a):
    s,d=a;b=get(B+f'data/futures/um/daily/klines/{s}/1h/{s}-1h-{d}.zip')
    if not b: return s,None
    z=zipfile.ZipFile(io.BytesIO(b));t=z.read(z.namelist()[0]);h=0 if not t[:1].isdigit() else None
    return s,pd.read_csv(io.BytesIO(t),header=h,usecols=[0,1,2,3,4,7]).to_numpy(float)
R={}
with cf.ThreadPoolExecutor(40) as ex:
    for s,a in ex.map(day,[(S[j],d) for j in J for d in days]):
        if a is not None: R.setdefault(s,[]).append(a)
N=25*24;res=[];why={}
for j in J:
    s=S[j]
    if s not in R: why['no prices in December']=why.get('no prices in December',0)+1;continue
    a=np.concatenate(R[s]);i=(a[:,0]/1000//3600).astype(int)-H0-T0;k=(i>=0)&(i<N);a,i=a[k],i[k];o,h,l,c,v=[np.full(N,np.nan) for _ in range(5)];v[:]=0;o[i],h[i],l[i],c[i],v[i]=a[:,1],a[:,2],a[:,3],a[:,4],a[:,5]
    e=ev[j]-T0;vv=np.concatenate([V[T0-48:T0,j],v]);cc=np.concatenate([C[T0-48:T0,j],c]);vol=vv[e+48-24:e+48+1].sum();now=cc[e+48];base=C[first[j]+3,j]
    if not now<base: why['not lower than at listing']=why.get('not lower than at listing',0)+1;continue
    if vol<1e6: why['under $1M a day']=why.get('under $1M a day',0)+1;continue
    if e+1+72>N: why['not finished yet']=why.get('not finished yet',0)+1;continue
    A=[x.reshape(-1,1) for x in (o,h,l,c)];r=bet2(*A,np.zeros((N,1)),e+1,0,.05,.2,.5,72,N-1,True,True);res.append((s,e,r[0]-.001-.06/61,r[3],r[4],r[2]))
n=np.array([x[2] for x in res]);print('left out',why);print(f'{len(n)} bets, won {np.mean(n>0):.0%}, average {n.mean():+.2%} (funding not counted), worst {n.min():+.0%}, best {n.max():+.0%}')
print(' '.join(f"{x[0][:-4]} {x[2]:+.1%}" for x in sorted(res,key=lambda x:x[1])))
