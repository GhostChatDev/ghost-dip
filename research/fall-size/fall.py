#!/usr/bin/env python3
"""The two questions of README.md. Use: python3 fall.py DATADIR"""
import json,sys,time
import numpy as np
D=sys.argv[1];H0=1567296000//3600
hour=lambda y,m=1:int((time.mktime((y,m,1,0,0,0,0,0,0))-time.timezone)//3600)-H0
S=[str(x) for x in np.load(D+'/g_S.npy')];O,H,L,C,V,K,F=(np.load(f'{D}/g_{k}.npy',mmap_mode='r') for k in 'OHLCVKF');first=np.load(D+'/g_first.npy');spot=json.load(open(D+'/spotmap.json'));T=C.shape[0];btc=np.array(C[:,S.index('BTCUSDT')])
B=[]
for j,s in enumerate(S):
    f=int(first[j]);e=f+721
    if e+72>=T or f<24:continue # the coins that were there on the first day were not new
    k=np.array(K[f:e+72,j]);real=np.nonzero(k>0)[0]
    if not len(real) or real[-1]+f<e:continue
    c=np.array(C[f:e+72,j]);base=c[3];now=c[720];v24=float(V[e-24:e,j].sum())
    if not (now<base and v24>=1e6):continue
    p=float(O[e,j]);half=False;got=0.;x=None;end=min(e+72,f+int(real[-1])+1);fund=0.
    for h in range(e,end):
        fund+=float(F[h,j])*(.5 if half else 1) if h>e else 0
        hi,lo,op=float(H[h,j]),float(L[h,j]),float(O[h,j]);stop=p if half else 1.5*p
        if hi>=stop:x=max(stop,op);break
        if not half and lo<=.95*p:half=True;got=.025
        if half and lo<=.8*p:x=.8*p;break
    else:h=end-1;x=float(C[h,j])
    pnl=got+(.5 if half else 1)*(1-x/p)+fund-.001-.06/61
    d2=float(V[f+24:f+48,j].sum())
    B.append({'c':s,'t':e,'end':h+1,'r':pnl,'a':btc[e-1]<btc[e-169],'b':now<=.7*base,'f':float(F[e-24:e,j].sum())>0,'d':v24<.5*d2,'e':s in spot})
B.sort(key=lambda b:b['t']);cut,stop=hour(2025),hour(2026,12);old=[b for b in B if b['t']<cut];new=[b for b in B if cut<=b['t']<stop]
R=lambda l:np.array([b['r'] for b in l]);wo=lambda r:np.sort(r)[:max(1,len(r)-max(1,round(.01*len(r))))].mean()
def say(n,l):
    r=R(l);print(f"  {n:34} {len(r):4} bets, {100*(r>0).mean():.0f}% won, {100*r.mean():+.2f}% each, {100*wo(r):+.2f}% without the best 1%, worst {100*r.min():+.0f}%")
print('before 2025:');say('all',old);N={'a':'(a) Bitcoin lower than a week ago','b':'(b) 30% or more under the start','f':'(c) buyers pay funding','d':'(d) less than half the trading','e':'(e) a real coin'};best=None
for q,n in N.items():
    k=[b for b in old if b[q]];say(n,k);m=R(k).mean()
    if len(k)>=60 and m>R(old).mean() and (best is None or m>best[0]):best=(m,q)
print('PICKED:',N[best[1]] if best else 'none');print('2025 to November 2026:');say('all',new)
if best:
    k=[b for b in new if b[best[1]]];o=[b for b in new if not b[best[1]]];say('kept',k);say('left out',o);a,b=R(k),R(o);print(f"  gap {(a.mean()-b.mean())/np.sqrt(a.var(ddof=1)/len(a)+b.var(ddof=1)/len(b)):+.1f} times the noise")
def account(l,x):
    """x of the account a bet, at most all of it in bets; the open bets are counted when they end."""
    eq=1.;busy=[];path=[(l[0]['t'],1.)];skip=0
    for ev in sorted([(b['t'],1,i) for i,b in enumerate(l)]+[(b['end'],0,i) for i,b in enumerate(l)]):
        b=l[ev[2]]
        if ev[1]:
            if sum(s for _,s in busy)+x*eq<=eq*1.0001:busy.append((ev[2],x*eq))
            else:skip+=1
        else:
            for u in list(busy):
                if u[0]==ev[2]:eq+=u[1]*b['r'];busy.remove(u);path.append((ev[0],eq))
    p=np.array([e for _,e in path]);return path,(1-p/np.maximum.accumulate(p)).max(),skip
X=(.05,.10,.15,.20,.30,.40);print('size, before 2025:');pick=None
for x in X:
    p,dd,sk=account(old,x);print(f"  {100*x:.0f}% a bet: total {100*(p[-1][1]-1):+.0f}%, deepest fall {100*dd:.0f}%, no room for {sk}")
    if dd<=.20:pick=x
print('PICKED:',pick,'of the account');rng=np.random.default_rng(6);mon=(stop-cut)/730
for x in X:
    p,dd,sk=account(new,x);tot=p[-1][1]-1;M={}
    for (t,e),(_,e0) in zip(p[1:],p):y=time.gmtime((t+H0)*3600);M[(y.tm_year,y.tm_mon)]=M.get((y.tm_year,y.tm_mon),1)*e/e0
    m=np.array([M.get((2025+q//12,q%12+1),1.) for q in range(23)]);y=np.array([np.prod(m[rng.integers(0,23,12)])-1 for _ in range(5000)])
    print(f"  2025-26, {100*x:.0f}%: total {100*tot:+.0f}% = ${610*tot:+.0f} on $610, ${610*tot/mon:+.1f} a month, deepest fall {100*dd:.0f}%, worst month {100*(m.min()-1):+.0f}%, months above 0 {int((m>1).sum())} of 23, a year 90% between {100*np.quantile(y,.05):+.0f}% and {100*np.quantile(y,.95):+.0f}%, loses in {100*(y<0).mean():.0f}%{'   <- picked' if x==pick else ''}")
l=[b for b in new if b['t']>=hour(2026,4)];say('April to November 2026 only',l)
