# Which signs tell beforehand that a coin rises 50% before it falls 20%? Picking part only (before 17 Dec).
# One trade per coin per 24 h, the first moment that fits. All costs off. Every pair of signs x every way of selling, then a third sign.
import sys,time,numpy as np
from build import *
from numba import njit,prange
import warnings;warnings.filterwarnings('ignore')
P,Z=build('pick');Q=Z['mcx'];NX=len(EX)
o=np.lexsort((Z['t'],Z['coin']));Z={k:v[o] for k,v in Z.items()};Q=Z['mcx'];coin=Z['coin'].astype(np.int64);t=Z['t'];day=(t//86400).astype(np.int64)
def money(R,W):
    x=net(R.astype(float),Q[:,None]);x[W==0]=np.nan;return x.astype(np.float32)
U=money(Z['RU'],Z['WU']);K=money(Z['RC'],Z['WC']);AV=((U+K)/2).astype(np.float32) # half way between the two ways of filling
FF=FE+['breadth','alive'];conds=[];M=[]
for f in FF:
    for q in np.unique(np.quantile(Z[f],[.1,.2,.33,.5,.67,.8,.9])):
        for s in(1,-1):
            m=(Z[f]>=q) if s>0 else (Z[f]<=q)
            if 0.05<m.mean()<.97: conds.append((f,s,float(q)));M.append(m)
M=np.array(M);print('coins',len(P),'with moments',len(set(coin)),'moments',len(coin),'signs',len(conds),'ways of selling',NX,flush=True)
@njit(cache=True)
def picks(m,coin,t):
    n=len(m);out=np.zeros(n,np.int64);k=0;lc=-1;lt=-1e18
    for a in range(n):
        if not m[a]: continue
        if coin[a]!=lc or t[a]-lt>=86400: out[k]=a;k+=1;lc=coin[a];lt=t[a]
    return out[:k]
@njit(cache=True)
def score(ix,X,coin,nx,minn,minc):
    # best way of selling for these trades: average without the 3 best, over its spread, times the root of the number
    bs=-1e9;bb=-1;ba=0.;bn=0
    for b in range(nx):
        n=0;s=0.;s2=0.;a1=-1e9;a2=-1e9;a3=-1e9;c=0;lc=-1
        for a in ix:
            x=X[a,b]
            if x!=x: continue
            n+=1;s+=x;s2+=x*x
            if coin[a]!=lc: c+=1;lc=coin[a]
            if x>a1: a3=a2;a2=a1;a1=x
            elif x>a2: a3=a2;a2=x
            elif x>a3: a3=x
        if n<minn or c<minc: continue
        av=s/n;cut=(s-a1-a2-a3)/(n-3);sd=np.sqrt(max(s2/n-av*av,1e-9));sc=cut/sd*np.sqrt(n)
        if sc>bs: bs=sc;bb=b;ba=av;bn=n
    return np.array([bs,float(bb),ba,float(bn)])
@njit(parallel=True,cache=True)
def pairs(M,I,J,X,coin,t,nx,minn,minc):
    n=len(I);out=np.zeros((n,4))
    for k in prange(n):
        m=M[I[k]]&M[J[k]] if J[k]>=0 else M[I[k]].copy();ix=picks(m,coin,t);out[k,0]=-1e9
        if len(ix)>=minn: out[k]=score(ix,X,coin,nx,minn,minc)
    return out
T0=time.time();MINN,MINC=int(sys.argv[1]),int(sys.argv[2]);n=len(conds);I,J=np.triu_indices(n,1);I=np.concatenate([np.arange(n),I]);J=np.concatenate([np.full(n,-1),J])
fi=np.array([FF.index(c[0]) for c in conds]);ok=(J<0)|(fi[I]!=fi[np.maximum(J,0)])|True
r=pairs(M,I,J,AV,coin,t,NX,MINN,MINC);print('sets of signs',len(I),'x',NX,'ways =',len(I)*NX,round(time.time()-T0),'s; with a positive average (without the best 3):',int((r[:,0]>0).sum()),flush=True)
top=np.argsort(-r[:,0])[:40];name=lambda c:f"{c[0]}{'>=' if c[1]>0 else '<='}{c[2]:.3g}"
def line(ids,b):
    m=np.logical_and.reduce([M[i] for i in ids]);ix=picks(m,coin,t);u=U[ix,b];k=K[ix,b];q=~np.isnan(u);u,k=u[q],k[q];e=EX[b];s=np.sort(u);return f"{' & '.join(name(conds[i]) for i in ids)} | sell +{e[0]:.0%}/-{e[1]:.0%}/{e[2]/12:.0f}h/trail{e[3]:.0%} | {len(u)} trades {len(set(coin[ix][q]))} coins {len(set(day[ix][q]))} days, won {np.mean(u>0):.0%}, usual ${u.mean():+.2f} (w/o best 3 {s[:-3].mean():+.2f}), careful ${k.mean():+.2f}"
for k in top[:15]: print(line([I[k]]+([J[k]] if J[k]>=0 else []),int(r[k,1])))
# a third sign on the best 400 pairs
b4=np.argsort(-r[:,0])[:400];b4=b4[(J[b4]>=0)&(r[b4,0]>-1e8)];
@njit(parallel=True,cache=True)
def triples(M,I,J,X,coin,t,nx,minn,minc):
    n=len(I);c=len(M);out=np.zeros((n*c,4))
    for q in prange(n*c):
        k=q//c;h=q%c;m=M[I[k]]&M[J[k]]&M[h];ix=picks(m,coin,t);out[q,0]=-1e9
        if len(ix)>=minn: out[q]=score(ix,X,coin,nx,minn,minc)
    return out
r3=triples(M,I[b4],J[b4],AV,coin,t,NX,MINN,MINC);print('three signs',len(r3),'x',NX,round(time.time()-T0),'s; positive',int((r3[:,0]>0).sum()))
seen=set();c=0
for q in np.argsort(-r3[:,0]):
    k=q//len(M);h=q%len(M);ids=tuple(sorted((I[b4][k],J[b4][k],h)))
    if ids in seen: continue
    seen.add(ids);print(line(list(ids),int(r3[q,1])));c+=1
    if c>=12: break
np.savez('data/pick_search.npz',r=r,I=I,J=J,r3=r3,b4=b4)
