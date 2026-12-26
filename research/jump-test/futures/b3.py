# B3 (bet on a fall after a jump) and B5 (buy after a fall). Search before 2025 only; "score" runs the frozen ones once.
import numpy as np,time,sys,itertools,json
from b1 import *
from numba import njit,prange
@njit(cache=True)
def one(I,J,O,H,L,C,F,last,take,stop,hold,slots,short,cost):
    n=len(I);out=np.zeros(n);m=0;free=np.zeros(slots,np.int64);who=np.full(slots,-1)
    for a in range(n):
        e=I[a]+1;j=J[a];s=-1;dup=False
        for k in range(slots):
            if free[k]>e and who[k]==j: dup=True
            if free[k]<=e and s<0: s=k
        if dup or s<0 or e>last[j] or not O[e,j]>0: continue
        g,f,h,w=bet(O,H,L,C,F,e,j,take,stop,hold,last[j],short);free[s]=e+h;who[s]=j;out[m]=g+f-cost;m+=1
    return out[:m]
@njit(parallel=True,cache=True)
def sweep(I,J,O,H,L,C,F,last,X,slots,short,cost):
    R=np.zeros((len(X),6))
    for q in prange(len(X)):
        n=one(I,J,O,H,L,C,F,last,X[q,0],X[q,1],int(X[q,2]),slots,short,cost);k=len(n)
        if k<30: R[q,0]=k;continue
        s=np.sort(n);c=max(1,int(np.ceil(k*.01)));R[q,0]=k;R[q,1]=n.mean();R[q,2]=(n>0).mean();R[q,3]=s[:-c].mean();R[q,4]=n.std();R[q,5]=n.mean()/max(n.std(),1e-9)*np.sqrt(k)
    return R
if __name__=='__main__':
    t0=time.time();short=sys.argv[1]=='fall';O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];b=S.index('BTCUSDT');A,B,E=hour(2020,1),hour(2025,1)-170,hour(2026,12)-170
    def ch(w): x=np.full(len(C),np.nan);x[w:]=C[w:,b]/C[:-w,b]-1;return x
    b24,b168=ch(24),ch(168);cond={'any':np.ones(len(C),bool),'Bitcoin up 24h':b24>0,'Bitcoin down 24h':b24<=0,'Bitcoin up 7d':b168>0,'Bitcoin down 7d':b168<=0}
    X=np.array(list(itertools.product((.03,.06,.1,.2,9.),(.05,.1,.15,.3,9.),(4,12,24,72,168))));X=X[~((X[:,0]>1)&(X[:,1]>1)&False)]
    res=[];n=0
    for W in (1,4,12,24):
        Z=zscore(C,W);Z=Z if short else -Z;D=dayvol(V,W)
        for thr in (2,3,4,6,8,12):
            for vol in (1e6,1e7):
                for cn,m in cond.items():
                    I,J,z=signals(Z,D,m,thr,vol,A,B)
                    if len(I)<200: continue
                    R=sweep(I,J,O,H,L,C,F,last,X,2,short,.001+FIX);n+=len(X)
                    for x,r in zip(X,R):
                        if r[0]>=200 and r[3]>0: res.append((r[5],W,thr,vol,cn,*x,*r))
        print(W,'h done',round(time.time()-t0),'s, good so far',len(res),flush=True)
    res.sort(key=lambda r:-r[0]);print('settings tried',n,'; above 0 without the best 1%, with 200+ bets:',len(res))
    for r in res[:12]: print(f"{'jump' if short else 'fall'} over {r[1]}h of {r[2]}x the usual, ${r[3]/1e6:.0f}M+, {r[4]}, take {r[5]:.0%} stop {r[6]:.0%} time {r[7]:.0f}h: {r[8]:.0f} bets, won {r[10]:.0%}, average {r[9]:+.2%}, w/o best 1% {r[11]:+.2%}, t {r[0]:.1f}")
    json.dump([list(map(lambda v:v if isinstance(v,str) else float(v),r)) for r in res[:200]],open(f'b3_{sys.argv[1]}.json','w'))
    w=[r for r in res if r[10]>.6];print('of those that win more than 60%:',len(w))
    for r in w[:5]: print(f"   over {r[1]}h of {r[2]}x, ${r[3]/1e6:.0f}M+, {r[4]}, take {r[5]:.0%} stop {r[6]:.0%} time {r[7]:.0f}h: {r[8]:.0f} bets, won {r[10]:.0%}, average {r[9]:+.2%}, w/o best 1% {r[11]:+.2%}, t {r[0]:.1f}")
    print(round(time.time()-t0),'s')
