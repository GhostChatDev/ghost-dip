import numpy as np, pandas as pd, sys
from eng import *
C=load()
A,B=ts(2025,1,1),ts(2026,12,1)
def sig(day=30,ref=3,refkind='c',vol=1e6,low=True,shift=0):
    """refkind 'c': close of row ref ; 'o': open of row ref (=price exactly ref hours after the start)"""
    r=[]
    for s,d in C.items():
        g=d['g']; n=len(g)
        i=day*24+shift                 # the row that starts exactly `day` days after the first hour
        if i+1>=n: continue
        p0=g[ref,3] if refkind=='c' else g[ref,0]
        p=g[i,3]                       # decide at the close of row i, enter at the open of row i+1
        if np.isnan(p) or np.isnan(p0) or np.isnan(g[i+1,0]): continue
        v=np.nansum(g[i-23:i+1,4])
        if v<vol: continue
        if low and not p<p0: continue
        r.append((s,i+1,d['t0']+(i+1)*H,v,p/p0-1))
    return pd.DataFrame(r,columns='sym e t v rel'.split())
def run(S,tp1=.05,tp2=.20,sl=.5,hold=72,mode=0,cost=COST,cap=5,a=A,b=B):
    S=S[(S.t>=a)&(S.t<b)].sort_values(['t','sym'])
    open_=[];R=[]
    for x in S.itertuples():
        d=C[x.sym]; g=d['g']
        open_=[u for u in open_ if u>x.t]
        if len(open_)>=cap: R.append((x.sym,x.t,np.nan,np.nan,np.nan,-1,0,0,np.nan)); continue
        got,fu,xi,k,mfe,mae=short2(g[:,0],g[:,1],g[:,2],g[:,3],d['fr'],x.e,tp1,tp2,sl,hold,mode)
        end=d['t0']+(xi+1)*H
        open_.append(end)
        R.append((x.sym,x.t,got+fu-cost,got,fu,k,end,x.v,mae))
    return pd.DataFrame(R,columns='sym t net gross fund kind end v mae'.split())
def desc(R,txt=''):
    skipped=(R.kind==-1).sum(); r=R[R.kind!=-1]; x=r.net.values
    n=len(x); k=max(1,int(np.ceil(n*.01)))
    q=pd.to_datetime(r.t,unit='s').dt.to_period('Q'); Q=r.net.groupby(q).agg(['size','mean','sum'])
    print(f"{txt}: {n} bets {r.sym.nunique()} coins, skipped by cap {skipped}, won {np.mean(x>0)*100:.1f}%, avg {x.mean()*100:+.3f}%, no best 1% {np.sort(x)[:-k].mean()*100:+.3f}%, median {np.median(x)*100:+.2f}%, worst {x.min()*100:.1f}%, gross {r.gross.mean()*100:+.3f}% fund {r.fund.mean()*100:+.3f}%, quarters>0 {(Q['mean']>0).sum()}/{len(Q)}")
    return Q
if __name__=='__main__':
    print('coins with first hour in 2025-26:',sum(1 for d in C.values() if A-30*86400<=d['t0']<B-30*86400))
    for rk in 'co':
        for shift in (-1,0):
            Q=desc(run(sig(refkind=rk,shift=shift)),f'ref {rk} shift {shift}')
    R=run(sig()); Q=desc(R,'base'); print((Q.assign(mean=Q['mean']*100,sum=Q['sum']*100)).round(2).to_string())
    print(R.kind.value_counts().sort_index()); print(R.sort_values('net').head(12).to_string()); print(R.sort_values('net').tail(6).to_string())
    print('cost 0.3%:'); desc(run(sig(),cost=0.003+0.06/61),'0.3% + fixed'); desc(run(sig(),cost=0.003),'0.3% flat')
