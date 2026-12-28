#!/usr/bin/env python3
"""The test of README.md. Use: python3 jump.py DATADIR [score]"""
import json,sys,time
import numpy as np
D=sys.argv[1];H0=1567296000//3600;COST=.002
hour=lambda y,m=1:int((time.mktime((y,m,1,0,0,0,0,0,0))-time.timezone)//3600)-H0
S=[str(x) for x in np.load(D+'/g_S.npy')];spot=json.load(open(D+'/spotmap.json'));J=[i for i,s in enumerate(S) if s in spot]
O,H,L,C,V,K,F,B=(np.array(np.load(f'{D}/g_{k}.npy',mmap_mode='r')[:,J]) for k in 'OHLCVKFB');T,N=C.shape
first=np.load(D+'/g_first.npy')[J];last=np.array([np.nonzero(K[:,j]>0)[0][-1] if (K[:,j]>0).any() else -1 for j in range(N)])
cs=lambda A:np.vstack([np.zeros((1,N)),np.cumsum(np.nan_to_num(A).astype(float),0)])
cV,cF=cs(V),cs(F);back=lambda c,n:np.vstack([np.full((n,N),np.nan),c[n:-1]-c[:-1-n]]) # the sum of the n hours before each hour
avg=back(cV,168)/168;day=back(cV,24);i=np.arange(T)[:,None];ok=(i>=first+192)&(i+2<=last)&(day>=5e6)&(K>0)
ret=C/O-1;share=np.divide(B,V,out=np.full_like(V,.5),where=V>0);mult=np.divide(V,avg,out=np.zeros((T,N)),where=avg>0)
from numpy.lib.stride_tricks import sliding_window_view as sw
def extreme(A,n,f): # over the n hours before each hour
    out=np.full((T,N),np.nan,np.float32)
    for j in range(N):
        a=A[:,j];out[n:,j]=f(sw(a,n)[:-1],1)
    return out
SIG={}
for m in (5,10,20):
    for mv in (0,.03):
        for tk in (0,1):
            SIG[f'volume {m}x, hour up {100*mv:.0f}%+{", buyers 55%+" if tk else ""}']=(ok&(mult>=m)&(ret>mv)&((share>=.55)|(tk==0)),1)
            SIG[f'volume {m}x, hour down {100*mv:.0f}%+{", sellers 55%+" if tk else ""}']=(ok&(mult>=m)&(ret<-mv)&((share<=.45)|(tk==0)),-1)
with np.errstate(all='ignore'):
    for n in (24,72,168):
        lo,hi=extreme(L,n,np.min),extreme(H,n,np.max)
        for m in (0,3):
            SIG[f'sweep under the low of {n}h, volume {m}x+']=(ok&(mult>=m)&(L<lo)&(C>lo),1);SIG[f'sweep over the high of {n}h, volume {m}x+']=(ok&(mult>=m)&(H>hi)&(C<hi),-1)
EXIT=[(.03,.03,12),(.06,.03,24),(.10,.05,72),(9.,.10,24)]
def outcome(I,Q,side,e):
    """Bets that begin at the open of hour I+1. Returns the result before the trading cost and the hour in which each ended."""
    tp,sl,n=EXIT[e];a=I+1;p=O[a,Q].astype(float);r=np.full(len(I),np.nan);end=np.minimum(a+n-1,last[Q]);live=np.ones(len(I),bool);out=end.copy()
    for h in range(n):
        t=np.minimum(a+h,end);now=live&(a+h<=end);
        if not now.any():break
        o,hh,l,c=(X[t,Q]/p for X in (O,H,L,C))
        if side>0:bad,good,stop,win=l<=1-sl,hh>=1+tp,np.minimum(1-sl,o)-1,tp
        else:bad,good,stop,win=hh>=1+sl,l<=1-tp,1-np.maximum(1+sl,o),tp
        k=now&bad;r[k]=stop[k];g=now&~bad&good;r[g]=win;z=now&~bad&~good&(a+h==end);r[z]=(side*(c-1))[z]
        d=k|g|z;out[d]=t[d];live&=~d
    return r-side*(cF[out+1,Q]-cF[a+1,Q]),out # funding of the first hour was paid before the bet began
def pick(I,Q,out):
    free=np.full(N,-1);keep=np.zeros(len(I),bool)
    for x in range(len(I)):
        if I[x]>=free[Q[x]]:keep[x]=True;free[Q[x]]=out[x]
    return keep
def bets(mask,side,e,A,Z):
    I,Q=np.nonzero(mask[A:Z]);I=I+A;g=I+1+EXIT[e][2]<Z;I,Q=I[g],Q[g]
    if not len(I):return I,Q,np.zeros(0)
    r,out=outcome(I,Q,side,e);k=pick(I,Q,out)&~np.isnan(r);return I[k],Q[k],r[k]
wo=lambda r:np.sort(r)[:len(r)-max(1,round(.01*len(r)))].mean()
def byday(I,r):
    d=I//24;u,k=np.unique(d,return_inverse=True);s=np.bincount(k,r-r.mean());return r.mean()/(np.sqrt((s**2).sum())/len(r))
def say(n,I,r):print(f"  {n:78} {len(r):5} bets, {100*(r>0).mean():.0f}% won, {100*r.mean():+.2f}% each, {100*wo(r):+.2f}% without best 1%, {byday(I,r):+.1f}x noise")
A,Z,E=hour(2020,7),hour(2025),hour(2026,12);R=[]
if len(sys.argv)>3:SIG={k:v for k,v in SIG.items() if k==sys.argv[3]} # the name of one signal: only that one (to save time)
for n,(m,push) in SIG.items():
    for way in (1,-1):
        for e in range(4):
            I,Q,r=bets(m,push*way,e,A,Z);r=r-COST
            if len(r)>=300:R.append((byday(I,r),wo(r),n,push*way,e,I,r))
lab=lambda n,s,e:f"{n} -> bet on {'a rise' if s>0 else 'a fall'}, {'+%g'%(100*EXIT[e][0]) if EXIT[e][0]<1 else 'no target'}/-{100*EXIT[e][1]:g}% {EXIT[e][2]}h"
R.sort(key=lambda x:-x[0]);G=[x for x in R if x[1]>0];print('coins',N,'| mixes with 300+ bets',len(R),'| above 0',sum(x[6].mean()>0 for x in R),'| also without the best 1%',len(G));print('July 2020 to December 2024, best five:')
for x in R[:5]:say(lab(*x[2:5]),x[5],x[6])
print('all 288 in one number: average',f"{100*np.mean([x[6].mean() for x in R]):+.2f}% a bet after costs")
if not G:print('nothing to score');sys.exit()
_,_,n,s,e,_,_=G[0];print('PICKED:',lab(n,s,e))
if 'score' in sys.argv:
    I,Q,r0=bets(SIG[n][0],s,e,Z,E);r=r0-COST;print('January 2025 to November 2026, ONCE:');say(lab(n,s,e),I,r);print(f"  at 0.3% cost {100*(r0-.003).mean():+.2f}%, worst {100*r.min():+.0f}%")
    q=[r[(I>=hour(2025+k//4,3*(k%4)+1))&(I<hour(2025+(k+1)//4,3*((k+1)%4)+1))] for k in range(8)];print('  by quarter',' '.join(f'{100*x.mean():+.2f}({len(x)})' if len(x) else '-' for x in q),'above 0:',sum(len(x)>0 and x.mean()>0 for x in q))
    rng=np.random.default_rng(8);U=[np.nonzero(ok[t]&(np.arange(N)!=j))[0] for t,j in zip(I,Q)];keep=np.array([len(u)>0 for u in U]);M=60;X=np.full((M,len(I)),np.nan)
    for k in range(M):
        q2=np.array([rng.choice(u) if len(u) else 0 for u in U]);X[k]=outcome(I,q2,s,e)[0]-COST
    X[:,~keep]=np.nan;t=np.array([np.nanmean(X[rng.integers(0,M,len(I)),np.arange(len(I))]) for _ in range(1000)]);print(f"  another coin at the same hour {100*np.nanmean(X):+.2f}%; better than that in {100*(r[keep].mean()>t).mean():.1f}% of tries")
