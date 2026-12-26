# TP1 and TP2 on small coins: half sold at TP1, stop of the rest to the entry, rest at TP2. Compared with one target. Picking part only (before 17 Dec).
import numpy as np,sys,warnings;warnings.filterwarnings('ignore')
from build import *
@njit(cache=True)
def ex2(o,h,l,c,e,U1,U2,DN,T,lock):
    # careful: looks at the end of each 5 minutes, sells at the next price. gives the price ratio of both halves. lock = where the stop of the rest goes (1 = entry)
    n=len(c);p=max(o[e],c[e]);r1=0.;st=1-DN
    for j in range(e+1,n):
        r=c[j]/p;k=min(o[j+1]/p,r) if j+1<n else r
        if r<=st: return (r1 if r1>0 else k),k,1. if r1>0 else 0.
        if r1==0. and r>=1+U1:
            r1=k;st=lock
            if r>=1+U2: return k,k,1.
        elif r1>0 and r>=1+U2: return r1,k,1.
        if j-e>=T: return (r1 if r1>0 else k),k,1. if r1>0 else 0.
    r=c[n-1]/p;return (r1 if r1>0 else r),r,-1.
P,Z=build('pick');Q=Z['mcx'];coin=Z['coin'].astype(int);ix=Z['i'].astype(int)
pool_ok=(Z['age']>=24)&(Q>=77e3)&(Z['r1440']>-.4)&(Z['r1440']<1)&(Z['r360'] if 'r360' in Z else Z['r240']>-.25)&(Z['r240']<.6)
def firsts(m):
    out=[];last={}
    for a in np.nonzero(m)[0]:
        if Z['t'][a]-last.get(coin[a],-1e18)>=86400: out.append(a);last[coin[a]]=Z['t'][a]
    return np.array(out)
S={'any allowed moment':firsts(np.ones(len(Q),bool)),'like the pool rule (1 day old and more)':firsts(pool_ok)}
W=[('one target +50%',.5,.5,.2,.8),('TP1 +25%, TP2 +50%',.25,.5,.2,1.),('TP1 +50%, TP2 +100%',.5,1.,.2,1.),('TP1 +50%, TP2 +100%, stop to +25%',.5,1.,.2,1.25),('TP1 +50%, TP2 +200%',.5,2.,.2,1.),('TP1 +25%, TP2 +100%',.25,1.,.2,1.),('TP1 +15%, TP2 +50%',.15,.5,.2,1.),('one target +25%',.25,.25,.2,.8),('TP1 +15%, TP2 +30%, stop -30%',.15,.3,.3,1.)]
for nm,A in S.items():
    print(f'{nm}: {len(A)} trades, {len(set(coin[A]))} coins')
    for w,u1,u2,dn,lock in W:
        r=np.array([ex2(P[coin[a]]['o'],P[coin[a]]['h'],P[coin[a]]['l'],P[coin[a]]['c'],ix[a]+1,u1,u2,dn,576,lock) for a in A]);mc=Q[A];one=u1==u2
        x=.5*net(r[:,0],mc)+.5*net(r[:,1],mc)-(0 if one else .02);y=.5*pool(r[:,0],mc,0)+.5*pool(r[:,1],mc,0)-(0 if one else .02);s=np.sort(x)
        print(f"  {w:36s} reached TP1 {np.mean(r[:,2]>0):.0%}, won {np.mean(x>0):.0%}, coin ${x.mean():+.2f} a trade (w/o best 3 {s[:-3].mean():+.2f}, middle win {np.median(x[x>0]) if (x>0).any() else 0:+.1f}, middle loss {np.median(x[x<=0]):+.1f}) | pool share won {np.mean(y>0):.0%} ${y.mean():+.2f}")
