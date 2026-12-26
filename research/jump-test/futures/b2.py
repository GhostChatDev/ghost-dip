# B2: jump to the strongest coin and move on (long only). Picked before 2025, scored once on 2025-2026.
import numpy as np,time,sys,itertools
from b1 import G,S,first,last,hour,H0,zscore,dayvol,FIX
from numba import njit,prange
@njit(parallel=True,cache=True)
def ranks(R,OK,K,lo): # the K best (or worst) allowed coins of each row
    T,N=R.shape;out=np.full((T,K),-1,np.int32)
    for i in prange(T):
        best=np.full(K,-1e18);who=np.full(K,-1)
        for j in range(N):
            x=R[i,j]
            if not OK[i,j] or x!=x: continue
            if lo: x=-x
            if x<=best[K-1]: continue
            k=K-1
            while k>0 and best[k-1]<x: best[k]=best[k-1];who[k]=who[k-1];k-=1
            best[k]=x;who[k]=j
        out[i]=who
    return out
@njit(cache=True)
def walk(P,I,K,O,C,FC,last,H,cost,end):
    # P[a] = the coins to hold after look I[a]; in at the next open, out at the open H hours later (or where the coin ended). A coin that stays is not sold and bought again.
    m=0;A=np.zeros((len(I)*K,4));held=np.full(K,-1)
    for a in range(len(I)):
        e=I[a]+1;x=min(e+H,end)
        if e>=end: break
        for k in range(K):
            j=P[a,k]
            if j<0 or e>last[j] or not O[e,j]>0: continue
            q=O[x,j] if x<=last[j] else C[last[j],j]
            g=q/O[e,j]-1;f=-(FC[min(x,O.shape[0]-1),j]-FC[e,j]);keep=False
            for h in range(K):
                if held[h]==j: keep=True
            A[m,0]=e;A[m,1]=j;A[m,2]=g+f;A[m,3]=0. if keep else cost;m+=1
        held[:]=P[a]
    return A[:m]
@njit(parallel=True,cache=True)
def rndhold(OK,O,C,FC,last,off,a,b,H,K,tries,seed):
    out=np.zeros(tries)
    for q in prange(tries):
        np.random.seed(seed+q);s=0.;n=0
        for o in off:
            i=a+o
            while i<b-H-1:
                e=i+1;x=min(e+H,b);c=0;tr=0
                while c<K and tr<20000:
                    j=np.random.randint(0,OK.shape[1]);tr+=1
                    if not OK[i,j] or e>last[j] or not O[e,j]>0: continue
                    p=O[x,j] if x<=last[j] else C[last[j],j];s+=p/O[e,j]-1-(FC[min(x,O.shape[0]-1),j]-FC[e,j]);n+=1;c+=1
                i+=H
        out[q]=s/max(n,1)
    return out
