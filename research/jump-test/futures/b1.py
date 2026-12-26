# B1: the fall bet that runs live as practice (FALL2), unchanged, on years it has never seen.
import numpy as np,calendar,time,sys
from grid import H0,HN
from numba import njit,prange
G={k:np.load(f'g_{k}.npy',mmap_mode='r') for k in 'OHLCVF'};S=list(np.load('g_S.npy'));first=np.load('g_first.npy');last=np.load('g_last.npy')
hour=lambda y,m,d=1:calendar.timegm((y,m,d,0,0,0))//3600-H0
@njit(parallel=True,cache=True)
def zscore(C,W):
    T,N=C.shape;Z=np.full((T,N),np.nan,np.float32)
    for j in prange(N):
        r=np.zeros(T);ok=np.zeros(T,np.int64)
        for i in range(1,T):
            a=C[i-1,j];b=C[i,j]
            if a>0 and b>0: r[i]=np.log(b/a);ok[i]=1
        s=np.cumsum(r*r);n=np.cumsum(ok)
        for i in range(168+W+1,T):
            if ok[i] and n[i-W]-n[i-W-168]==168:
                v=np.sqrt((s[i-W]-s[i-W-168])/168)
                if v>0: Z[i,j]=np.log(C[i,j]/C[i-W,j])/(v*np.sqrt(W))
    return Z
@njit(parallel=True,cache=True)
def dayvol(V,W): # dollars a day in the week before the last W hours
    T,N=V.shape;D=np.zeros((T,N),np.float32)
    for j in prange(N):
        s=np.zeros(T+1)
        for i in range(T): s[i+1]=s[i]+V[i,j]
        for i in range(168+W,T): D[i,j]=(s[i-W+1]-s[i-W+1-168])/7
    return D
@njit(cache=True)
def bet(O,H,L,C,F,i,j,take,stop,hold,end,short):
    # in at the open of hour i. gives the move made (before costs), funding, hours held, how: 1 take, 2 stop, 3 time, 4 the coin was taken off
    p=O[i,j];f=0.
    for k in range(i,i+hold):
        if k>end or not C[k,j]>0:
            q=C[k-1,j]/p-1;return (-q if short else q),f,k-i,4
        if k>i: f+=(F[k,j] if short else -F[k,j])*O[k,j]/p # funding is paid at the start of the hour by who is in
        if short:
            if H[k,j]>=p*(1+stop): return -(max(O[k,j],p*(1+stop))/p-1),f,k-i+1,2
            if L[k,j]<=p*(1-take): return take,f,k-i+1,1
        else:
            if L[k,j]<=p*(1-stop): return min(O[k,j],p*(1-stop))/p-1,f,k-i+1,2
            if H[k,j]>=p*(1+take): return take,f,k-i+1,1
    q=C[i+hold-1,j]/p-1;return (-q if short else q),f,hold,3
@njit(cache=True)
def book(I,J,Z,O,H,L,C,F,last,take,stop,hold,slots,short):
    # signals sorted by hour, the biggest first. at most `slots` open, one per coin
    n=len(I);out=np.zeros((n,6));m=0;free=np.zeros(slots,np.int64);who=np.full(slots,-1)
    for a in range(n):
        e=I[a]+1;j=J[a];s=-1;dup=False
        if e>=O.shape[0]: continue
        for k in range(slots):
            if free[k]>e and who[k]==j: dup=True
            if free[k]<=e and s<0: s=k
        if dup or s<0 or e>last[j] or not O[e,j]>0: continue
        g,f,h,w=bet(O,H,L,C,F,e,j,take,stop,hold,last[j],short);free[s]=e+h;who[s]=j;out[m,0]=e;out[m,1]=j;out[m,2]=g;out[m,3]=f;out[m,4]=h;out[m,5]=w;m+=1
    return out[:m]
def signals(Z,D,mask,thr,vol,a,b):
    I,J=np.nonzero((Z[a:b]>thr)&(D[a:b]>=vol)&mask[a:b,None]);I=I+a;z=Z[I,J];o=np.lexsort((-z,I));return I[o],J[o],z[o]
