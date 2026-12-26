import numpy as np, pandas as pd, itertools, time
import numba as nb
from eng import *
C=load(); names=list(C)
# flat arrays
off=np.zeros(len(names)+1,np.int64)
for i,s in enumerate(names): off[i+1]=off[i]+len(C[s]['g'])
G=np.concatenate([C[s]['g'] for s in names]); FR=np.concatenate([C[s]['fr'] for s in names]); T0=np.array([C[s]['t0'] for s in names])
O,Hi,L,Cl,V=[G[:,k].copy() for k in range(5)]
@nb.njit(cache=True)
def one(o,h,l,c,fr,e,end,E,tp1,tp2,sl):
    q=1.0; got=0.0; fu=0.0; hit=False; lc=E
    for i in range(e,end+1):
        if np.isnan(o[i]): continue
        if i>e: fu+=q*fr[i]
        lc=c[i]; st=E if hit else E*(1+sl)
        if h[i]>=st: return got+q*(1-st/E)+fu,i
        if not hit:
            if l[i]<=E*(1-tp1):
                got+=0.5*tp1; q=0.5; hit=True
                if l[i]<=E*(1-tp2): return got+0.5*tp2+fu,i
                if c[i]>=E: return got+fu,i
        elif l[i]<=E*(1-tp2): return got+0.5*tp2+fu,i
    return got+q*(1-lc/E)+fu,end
@nb.njit(cache=True,parallel=True)
def grid(o,h,l,c,fr,en,ends,tt,P,cost,cap):
    n=len(en); m=len(P); out=np.full((m,n),np.nan)
    for p in nb.prange(m):
        tp1,tp2,sl,hold=P[p,0],P[p,1],P[p,2],int(P[p,3])
        op=np.full(cap,-1.0)
        for j in range(n):
            f=-1
            for z in range(cap):
                if op[z]<=tt[j]: f=z; break
            if f<0: continue
            last=min(en[j]+hold-1,ends[j])
            r,xi=one(o,h,l,c,fr,en[j],last,o[en[j]],tp1,tp2,sl)
            op[f]=tt[j]+(xi-en[j]+1)*3600.0
            out[p,j]=r-cost
    return out
def signals(day,low,a,b,vol=1e6,ref=3,cls=None):
    r=[]
    for k,s in enumerate(names):
        n=off[k+1]-off[k]; i=int(day*24)
        if i+1>=n: continue
        t=T0[k]+(i+1)*H
        if t<a or t>=b: continue
        g=off[k]+i
        if np.isnan(Cl[g]) or np.isnan(O[g+1]): continue
        if np.nansum(V[g-23:g+1])<vol: continue
        rel=Cl[g]/Cl[off[k]+ref]-1
        if low==1 and not rel<0: continue
        if low==-1 and not rel>=0: continue
        if cls is not None and not cls(s): continue
        r.append((t,k,g+1,off[k+1]-1,rel))
    r.sort(key=lambda x:(x[0],names[x[1]]))
    return np.array([x[2] for x in r]),np.array([x[3] for x in r]),np.array([x[0] for x in r],float),np.array([x[1] for x in r]),np.array([x[4] for x in r])
WIN={'pre':(ts(2019,1,1),ts(2025,1,1)),'test':(ts(2025,1,1),ts(2026,12,1))}
if __name__=='__main__':
    DAY=[20,22,24,26,28,29,30,31,32,34,36,38,40]; TP1=[.03,.05,.07,.10]; TP2=[.10,.15,.20,.25,.30,.40]; SL=[.15,.25,.35,.50,.75,1.0]; HO=[24,48,72,96,120,168]
    P=np.array([(a,b,c,d) for a in TP1 for b in TP2 for c in SL for d in HO if a<b])
    res=[]; t=time.time()
    for w,(a,b) in WIN.items():
        for low in (1,0,-1):
            for day in DAY:
                en,ends,tt,ks,rel=signals(day,low,a,b)
                M=grid(O,Hi,L,Cl,FR,en,ends,tt,P,COST,5)
                qq=pd.to_datetime(tt,unit='s').to_period('Q').astype(str).values
                uq=np.unique(qq); Qm=np.array([np.nanmean(M[:,qq==u],1) for u in uq])
                n=(~np.isnan(M)).sum(1); av=np.nanmean(M,1); sd=np.nanstd(M,1); 
                srt=np.sort(np.where(np.isnan(M),-9,M),1); 
                for p in range(len(P)):
                    k=max(1,int(np.ceil(n[p]*.01))); v=srt[p]; v=v[v>-8]
                    res.append((w,low,day,*P[p],n[p],av[p],v[:-k].mean(),sd[p],(v>0).mean(),(Qm[:,p]>0).sum(),len(uq),v[0]))
    X=pd.DataFrame(res,columns='win low day tp1 tp2 sl hold n avg avg99 sd won qpos nq worst'.split()); X.to_pickle(D+'check1/grid.pkl')
    print(len(P),'exits x',len(DAY),'days x 3 conditions x 2 windows',round(time.time()-t,1),'s')
    b=X[(X.tp1==.05)&(X.tp2==.2)&(X.sl==.5)&(X.hold==72)]
    print(b[(b.win=='test')].assign(avg=b.avg*100,avg99=b.avg99*100,won=b.won*100).round(3)[['low','day','n','avg','avg99','won','qpos','nq','worst']].to_string())
