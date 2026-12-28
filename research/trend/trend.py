#!/usr/bin/env python3
"""The test of README.md. Use: python3 trend.py DATADIR [score]   (DATADIR = the tables of ../jump-test/futures/grid.py and spotmap.json)"""
import json,sys,time
import numpy as np
D=sys.argv[1];LEN=(5,10,20,30,60,90,150,250,360);H0=1567296000;YEAR=365;COST=.001
day=lambda s:int((time.mktime(time.strptime(s,'%Y-%m-%d'))-time.timezone-H0)//86400)
def tables():
    S=[str(x) for x in np.load(D+'/g_S.npy')];ok=json.load(open(D+'/spotmap.json'));j=[i for i,s in enumerate(S) if s in ok]
    C=np.load(D+'/g_C.npy',mmap_mode='r')[:,j];V=np.load(D+'/g_V.npy',mmap_mode='r')[:,j];K=np.load(D+'/g_K.npy',mmap_mode='r')[:,j];F=np.load(D+'/g_F.npy',mmap_mode='r')[:,j]
    n=C.shape[0]//24;cut=lambda A:np.asarray(A[:n*24]).reshape(n,24,-1)
    c=cut(C)[:,23].astype(float);v=cut(V).sum(1).astype(float);f=cut(F).sum(1).astype(float);k=cut(K).sum(1)
    for q in range(c.shape[1]): # a closed future goes on printing its last price: nothing counts after its last real trade
        t=np.nonzero(k[:,q]>0)[0]
        if len(t):c[t[-1]+1:,q]=np.nan
        else:c[:,q]=np.nan
    return [S[i] for i in j],c,v,f
def signals(c):
    """Average over the lengths of -1, 0 or 1 at the close of each day. Row t uses the closes up to t only."""
    T,N=c.shape;age=np.cumsum(~np.isnan(c),0);sums=np.zeros((T,N,2));num=np.zeros((T,N))
    for n in LEN:
        L=np.zeros(N,bool);Z=np.zeros(N,bool);sl=np.full(N,-np.inf);ss=np.full(N,np.inf)
        for t in range(n,T):
            w=c[t-n:t];x=c[t];old=age[t]>n;live=old&~np.isnan(x)
            with np.errstate(all='ignore'):hi=np.where(live,np.max(w,0),np.nan);lo=np.where(live,np.min(w,0),np.nan)
            mid=(np.fmax(hi,x)+np.fmin(lo,x))/2
            sl=np.where(L,np.fmax(sl,mid),sl);ss=np.where(Z,np.fmin(ss,mid),ss)
            L&=live&(x>=sl);Z&=live&(x<=ss)
            a=live&~L&(x>hi);L|=a;sl=np.where(a,mid,sl);b=live&~Z&(x<lo);Z|=b;ss=np.where(b,mid,ss)
            sums[t,:,0]+=L;sums[t,:,1]+=Z;num[t]+=live
    with np.errstate(all='ignore'):return np.where(num>0,sums[...,0]/num,0),np.where(num>0,sums[...,1]/num,0)
def universe(c,v,dates,names,big):
    T,N=c.shape;U=np.zeros((T,N),bool);cur=np.zeros(N,bool);age=np.cumsum(~np.isnan(c),0);two=np.array([s in ('BTCUSDT','ETHUSDT') for s in names])
    for t in range(1,T):
        if t==1 or dates[t].tm_mday==1:
            m=np.where((age[t-1]>=90)&~np.isnan(c[t-1]),np.median(v[max(0,t-90):t],0),-1)
            cur=np.zeros(N,bool);cur[np.argsort(-m)[:20]]=True;cur&=m>0
            if big:cur=two&(m>0)
        U[t]=cur&~np.isnan(c[t])
    return U
def weights(sig,U,r):
    T,N=sig.shape;W=np.zeros((T,N))
    for t in range(90,T):
        i=np.nonzero(U[t]&(sig[t]!=0))[0]
        if not len(i):continue
        R=np.nan_to_num(r[t-89:t+1][:,i]);s=R.std(0);s=np.where(s>1e-4,s,np.inf);w=sig[t,i]/s;risk=np.sqrt(YEAR*w@np.cov(R.T).reshape(len(i),len(i))@w)
        if risk>0:w=w*.20/risk;W[t,i]=w/max(1,np.abs(w).sum())
    return W
def account(W,r,f,cost=COST,late=1):
    """The weights of day t are traded at the close of day t+late and earn from the next close on. Returns daily results and those of each coin."""
    H=np.zeros_like(W);H[1+late:]=W[:-1-late];g=H*(np.nan_to_num(r)-f);day_=g.sum(1)
    drift=H*(1+np.nan_to_num(r))/(1+day_)[:,None];turn=np.abs(np.vstack([H[1:],H[-1:]])-drift) # traded at the close of each day
    c=turn*cost;return day_-c.sum(1),g-c,turn.sum(1)
def stats(x):
    eq=np.cumprod(1+x);dd=(1-eq/np.maximum.accumulate(np.r_[1,eq])[1:]).max();return eq[-1]-1,eq[-1]**(YEAR/len(x))-1,x.mean()/x.std()*np.sqrt(YEAR) if x.std()>0 else 0,dd
if __name__=='__main__':
    names,c,v,f=tables();T=len(c);dates=[time.gmtime(H0+86400*t) for t in range(T)]
    with np.errstate(all='ignore'):r=np.vstack([np.full((1,c.shape[1]),np.nan),c[1:]/c[:-1]-1])
    up,dn=signals(c);A,B,E=day('2020-07-01'),day('2025-01-01'),day('2026-12-01');print('coins',len(names),'days',T)
    cutoff=B+100;u2,d2=signals(c[:cutoff]);print('look-ahead faults:',int((u2!=up[:cutoff]).sum()+(d2!=dn[:cutoff]).sum()))
    P={}
    for nm,big in (('20 coins',False),('BTC and ETH',True)):
        U=universe(c,v,dates,names,big)
        for sd,s in (('rises only',up),('rises and falls',up-dn)):P[nm+', '+sd]=weights(s,U,r)
    def show(n,x,W=None,turn=None):
        a,b,s,d=stats(x);print(f"  {n:32} total {100*a:+7.1f}%, a year {100*b:+6.1f}%, Sharpe {s:+.2f}, deepest fall {100*d:.1f}%"+(f", in use {100*np.abs(W).sum(1).mean():.0f}%, traded {turn.mean()*YEAR:.0f}x a year" if W is not None else ''))
    print('July 2020 to December 2024, to choose:');best=None
    for n,W in P.items():
        x,_,turn=account(W,r,f);show(n,x[A:B],W[A:B],turn[A:B]);s=stats(x[A:B])[2]
        if best is None or s>best[0]:best=(s,n)
    j=names.index('BTCUSDT');show('(just holding BTC)',np.nan_to_num(r[A:B,j]));n=best[1];print('PICKED:',n)
    if 'score' in sys.argv:
        W=P[n];x,g,turn=account(W,r,f);print('January 2025 to November 2026, ONCE:');show(n,x[B:E],W[B:E],turn[B:E]);show('(just holding BTC)',np.nan_to_num(r[B:E,j]))
        x2,_,_=account(W,r,f,2*COST);show('at twice the cost',x2[B:E]);tot=g[B:E].sum(0);k=np.argsort(-tot);print('  best coins:',[(names[i],round(100*tot[i],1)) for i in k[:4]],'worst:',[(names[i],round(100*tot[i],1)) for i in k[-3:]]);print(f'  sum of days {100*tot.sum():+.1f}%, without the best coin {100*(tot.sum()-tot[k[0]]):+.1f}%')
        rng=np.random.default_rng(4);w=W[B-2:E];rr,ff=r[B-2:E],f[B-2:E];m=len(w);real=account(w,rr,ff)[0][2:].sum();sh=np.array([account(np.roll(w,int(q),0),rr,ff)[0][2:].sum() for q in rng.integers(30,m-30,1000)]);print(f'  better than the same positions at another time in {100*(real>sh).mean():.1f}% (they made {100*sh.mean():+.1f}% on average)')
        z=x[B:E];bl=[np.concatenate([z[i:i+20] for i in rng.integers(0,len(z)-20,len(z)//20)]) for _ in range(2000)];q=np.quantile([b.mean()*YEAR for b in bl],[.05,.95]);print(f'  90% range of a year: {100*q[0]:+.0f}% to {100*q[1]:+.0f}%')
        for a in range(B,E,91):print('   from',time.strftime('%b %Y',dates[a]),f'{100*(np.prod(1+x[a:min(E,a+91)])-1):+.1f}%',end='')
        print()
