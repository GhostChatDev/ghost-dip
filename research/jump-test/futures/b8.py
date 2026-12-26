# B8: the slow jump of test 41 with a bet against the weakest coins beside it. C1 has nothing to choose; C2 is picked before 2025 and scored once.
import numpy as np,time,sys
from b1 import G,first,hour,dayvol,FIX
from b2 import ranks
from numba import njit,prange
@njit(cache=True)
def walk2(PL,PS,I,K,O,C,FC,last,H,cost,end):
    # PL[a] = coins to bet on a rise after look I[a], PS[a] = on a fall. In at the next open, out at the open H hours later (or where the coin ended).
    # A coin that stays on its side is not closed and opened again.
    m=0;A=np.zeros((len(I)*2*K,6));hl=np.full(K,-1);hs=np.full(K,-1)
    for a in range(len(I)):
        e=I[a]+1;x=min(e+H,end)
        if e>=end: break
        for side in (1,-1):
            for k in range(K):
                j=PL[a,k] if side==1 else PS[a,k]
                if j<0 or e>last[j] or not O[e,j]>0: continue
                q=O[x,j] if x<=last[j] else C[last[j],j]
                g=side*(q/O[e,j]-1);f=-side*(FC[min(x,O.shape[0]-1),j]-FC[e,j]);keep=False
                for h in range(K):
                    if (hl[h] if side==1 else hs[h])==j: keep=True
                A[m,0]=e;A[m,1]=j;A[m,2]=g+f;A[m,3]=0. if keep else cost;A[m,4]=side;A[m,5]=a;m+=1
        hl[:]=PL[a];hs[:]=PS[a]
    return A[:m]
@njit(parallel=True,cache=True)
def rnd2(OK,O,C,FC,last,off,a,b,H,K,tries,seed):
    # random coins at the same times, as many rises and as many falls
    out=np.zeros(tries)
    for q in prange(tries):
        np.random.seed(seed+q);s=0.;n=0
        for o in off:
            i=a+o
            while i<b-H-1:
                e=i+1;x=min(e+H,b)
                for side in (1,-1):
                    c=0;tr=0
                    while c<K and tr<20000:
                        j=np.random.randint(0,OK.shape[1]);tr+=1
                        if not OK[i,j] or e>last[j] or not O[e,j]>0: continue
                        p=O[x,j] if x<=last[j] else C[last[j],j];s+=side*(p/O[e,j]-1-(FC[min(x,O.shape[0]-1),j]-FC[e,j]));n+=1;c+=1
                i+=H
        out[q]=s/max(n,1)
    return out
