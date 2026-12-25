#!/usr/bin/env python3
"""Score the four saved rules on the downloaded prices.    Use: python3 score.py DATADIR
Costs, as the practice bot counts them: $61 (1 SOL) a trade, 1% and $0.02 each way, and 3% lost buying and selling back (rt 0.97).
A buy is at the close of the signal minute (the next minute opens there). A sale is seen on a finished minute and filled at its close.
"Careful" fills never sell above the target or above a stop that was hit, and a coin with no trade for the last 24 hours is worth nothing."""
import json,os,sys,hashlib,time,random
from collections import deque
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));S=61.0
def clean(rows):
    l=sorted(rows);l=[x for x in l if x[1]>0 and x[2]>0 and x[3]>0 and x[4]>0];out=[];fix=False
    for i,(t,o,h,lo,c,v) in enumerate(l):
        pr=l[i-1][4] if i else None;nx=l[i+1][4] if i+1<len(l) else None
        if pr and nx and ((c>5*pr and c>5*nx) or (c<pr/5 and c<nx/5)):fix=True;continue          # one bad price
        if fix and out:o=out[-1][4];fix=False
        h=min(max(h,o,c),3*max(o,c));lo=max(min(lo,o,c),min(o,c)/3);out.append((t,o,h,lo,c,v))
    return out
def broken(b):return sum(1 for i in range(1,len(b)) if not .5<=b[i][4]/b[i-1][4]<=2)>=20   # a price feed that flips: left out
class Coin:
    def __init__(self,pool,born,b):
        self.pool=pool;a=np.array(b,float)
        self.t,self.o,self.h,self.l,self.c,self.v=a.T;self.n=len(b)
        self.age=(self.t-born/1000)/3600 if born else np.full(self.n,np.nan)
        self.cv=np.concatenate([[0],np.cumsum(self.v)]);self._hi={}
    def vol(self,minutes):return self.cv[1:]-self.cv[np.searchsorted(self.t,self.t-minutes*60,'right')]
    def high(self,minutes):                                   # highest high of the minutes in (t-window, t]
        if minutes not in self._hi:
            q=deque();out=np.empty(self.n)
            for i in range(self.n):
                while q and self.h[q[-1]]<=self.h[i]:q.pop()
                q.append(i)
                while self.t[q[0]]<=self.t[i]-minutes*60:q.popleft()
                out[i]=self.h[q[0]]
            self._hi[minutes]=out
        return self._hi[minutes]
def common(k,r):                                               # at least $1,000 traded in the last hour, and old enough
    m=k.vol(60)>=1000
    if r['min_age_h']:m&=k.age>=r['min_age_h']
    return m
def signal(k,r):
    hist=(k.t-k.t[0])/60;W=r['window_min']
    if r['entry']=='dip':m=(hist>=30)&(k.c<=(1-r['drop'])*k.high(W))
    elif r['entry']=='crash':
        j=np.searchsorted(k.t,k.t-W*60,'right')-1
        m=(j>=0)&(k.c/k.c[np.maximum(j,0)]-1<=-r['drop'])
    else:m=(hist>=60)&(k.c<=(1-r['drop'])*k.high(W))&(k.vol(5)>=r['volume_times']*k.vol(60)/12)&(k.c>k.o*1.001)
    return m&common(k,r)
def trade(k,i,r,careful,rt,end):
    """-> (result as a share of the stake, exit time, still open)"""
    ep=k.c[i];te=k.t[i]+60;tp,sl,tr=r['target'],r['stop'],r['trail']
    stop_at=int(np.searchsorted(k.t,te+r['hold_min']*60,'left'))      # first minute that is too late
    a,b=i+1,max(stop_at,i+1)
    h,l,c=k.h[a:b],k.l[a:b],k.c[a:b]
    hit=np.zeros(b-a,bool);level=np.full(b-a,-np.inf)
    if sl:
        s=l<=ep*(1-sl);hit|=s;level[s]=ep*(1-sl)
    if tr and b>a:
        peak=np.maximum.accumulate(np.concatenate([[ep],c[:-1]]));s=l<=peak*(1-tr);hit|=s;level[s]=np.maximum(level[s],peak[s]*(1-tr))
    win=(h>=ep*(1+tp)) if tp else np.zeros(b-a,bool)
    any_=hit|win
    if any_.any():
        j=int(np.argmax(any_));out=c[j];when=k.t[a+j]+60;open_=False
        if careful:out=min(out,level[j]) if hit[j] else min(out,ep*(1+tp))
    elif stop_at<k.n:out=k.c[max(stop_at,i+1)-1];when=te+r['hold_min']*60;open_=False
    else:
        out=k.c[-1];when=max(k.t[-1]+60,te);open_=True
        if careful and end and end-k.t[-1]>86400:out=0.0
    fac=(1-.01-.02/S)*rt*(1-.01)
    return fac*out/ep-.02/S-1,when,open_
