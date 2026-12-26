import numpy as np, pandas as pd
from eng import *
from c03_rebuild import sig, run, desc
C=load()
R=run(sig()); r=R[R.kind!=-1].copy()
rows=[]
for s in C:
    d=C[s]; g=d['g']
    rows.append((s,T(d['t0']),d['t0'],T(d['ft0']),(d['t0']-d['ft0'])/3600,g[0,4],np.nansum(g[:24,4]),g[0,0],g[0,1]/g[0,3]-1, np.isnan(g[:800,0]).sum(), (g[:800,4]==0).sum()))
F=pd.DataFrame(rows,columns='sym first t0 fund0 fundlead v1h v24h o0 hl nmiss nzero'.split())
F['bet']=F.sym.isin(r.sym)
print('== coins whose funding record starts more than 1 h BEFORE the first price row (so the first price row is not the listing)')
x=F[F.fundlead>1]
print(len(x),'coins; of these traded in 2025-26:',x.bet.sum())
print(x[(x.t0>=ts(2024,11,25))].to_string())
print('== first row at 00:00:'); print(F[(F.t0%86400)==0].to_string())
print('== bets with missing or zero-volume hours in the first 800 hours'); print(F[F.bet&((F.nmiss>0)|(F.nzero>0))].to_string())
print('== distribution of first-day dollars of bets'); print(F[F.bet].v24h.describe())
print('== bets whose first-day dollars were small (<$3M)'); print(F[F.bet&(F.v24h<3e6)].to_string())