if __name__=='__main__':
    t0=time.time();O,C,V,F=[np.array(G[k]) for k in 'OCVF'];D=dayvol(V,4);T,N=C.shape;OK=(D>=1e6)&(C>0)&(V>0);FC=np.cumsum(F,0,dtype=np.float64)
    # the monthly files go on after the exchange closed a future (the last price, no trade): a future is over after its last trade
    last=np.where((V>0).any(0),T-1-np.argmax(V[::-1]>0,axis=0),-1)
    SPL=hour(2025,1);END=hour(2026,12)-1;A=hour(2020,6);base=.001+FIX
    TOP={}
    for L in (72,168,336):
        R=np.full_like(C,np.nan);R[L:]=C[L:]/C[:-L]-1;TOP[L]=(ranks(R,OK,10,False),ranks(R,OK,10,True))
    OFF=lambda H:range(0,H,max(1,H//12))
    def run(L,H,K,a,b,cost,off): I=np.arange(a+off,b-H-1,H);return walk2(TOP[L][0][I][:,:K],TOP[L][1][I][:,:K],I,K,O,C,FC,last,H,cost,b)
    def stat(r,H):
        n=r[:,2]-r[:,3];q=np.sort(n);c=max(1,int(np.ceil(len(n)*.01)));u,ix=np.unique(r[:,5],return_inverse=True);pr=np.bincount(ix,n)/np.bincount(ix);look=np.bincount(ix,n)
        d=(r[:,0]//24).astype(int);u,ix=np.unique(d,return_inverse=True);dd=np.bincount(ix,n)
        return dict(n=len(n),avg=n.mean(),win=(n>0).mean(),cut=q[:-c].mean(),days_up=(dd>0).mean(),looks_up=(look>0).mean(),sh=pr.mean()/max(pr.std(),1e-9)*np.sqrt(8760/H),
            rise=n[r[:,4]>0].mean(),fall=n[r[:,4]<0].mean(),cost=r[:,3].mean(),worst=n.min())
    def many(L,H,K,a,b,cost=base):
        X=[stat(run(L,H,K,a,b,cost,o),H) for o in OFF(H)];out={k:float(np.mean([x[k] for x in X])) for k in X[0]}
        return out|{'n':sum(x['n'] for x in X),'starts':len(X),'worst':min(x['worst'] for x in X),'worst_start':min(x['avg'] for x in X)}
    res=[]
    for L in (72,168,336):
        for H in (24,72,168):
            for K in (2,5,10):
                t=many(L,H,K,A,SPL);res.append((t['cut']>0,t['sh'],L,H,K,t))
    nm=lambda L,H,K:f'look back {L}h, move every {H}h, {K} a side'
    line=lambda t:f"{t['n']} holds over {t['starts']} starting hours, won {t['win']:.0%} of holds, {t['days_up']:.0%} of days, {t['looks_up']:.0%} of looks, average {t['avg']:+.2%} a hold (rises {t['rise']:+.2%}, falls {t['fall']:+.2%}), without best 1% {t['cut']:+.2%}, score {t['sh']:+.2f}, worst hold {t['worst']:+.0%}, worst starting hour {t['worst_start']:+.2%}"
    print('before 2025 (picking):')
    for r in sorted(res,key=lambda x:(-x[0],-x[1])): print(f"  {nm(r[2],r[3],r[4])}: {line(r[5])}")
    pool=[r for r in res if r[0]];best=max(pool,key=lambda r:r[1]) if pool else None
    print(f"C2 {'frozen: '+nm(*best[2:5]) if best else 'not picked: none qualifies'} ({len(pool)} of {len(res)} settings above 0 without their best 1%)")
    print('C1 before 2025:',line(many(168,24,2,A,SPL)))
    if len(sys.argv)>1:
        for name,(L,H,K) in [('C1',(168,24,2))]+([('C2',best[2:5])] if best else []):
            t=many(L,H,K,SPL,END);t3=many(L,H,K,SPL,END,base+.002)
            x=rnd2(OK,O,C,FC,last,np.array(list(OFF(H))),SPL,END,H,K,1000,7)-t['cost'] # the random coins pay the same cost on average
            r=np.concatenate([run(L,H,K,SPL,END,base,o) for o in OFF(H)]);qq=((r[:,0]-SPL)//(91.25*24)).astype(int);n=r[:,2]-r[:,3];Q=[n[qq==k].mean() for k in range(8) if (qq==k).any()]
            marks=[t['avg']>0 and t['cut']>0,(t['avg']>x).mean()>=.98,t3['avg']>0,sum(q>0 for q in Q)>len(Q)/2]
            print(f"\nSCORE ONCE 2025-2026, {name} ({nm(L,H,K)}): {line(t)}\n    random coins at the same times {x.mean():+.2%}, best 2% over {np.quantile(x,.98):+.2%}, better in {(t['avg']>x).mean():.1%}; at 0.3% cost {t3['avg']:+.2%}\n    by quarter from Jan 2025: {' '.join(f'{q:+.1%}' for q in Q)}\n    marks {[bool(m) for m in marks]} -> {'PASS' if all(marks) else 'FAIL'}",flush=True)
    print(round(time.time()-t0),'s')
