"""steadier estimate: average over many entry hours around day 30 for every coin, weeks resampled; and how far price runs past the 50% stop"""
import numpy as np, pandas as pd, json
from c09_grid import *
P=np.array([(.05,.2,.5,72.)]); TF=set(json.load(open(D+'check1/tradfi2.json')))
def table(w,offs,cls=None):
    T_={}
    for h in offs:
        en,ends,tt,ks,rel=signals(30+h/24,1,*WIN[w],cls=cls); x=grid(O,Hi,L,Cl,FR,en,ends,tt,P,COST,5)[0]
        T_[h]=pd.Series(x,index=[names[k] for k in ks])
    return pd.DataFrame(T_)
def boot(num,den,wk,n=20000,seed=5):
    w0=wk.min(); W=int(wk.max()-w0+1); s=np.bincount(wk-w0,num,W); c=np.bincount(wk-w0,den,W); rg=np.random.default_rng(seed); ix=rg.integers(0,W,(n,W)); return s[ix].sum(1)/c[ix].sum(1)
for w in ('pre','test'):
    for nm,cls in (('all',None),('real coins',lambda s:s not in TF)):
        for lab,offs in (('day 28 to 31, every hour',range(-48,25)),('day 29.5 to 30.5',range(-12,13)),('the first 12 hours after the rule time',range(0,13)),('day 20 to 27',range(-240,-71,3)),('day 34 to 41',range(96,265,3))):
            X=table(w,offs,cls); t0=np.array([C[s]['t0'] for s in X.index]); wk=((t0//86400+30+3)//7).astype(int); num=X.sum(1).values; den=X.notna().sum(1).values.astype(float); b=boot(num,den,wk); q=np.quantile(b,[.025,.975])*100
            hm=X.mean()*100
            print(f'{w:4s} {nm:10s} {lab:40s} average {num.sum()/den.sum()*100:+.2f}%  weeks resampled 95% {q[0]:+.2f} to {q[1]:+.2f}  <=0: {np.mean(b<=0)*100:.1f}%   (single entry hours from {hm.min():+.2f} to {hm.max():+.2f})')
# distance past the stop, all coins in their first 90 days, any entry day 10..60, test window
ov=[];cl=[]
for day in range(10,61):
    en,ends,tt,ks,rel=signals(day,1,*WIN['test'])
    for e,z in zip(en,ends):
        E=O[e]
        for i in range(e,min(e+72,z+1)):
            if L[i]<=E*.95: break
            if Hi[i]>=1.5*E: ov.append(Hi[i]/(1.5*E)-1); cl.append(Cl[i]/(1.5*E)-1); break
ov=np.array(ov)*100; cl=np.array(cl)*100; print('hours that hit the 50%% stop: %d; high of that hour past the stop: median %.1f%%, 90th %.1f%%, max %.1f%%; close of that hour vs the stop: median %+.1f%%, 90th %+.1f%%'%(len(ov),np.median(ov),np.quantile(ov,.9),ov.max(),np.median(cl),np.quantile(cl,.9)))
r=pd.read_pickle(D+'check1/base.pkl'); hrs=(r.end-r.t)/3600; print('hours held: mean %.0f; average number open %.2f; share of days with nothing open %.0f%%'%(hrs.mean(),hrs.sum()/(699*24), 100*np.mean([not ((r.t<=t)&(r.end>t)).any() for t in range(ts(2025,1,1),ts(2026,12,1),3600)])))
