"""funding: sign, hour, and what a payment exactly at the entry hour would change"""
import numpy as np, pandas as pd
from eng import *
from c03_rebuild import sig, run, desc
C=load(); R=run(sig()); r=R[R.kind!=-1].copy()
print('funding in the result: mean %.4f%% sum %.3f%%  min %.3f%% max %.3f%%'%(r.fund.mean()*100,r.fund.sum()*100,r.fund.min()*100,r.fund.max()*100))
# independent recount straight from the raw funding files, whole position (no halving) and halved
rows=[]
for x in r.itertuples():
    f=np.load(D+'f/'+x.sym+'.npy'); t=f[:,0]; 
    m=(t>x.t+60)&(t<=x.end+60); at=(np.abs(t-x.t)<=60)
    rows.append((x.sym,x.t,x.end,f[m,1].sum(),f[at,1].sum(),m.sum(),x.fund,x.net))
q=pd.DataFrame(rows,columns='sym t end full atentry npay fund net'.split())
print('full-size funding from raw file %.4f%%, paid exactly at the entry minute %.4f%%, payments per bet %.1f, bets with no funding row inside %d'%(q.full.mean()*100,q.atentry.mean()*100,q.npay.mean(),(q.npay==0).sum()))
print('if a payment at the entry minute also counted: avg %.3f%%'%((q.net+q.atentry).mean()*100))
print('if the sign were wrong the average would be %.3f%%'%((q.net-2*q.fund).mean()*100))
print(q.sort_values('fund').head(8).to_string()); 
print('bets with no funding row:'); print(q[q.npay==0].to_string())
print('hours to first payment', )
