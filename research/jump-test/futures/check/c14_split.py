import numpy as np, pandas as pd, json
from eng import *
from c03_rebuild import sig, run, desc
C=load(); TF=set(json.load(open(D+'check1/tradfi.json')))|{k+'USDT' for k in 'BNC BOT BSP QNTX'.split()}
json.dump(sorted(TF),open(D+'check1/tradfi2.json','w'))
S=sig(); R=run(S); R['tf']=R.sym.isin(TF); r=R[R.kind!=-1].copy()
print('all bets by type:'); print(r.groupby('tf').net.agg(['size','mean','median','std',lambda x:(x>0).mean()]))
print('coins only, own cap of 5:'); Q=desc(run(S[~S.sym.isin(TF)]),'coins only'); print((Q['mean']*100).round(2).to_dict(),Q['size'].to_dict())
print('stock-type only, own cap of 5:'); Q=desc(run(S[S.sym.isin(TF)]),'stock-type only'); print((Q['mean']*100).round(2).to_dict(),Q['size'].to_dict())
# pre-2025
P=run(S,a=ts(2019,1,1),b=ts(2025,1,1)); Q=desc(P,'2019-2024'); p=P[P.kind!=-1]
y=pd.to_datetime(p.t,unit='s').dt.year; print((p.groupby(y).net.agg(['size','mean'])*[1,100]).round(2).to_string())
def boot(z,n=20000,seed=1,L=1):
    """resample whole weeks (Monday to Sunday), blocks of L weeks"""
    wk=((z.t.values//86400+3)//7).astype(int); w0=wk.min(); W=wk.max()-w0+1
    s=np.bincount(wk-w0,z.net.values,W); c=np.bincount(wk-w0,minlength=W).astype(float)
    rg=np.random.default_rng(seed); nb=int(np.ceil(W/L)); out=np.empty(n)
    for i in range(n):
        st=rg.integers(0,W,nb); ix=((st[:,None]+np.arange(L))%W).ravel()[:W]
        out[i]=s[ix].sum()/max(1,c[ix].sum())
    return out,W,(c>0).sum()
for nm,z in {'all 2025-26':r,'coins only 2025-26':run(S[~S.sym.isin(TF)]).query('kind!=-1'),'pre-2025':p}.items():
    x=z.net.values
    print(f"-- {nm}: n {len(x)}, mean {x.mean()*100:+.2f}%, sd of one bet {x.std(ddof=1)*100:.1f}%, plain standard error {x.std(ddof=1)/np.sqrt(len(x))*100:.2f}%, t {x.mean()/x.std(ddof=1)*np.sqrt(len(x)):.2f}")
    for L in (1,2,4):
        b,W,nw=boot(z,L=L); q=np.quantile(b,[.025,.05,.5,.95,.975])*100
        print(f"   weeks as blocks of {L}: {W} weeks, {nw} with bets; 95% range {q[0]:+.2f}% to {q[4]:+.2f}%, 90% range {q[1]:+.2f}% to {q[3]:+.2f}%, share of tries at or below zero {np.mean(b<=0)*100:.1f}%")
r.to_pickle(D+'check1/base.pkl')