def trades(coins,r,t0,t1,careful,rt):
    out=[]
    for k in coins:
        if k.n<2:continue
        te=k.t+60;free=0
        sig=np.flatnonzero(signal(k,r)&(te>=t0)&(te<t1 if t1 else True))
        for i in sig:
            if i+1>=k.n or te[i]<free:continue
            p,when,open_=trade(k,i,r,careful,rt,t1);free=when+3600
            out.append(dict(coin=k.pool,k=k,t=te[i],xt=when,p=p,open=open_))
    return out
def random_entries(out,r,t0,t1,careful,rt,draws=2000):
    """same coins, same number of trades, same exit, bought at random moments that pass the same volume and age test"""
    rng=np.random.default_rng(1);need={}
    for x in out:need.setdefault(x['coin'],[x['k'],0]);need[x['coin']][1]+=1
    tot=np.zeros(draws);mean=0;n=len(out)
    for k,m in need.values():
        te=k.t+60;ok=common(k,r)&(te>=t0)&(te<t1 if t1 else True);ok[-1]=False
        idx=np.flatnonzero(ok);memo={}
        def val(i):
            if i not in memo:memo[i]=trade(k,i,r,careful,rt,t1)[0]
            return memo[i]
        pick=idx[rng.integers(0,len(idx),(draws,m))]
        u=np.unique(pick);v=np.array([val(int(i)) for i in u]);vals=v[np.searchsorted(u,pick)]
        tot+=vals.sum(1);mean+=vals.mean()*m
    return mean/n,tot/n
def portfolio(out,days,seeds=50):
    res=[]
    for seed in range(seeds):
        rng=random.Random(seed);q=sorted(out,key=lambda x:(x['t'],rng.random()));open_=[];day={};tot=0.0;cash=610.0
        def settle(now):
            nonlocal tot,cash
            for x in sorted([y for y in open_ if y['xt']<=now],key=lambda y:y['xt']):
                open_.remove(x);u=x['p']*S;tot+=u;cash+=S+u;d=int(x['xt']//86400);day[d]=day.get(d,0)+u
        for x in q:
            settle(x['t'])
            if len(open_)>=2 or cash<S or day.get(int(x['t']//86400),0)<=-61 or any(y['coin']==x['coin'] for y in open_):continue
            open_.append(x);cash-=S
        settle(1e18);res.append(tot/days)
    return float(np.mean(res))
def report(coins,r,t0,t1):
    out={}
    for careful in (True,False):
        tr=trades(coins,r,t0,t1,careful,.97);key='careful' if careful else 'as is'
        if not tr:out[key]=dict(trades=0);continue
        p=np.array([x['p'] for x in tr])*100;by={}
        for x in tr:by.setdefault(x['coin'],[]).append(x['p']*100)
        top=sorted(by.values(),key=sum,reverse=True);rest=[v for c in top[3:] for v in c]
        base,dist=random_entries(tr,r,t0,t1,careful,.97)
        last=t1 or max(k.t[-1] for k in coins)
        out[key]=dict(trades=len(p),coins=len(by),average=round(float(p.mean()),2),middle=round(float(np.median(p)),2),
            without_best_3=round(float(np.sort(p)[:-3].mean()),2) if len(p)>3 else None,without_best_3_coins=round(float(np.mean(rest)),2) if rest else None,
            still_open=sum(x['open'] for x in tr),random=round(float(base)*100,2),chance_random_does_as_well=round(float((dist*100>=p.mean()).mean()),3),
            usd_per_day=round(portfolio(tr,(last-t0)/86400),2),
            average_if_cheaper_market=round(float(np.mean([x['p'] for x in trades(coins,r,t0,t1,careful,.98)]))*100,2))
    c=out['careful']
    out['PASS']=bool(c['trades']>=30 and c['coins']>=15 and c['average']>0 and (c['without_best_3'] or -1)>0 and c['chance_random_does_as_well']<0.05)
    return out
def load(folder,pools,t1,keep=lambda p:True):
    born={p['pool']:p.get('born') for p in pools};coins=[];bad=[];missing=[]
    for p in born:
        f=f'{folder}/{p}.json'
        if not keep(p):continue
        if not os.path.exists(f):missing.append(p);continue
        b=clean(json.load(open(f)))
        if t1:b=[x for x in b if x[0]+60<=t1]
        if len(b)<20:continue
        if broken(b):bad.append(p);continue
        coins.append(Coin(p,born[p],b))
    return coins,bad,missing
if __name__=='__main__':
    W=json.load(open(HERE+'/pools.json'));R=json.load(open(HERE+'/rules.json'))
    coins,bad,missing=load(sys.argv[1],W['pools'],W['t1'])
    print(len(coins),'coins with prices,',len(bad),'left out for a broken feed,',len(missing),'not downloaded')
    print('window',time.strftime('%F %T',time.gmtime(W['t0'])),'to',time.strftime('%F %T',time.gmtime(W['t1'])),'UTC')
    for r in R:print(r['name'],json.dumps(report(coins,r,W['t0'],W['t1'])))
