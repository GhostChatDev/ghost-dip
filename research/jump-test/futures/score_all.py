import numpy as np,time,sys
from b1 import *
from tp import bet2,one2
import b6
from numba import njit,prange
t0=time.time();O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];b6.V=V;b=S.index('BTCUSDT');A,B=hour(2025,1),hour(2026,12)
def ch(w): x=np.full(len(C),np.nan);x[w:]=C[w:,b]/C[:-w,b]-1;return x
b24,b168=ch(24),ch(168);D4=dayvol(V,4)
@njit(parallel=True,cache=True)
def rnd(E,st,cn,cc,O,H,L,C,F,last,t1,t2,stop,hold,short,be,tries):
    out=np.zeros(tries)
    for q in prange(tries):
        np.random.seed(100+q);s=0.
        for a in range(len(E)):
            j=cc[st[a]+np.random.randint(0,cn[a])];g,f,h,w,half=bet2(O,H,L,C,F,E[a],j,t1,t2,stop,hold,last[j],short,be);s+=g+f
        out[q]=s/len(E)
    return out
def sig(W,thr,vol,cond,short): Z=zscore(C,W);I,J,z=signals(Z if short else -Z,dayvol(V,W),cond,thr,vol,A,B);return I,J
any_=np.ones(len(C),bool)
P=[('B3a',sig(1,12,1e6,b24>0,True),(.2,.2,9.,24,True,False),2),('B3b',sig(1,12,1e6,b24>0,True),(.2,.2,.15,24,True,False),2),
   ('B5a',sig(4,8,1e7,any_,False),(.06,.06,9.,4,False,False),2),('B5b',sig(1,2,1e6,b24<=0,False),(.1,.1,.3,168,False,False),2),
   ('B6a',b6.events(1,'Bitcoin up 7d',C,None,first,last,b168,A,B),(.2,.2,.15,168,True,False),5),('B6b',b6.events(30,'coin down since listed',C,None,first,last,b168,A,B),(.05,.2,.5,72,True,True),5)]
for nm,(I,J),(t1,t2,sl,h,short,be),slots in P:
    k=I+h<B;I,J=I[k],J[k];cost=.001+FIX+(.02/61 if t1!=t2 else 0);r=one2(I,J,O,H,L,C,F,last,t1,t2,sl,h,slots,short,be,cost);n=r[:,2];s=np.sort(n);c=max(1,int(np.ceil(len(n)*.01)));q=((r[:,0]-A)/(91.31*24)).astype(int)
    qs=[(n[q==i].mean(),(q==i).sum()) for i in range(8)];good=[x for x,m in qs if m>=10];E=r[:,0].astype(int);ok=[np.nonzero((D4[e-1]>=1e6)&(O[e]>0)&(last>=e))[0] for e in E];cn=np.array([len(x) for x in ok]);st=np.concatenate([[0],np.cumsum(cn)[:-1]])
    x=rnd(E,st,cn,np.concatenate(ok),O,H,L,C,F,last,t1,t2,sl,h,short,be,1000)-cost;eq=np.cumsum(n);dd=(np.maximum.accumulate(np.concatenate([[0],eq]))[1:]-eq).max()
    m=[n.mean()>0 and s[:-c].mean()>0,sum(g>0 for g in good)>len(good)/2,(n.mean()>x).mean()>=.98,n.mean()-.002>0]
    print(f"{nm}: {len(n)} bets on {len(set(r[:,1]))} coins, won {np.mean(n>0):.0%}, average {n.mean():+.2%}, w/o best 1% {s[:-c].mean():+.2%}, middle {np.median(n):+.2%}, worst {n.min():+.0%}, deepest fall {dd:.0%} of one stake, t {n.mean()/n.std()*len(n)**.5:.1f}\n    quarters {' '.join(f'{a:+.1%}({m_})' for a,m_ in qs)}\n    another coin, same hours {x.mean():+.2%}, best 2% over {np.quantile(x,.98):+.2%}, better in {(n.mean()>x).mean():.1%}; at 0.3% cost {n.mean()-.002:+.2%} | marks {m} -> {'PASS' if all(m) else 'FAIL'}",flush=True)
    np.save(f'score_{nm}.npy',r)
print(round(time.time()-t0),'s')
