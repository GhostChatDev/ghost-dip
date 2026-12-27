#!/usr/bin/env python3
"""The second version and the harder conditions. Use: python3 check.py DATADIR. Reads DATADIR/k/*.npz (time, open, high, low, close, traded, trades, bought) and f/*.npy (funding) coin by coin."""
import json,sys,os,time,calendar
import numpy as np
from multiprocessing import Pool
D=sys.argv[1];HR=3600;at=lambda y,m=1:calendar.timegm((y,m,1,0,0,0));A,Z,E=at(2020,7),at(2025),at(2026,12)
def coin(s):
    """Every hour that may be a signal: time, times the usual trading, change, and the path of the 75 hours after it."""
    a=np.load(f'{D}/k/{s}.npz')['a'];a=a[(a[:,1:5]>0).all(1)];a=a[a[:,6]>0] if len(a) else a # hours without a real trade are dropped here and filled below
    if len(a)<200:return []
    t0=int(a[0,0]);n=int((a[-1,0]-t0)//HR)+1;px=np.zeros((n,4));vol=np.zeros(n);prev=None;k={int((x[0]-t0)//HR):x for x in a}
    for i in range(n):
        x=k.get(i)
        if x is None:px[i]=prev
        else:px[i]=x[1:5];vol[i]=x[5];prev=x[4]
    fund={}
    if os.path.exists(f'{D}/f/{s}.npy'):
        for t,r in np.load(f'{D}/f/{s}.npy'):fund[int(round((t-t0)/HR))]=fund.get(int(round((t-t0)/HR)),0)+r
    out=[]
    for i in range(192,n-1):
        if i not in k:continue
        usual=vol[i-168:i].sum()/168
        if usual<=0 or vol[i]<9.9*usual or vol[i-24:i].sum()<5e6:continue
        ch=px[i,3]/px[i,0]-1
        if ch>=-.0199:continue
        out.append((t0+i*HR,s,vol[i]/usual,ch,px[i+1:i+90].copy(),[fund.get(j,0.) for j in range(i+1,i+90)],n-1-i))
    return out
def bet(x,late=0,tp=.10,sl=.05,hours=72,slip=0.,cost=.002):
    P,f,left=x[4][late:],x[5][late:],x[6]-late
    if left<1 or not len(P):return None
    p=P[0][0];pay=0.
    for h in range(min(hours,left,len(P))):
        if h:pay+=f[h]
        o,hi,lo,c=P[h]
        if hi>=p*(1+sl):return 1-max(1+sl,o/p)*(1+slip)+pay-cost,late+h
        if lo<=p*(1-tp):return tp+pay-cost,late+h
    return 1-c/p+pay-cost,late+h
def run(X,a,z,m=20,down=.03,**k):
    free={};R=[]
    for x in X:
        if not a<=x[0]<z-(1+k.get('hours',72))*HR or x[2]<m or x[3]>=-down or x[0]//HR<free.get(x[1],0):continue
        b=bet(x,**k)
        if b:R.append((x[0],x[1],b[0],x[0]+HR*(1+b[1]+1)));free[x[1]]=x[0]//HR+1+b[1]
    return R
wo=lambda r:np.sort(r)[:len(r)-max(1,round(.01*len(r)))].mean()
def say(n,R):r=np.array([x[2] for x in R]);print(f"  {n:44} {len(r):5} bets, {100*(r>0).mean():.0f}% won, {100*r.mean():+.2f}% each, {100*wo(r):+.2f}% without the best 1%");return r.mean()
def account(R,x,cap=1.):
    eq=1.;busy=[];path=[(R[0][0],1.)];skip=0
    for t,o,i in sorted([(q[0]+HR,1,i) for i,q in enumerate(R)]+[(q[3],0,i) for i,q in enumerate(R)]):
        if o:
            if sum(s for _,s in busy)+x*eq<=cap*eq*1.0001:busy.append((i,x*eq))
            else:skip+=1
        else:
            for u in list(busy):
                if u[0]==i:eq+=u[1]*R[i][2];busy.remove(u);path.append((t,eq))
    p=np.array([e for _,e in path]);return path,(1-p/np.maximum.accumulate(p)).max(),skip
if __name__=='__main__':
    spot=json.load(open(D+'/spotmap.json'));N=sorted(f[:-4] for f in os.listdir(D+'/k') if f[:-4] in spot)
    with Pool(4) as p:X=sorted((x for l in p.imap_unordered(coin,N,4) for x in l),key=lambda x:x[0])
    import pickle;pickle.dump(X,open(D+'/events.pkl','wb'));print('coins',len(N),'possible hours',len(X));print('1. the second version');say('before 2025',run(X,A,Z));base=run(X,Z,E);say('2025-2026',base)
    print('2. harder, 2025-2026');say('one hour later',run(X,Z,E,late=1));say('two hours later',run(X,Z,E,late=2));say('stops 0.5% worse',run(X,Z,E,slip=.005));say('stops 1% worse',run(X,Z,E,slip=.01));say('cost 0.5%',run(X,Z,E,cost=.005));say('one hour later AND stops 0.5% worse',run(X,Z,E,late=1,slip=.005))
    print('3. neighbours, 2025-2026');q=[]
    for m in (10,15,30):q.append(say(f'{m} times the trading',run(X,Z,E,m=m)))
    for d in (.02,.05):q.append(say(f'{100*d:.0f}% down or more',run(X,Z,E,down=d)))
    for tp,sl,h in ((.08,.05,72),(.15,.05,72),(.10,.04,72),(.10,.08,72),(.10,.05,36),(.20,.10,72)):q.append(say(f'+{100*tp:.0f}/-{100*sl:.0f}% {h} hours',run(X,Z,E,tp=tp,sl=sl,hours=h)))
    print(f'  above 0: {sum(x>0 for x in q)} of {len(q)}')
    by={};mon={}
    for t,s,r,_ in base:by[s]=by.get(s,0)+r;g=time.gmtime(t)[:2];mon.setdefault(g,[]).append(r)
    tot=sum(by.values());o=sorted(by.items(),key=lambda x:-x[1]);M=sorted((sum(v),k) for k,v in mon.items());print(f'  sum {100*tot:.0f}% of a stake over {len(by)} coins; without the 5 best coins {100*(tot-sum(v for _,v in o[:5])):.0f}%; without the best month {100*(tot-M[-1][0]):.0f}%; months above 0: {sum(m[0]>0 for m in M)} of {len(M)}; worst month {100*M[0][0]:.0f}% of a stake {M[0][1]}')
    print('4. as an account');old=run(X,A,Z);pick=None
    for x in (.025,.05,.10,.20):
        p,dd,sk=account(old,x);p2,d2,s2=account(base,x);print(f"  {100*x:4.1f}% a bet | before 2025: {100*(p[-1][1]-1):+.0f}%, deepest fall {100*dd:.0f}% | 2025-26: {100*(p2[-1][1]-1):+.0f}% (${610*(p2[-1][1]-1):+.0f} on $610, ${610*(p2[-1][1]-1)/23:+.1f} a month), deepest fall {100*d2:.0f}%, no room for {s2}")
        if dd<=.20:pick=x
    print('  PICKED:',pick)