FIX=.04/61
def show(name,r,cost=.001,years=True,out=True):
    n=r[:,2]-cost-FIX+r[:,3];s=np.sort(n);k=max(1,int(np.ceil(len(n)*.01)));t=dict(n=len(n),avg=n.mean(),win=(n>0).mean(),cut=s[:-k].mean(),sd=n.std())
    if out:
        yr=np.array([time.gmtime((x+H0)*3600).tm_year for x in r[:,0]]);print(f"{name}: {len(n)} bets, won {t['win']:.0%}, average {t['avg']:+.2%}, without best 1% {t['cut']:+.2%}, middle {np.median(n):+.2%}, funding {r[:,3].mean():+.3%}, ends: "+' '.join(f"{q} {(r[:,5]==w).mean():.0%}" for q,w in(('take',1),('stop',2),('time',3),('gone',4))))
        if years: print('   '+' | '.join(f"{y}: {(yr==y).sum()} {n[yr==y].mean():+.2%} won {(n[yr==y]>0).mean():.0%}" for y in sorted(set(yr))))
    return n,t
if __name__=='__main__':
    t0=time.time();O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];Z=zscore(C,4);D=dayvol(V,4);np.save('z4.npy',Z);np.save('d4.npy',D)
    b=S.index('BTCUSDT');bt=np.full(len(C),np.nan);bt[24:]=C[24:,b]/C[:-24,b]-1;up=bt>0;print('ready',round(time.time()-t0),'s; coins with $1M a day per year:',{y:int(np.median((D[hour(y,1):hour(y+1,1) if y<2026 else hour(2026,12)]>=1e6).sum(1))) for y in range(2020,2027)})
    A,B=200,hour(2026,6)
    I,J,z=signals(Z,D,up,4,1e6,A,B);print('signals',len(I));r=book(I,J,z,O,H,L,C,F,last,.06,.15,12,2,True);np.save('b1.npy',r)
    n,t=show('B1 main period (to 31 May 2026), 2 places',r);n3,_=show('  at 0.3% cost',r,.003,False)
    ra=book(I,J,z,O,H,L,C,F,last,.06,.15,12,400,True);show('  every signal, no limit on places',ra)
    # random other coin at the same hours
    R=np.random.default_rng(1);E=r[:,0].astype(int);avg=[]
    ok=[np.nonzero((D[e-1]>=1e6)&(O[e]>0)&(last>=e))[0] for e in E]
    for k in range(1000):
        g=[bet(O,H,L,C,F,e,int(c[R.integers(len(c))]),.06,.15,12,HN,True) if len(c) else (0,0,0,0) for e,c in zip(E,ok)] if False else None
        if g is None: break
    @njit(cache=True)
    def rnd(E,st,cn,cc,O,H,L,C,F,last,take,stop,hold,tries,seed,short):
        np.random.seed(seed);out=np.zeros(tries)
        for q in range(tries):
            s=0.
            for a in range(len(E)):
                j=cc[st[a]+np.random.randint(0,cn[a])];g,f,h,w=bet(O,H,L,C,F,E[a],j,take,stop,hold,last[j],short);s+=g+f
            out[q]=s/len(E)
        return out
    cn=np.array([len(c) for c in ok]);st=np.concatenate([[0],np.cumsum(cn)[:-1]]);x=rnd(E,st,cn,np.concatenate(ok),O,H,L,C,F,last,.06,.15,12,1000,3,True)-.001-FIX
    print(f'random other coin, same hours: average {x.mean():+.2%}, best 2% over {np.quantile(x,.98):+.2%}; the rule is better in {(t["avg"]>x).mean():.1%} of tries')
    print('later part, 1 Jun - 30 Nov 2026 (overlaps the time it was picked on):');I,J,z=signals(Z,D,up,4,1e6,B,hour(2026,12)-13);show('  Binance prices',book(I,J,z,O,H,L,C,F,last,.06,.15,12,2,True),years=False)
    print(round(time.time()-t0),'s')