if __name__=='__main__':
    t0=time.time();O,C,V,F=[np.array(G[k]) for k in 'OCVF'];D=np.load('d4.npy');T,N=C.shape;OK=(D>=1e6)&(C>0);FC=np.cumsum(F,0,dtype=np.float64).astype(np.float64)
    cs=np.concatenate([np.zeros((1,N)),np.cumsum(V,0,dtype=np.float64)]);SPL=hour(2025,1);END=hour(2026,12)-1
    def chg(L): r=np.full_like(C,np.nan);r[L:]=C[L:]/C[:-L]-1;return r
    def surge(w):
        r=np.full_like(C,np.nan);i=np.arange(200,T);r[200:]=((cs[i+1]-cs[i+1-w])/w)/np.maximum(D[200:]/24,1);return r
    SIG={f'up over {L}h':chg(L) for L in (1,4,12,24,72,168)};SIG.update({f'busy over {w}h':surge(w) for w in (1,4,24)})
    for L,w in ((1,1),(4,4),(24,24)):
        a=SIG[f'up over {L}h'];b=SIG[f'busy over {w}h'];SIG[f'up and busy over {L}h']=np.where(a>0,a*np.log1p(b),np.nan)
    res=[];TOP={}
    for s,R in SIG.items():
        for lo in ((False,True) if 'and' not in s else (False,)): TOP[s,lo]=ranks(R,OK,5,lo)
    print('ranked',len(TOP),'ways',round(time.time()-t0),'s; coins to choose from, middle:',int(np.median(OK[hour(2021,1):SPL].sum(1))),flush=True)
    def run(s,lo,H,K,a,b,cost=.001,off=0): I=np.arange(a+off,b-H-1,H);return walk(TOP[s,lo][I][:,:K],I,K,O,C,FC,last,H,cost,b)
    def stat(r,H):
        n=r[:,2]-r[:,3];q=np.sort(n);k=max(1,int(np.ceil(len(n)*.01)));d=(r[:,0]//24).astype(int);u,ix=np.unique(d,return_inverse=True);dd=np.bincount(ix,n);u,ix=np.unique(r[:,0],return_inverse=True);pr=np.bincount(ix,n)/np.bincount(ix);return dict(n=len(n),avg=n.mean(),win=(n>0).mean(),cut=q[:-k].mean(),day=dd.sum()/((r[-1,0]-r[0,0])/24),sh=pr.mean()/max(pr.std(),1e-9)*np.sqrt(8760/H))
    OFF=lambda H:range(0,H,max(1,H//12))
    def many(s,lo,H,K,a,b,cost=.001):
        T=[stat(run(s,lo,H,K,a,b,cost,o),H) for o in OFF(H)];return {k:(sum(x[k] for x in T) if k=='n' else float(np.mean([x[k] for x in T]))) for k in T[0]}|{'worst':min(x['avg'] for x in T),'starts':len(T)}
    for (s,lo) in TOP:
        for H in (1,4,12,24,72,168):
            for K in (1,2,5):
                t=many(s,lo,H,K,hour(2020,6),SPL);res.append((t['sh'] if t['cut']>0 else t['sh']-100,s,lo,H,K,t))
    res.sort(key=lambda x:-x[0]);print('settings',len(res),'still above 0 after costs without the best 1%:',sum(r[5]['cut']>0 for r in res),'; above 0 on average:',sum(r[5]['avg']>0 for r in res),round(time.time()-t0),'s')
    nm=lambda r:f"{'lowest' if r[2] else 'highest'} {r[1]}, move every {r[3]}h, hold {r[4]}"
    print('\nbefore 2025 (picking):')
    for r in res[:8]: t=r[5];print(f"{nm(r)}: {t['n']} holds, won {t['win']:.0%}, average {t['avg']:+.2%}, without best 1% {t['cut']:+.2%}, score {t['sh']:+.2f}, worst starting hour {t['worst']:+.2%}")
    print('the plain idea, before 2025:')
    for s,H in (('up over 1h',1),('up over 4h',4),('up over 24h',24),('busy over 1h',1),('up and busy over 1h',1),('up over 168h',168)):
        t=many(s,False,H,2,hour(2020,6),SPL);print(f"  highest {s}, move every {H}h, hold 2: {t['n']} holds, won {t['win']:.0%}, average {t['avg']:+.2%}, without best 1% {t['cut']:+.2%}")
    if len(sys.argv)>1:
        w=res[0];s,lo,H,K=w[1:5];t=many(s,lo,H,K,SPL,END);t3=many(s,lo,H,K,SPL,END,.003);print(f"\nSCORE ONCE 2025-2026: {nm(w)}: {t['n']} holds over {t['starts']} starting hours, won {t['win']:.0%}, average {t['avg']:+.2%}, without best 1% {t['cut']:+.2%}, score {t['sh']:+.2f}, worst starting hour {t['worst']:+.2%}; at 0.3% cost {t3['avg']:+.2%}")
        x=rndhold(OK,O,C,FC,last,np.array(list(OFF(H))),SPL,END,H,K,1000,5)-.001
        print(f"random coins at the same times: {x.mean():+.2%}, best 2% over {np.quantile(x,.98):+.2%}; better in {(t['avg']>x).mean():.1%} of 1,000 tries")
        r=np.concatenate([run(s,lo,H,K,SPL,END,.001,o) for o in OFF(H)]);qq=((r[:,0]-SPL)//(91.25*24)).astype(int);n=r[:,2]-r[:,3];print('by quarter from Jan 2025: '+' '.join(f"{n[qq==k].mean():+.1%}" for k in range(8) if (qq==k).any()))
        print('the plain idea, 2025-2026:')
        for s,H in (('up over 1h',1),('up over 4h',4),('up over 24h',24),('busy over 1h',1),('up and busy over 1h',1),('up over 168h',168)):
            t=many(s,False,H,2,SPL,END);print(f"  highest {s}, move every {H}h, hold 2: {t['n']} holds, won {t['win']:.0%}, average {t['avg']:+.2%}, without best 1% {t['cut']:+.2%}")
    print(round(time.time()-t0),'s')
