import numpy as np, pandas as pd, json
from eng import *
C=load(); r=pd.read_pickle(D+'check1/base.pkl')
print('coins in the bets whose funding record starts more than 1 h before the first price row: funding rates recorded before the first price')
n=0; bad=[]
for s in r.sym:
    d=C[s]; f=np.load(D+'f/'+s+'.npy'); b=f[f[:,0]<d['t0']-60]
    if d['t0']-d['ft0']>3600:
        n+=1; u=np.unique(np.round(b[:,1],8)); 
        if not set(u)<=({0.0,0.0001,0.00005,0.0000125,0.00025}): bad.append((s,T(d['ft0']),T(d['t0']),len(b),b[:6,1].tolist()))
print(n,'coins; with a rate that is not the empty default (a sign that it already traded):',len(bad)); [print('  ',x) for x in bad]
L=r.sym.map(lambda s:(C[s]['t0']-C[s]['ft0'])/3600)
for lim in (1,6,24): print(f'without coins whose funding starts more than {lim} h before the prices: n {(L<=lim).sum()} avg {r[L<=lim].net.mean()*100:+.2f}%; those dropped: {r[L>lim].net.mean()*100:+.2f}%')
# old coins renamed/relisted under a new name (not real new coins): symbols whose first price row coincides with a coin that stopped
ends=[(s,d['t0']+len(d['g'])*H) for s,d in C.items()]
# last hour with volume
lv={s:d['t0']+(np.where(np.nan_to_num(d['g'][:,4])>0)[0][-1])*H for s,d in C.items()}
print('new names that start within 5 days after another coin stopped, with a price close to it or to a round multiple of it:')
for s in r.sym:
    t=C[s]['t0']; p=C[s]['g'][0,0]
    for q,e in lv.items():
        if q!=s and 0<=t-e<=5*86400 and e<ts(2026,11,1):
            i=(e-C[q]['t0'])//H; pq=C[q]['g'][i,3]; k=p/pq
            for m in (1,10,100,1000,.1,.01,.001):
                if abs(k/m-1)<.06: print('  ',s,T(t),'<-',q,'stopped',T(e),'price ratio %.3f'%k,'result %+.2f%%'%(r[r.sym==s].net.iloc[0]*100))
print('names that hint at a rename:', [s for s in r.sym if s in ('SUSDT','AUSDT','SKYUSDT','VANAUSDT','KAIAUSDT','PUNDIXUSDT','RONINUSDT','TOWNSUSDT','XPLUSDT','SKATEUSDT','GRAMUSDT','DODOXUSDT','BROCCOLI714USDT','SYRUPUSDT','PAXGUSDT','XAUTUSDT','FRAXUSDT','MANTRAUSDT')])
