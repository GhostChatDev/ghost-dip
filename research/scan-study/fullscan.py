#!/usr/bin/env python3
"""Part 4 of README.md. Use: python3 fullscan.py SET1 SET2"""
import json,sys,os,random,bisect
import numpy as np
D1,D2=sys.argv[1:3];sys.argv=[sys.argv[0],D1] # study.py reads its folder from here
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'study.py')).read();ns={'__name__':'x'}
exec(src[:src.index("calls={}")]+src[src.index("def flat("):src.index("if __name__")],ns);EX,flat,Model,trades,mean,say=(ns[k] for k in ('EX','flat','Model','trades','mean','say'))
F=['size','age','pool / size','holders','new holders','buys','sells','buy share','net buying / size','volume / size','price 1 min','price 5 min','top 10','bundled','insider','sniper','fresh wallets','bots','smart wallets','callouts','creator holds','creator coins']
num=lambda r,k:float(r.get(k) or 0)
def load(D,skip=()):
    S={}
    for l in open(D+'/scan.jsonl'):
        r=json.loads(l)
        if r['m'] not in skip:S.setdefault(r['m'],[]).append(r)
    out=[]
    for m,l in sorted(S.items()):
        f=f'{D}/p/{m}.json';b=json.load(open(f)) if os.path.exists(f) else [];T=[x[0] for x in b];c=[]
        for k in range(1,len(l)):
            r=l[k];t=r['t'];cap=num(r,'price')*1e9
            if not 5e3<=cap<=1e6:continue
            i=bisect.bisect_left(T,t+5)
            if i>=len(b) or T[i]-t>120 or b[i][1]<=0:continue
            old=next(x for x in l if x['t']>=t-310);prev=l[k-1];mins=max(1,(t-old['t'])/60);d=lambda n:(num(r,n)-num(old,n))/mins
            by,sl=max(0,d('buys_24h')),max(0,d('sells_24h'))
            ft=[np.log(cap),(t-num(r,'created_timestamp'))/60,num(r,'liquidity')/cap,num(r,'holder_count'),d('holder_count'),by,sl,by/(by+sl) if by+sl else .5,d('net_buy_24h')/cap,d('volume_24h')/cap,num(r,'price')/max(num(prev,'price'),1e-15)-1,num(r,'price')/max(num(old,'price'),1e-15)-1]+[num(r,n) for n in 'top_10_holder_rate bundler_trader_amount_rate suspected_insider_hold_rate top70_sniper_hold_rate fresh_wallet_rate bot_degen_rate smart_degen_count callout_count creator_balance_rate creator_created_count'.split()]
            p=b[i][1];cost=5.3 if cap<=6e4 else 3.;res=[]
            for tp,sp,mi in EX:
                last,e,why=1.,T[i],2
                for x in b[i:]:
                    if x[0]>=T[i]+60*mi:break
                    last,e=x[4]/p,x[0]
                    if x[3]/p<=1-sp/100:last=min(1-sp/100,x[1]/p);why=1;break
                    if x[2]/p>=1+tp/100:last=1+tp/100;why=0;break
                res.append((100*(last-1)-cost,e+60,why))
            c.append((t,ft,res))
        if c:out.append(c)
    return out,set(S)
A,seen=load(D1);random.Random(23).shuffle(A);X,Y,W,g=flat(A);w=1/np.bincount(g)[g];print('set 1: coins',len(A),'moments',len(X))
for k,(tp,sl,mi) in enumerate(EX):
    h=(w*(W[:,k]==0)).sum();s=(w*(W[:,k]==1)).sum();print(f"  +{tp}/-{sl} {mi} min: average {np.average(Y[:,k],weights=w):+.2f}%, target first in {100*h/max(1e-9,h+s):.0f}%, needed {100*(sl+5)/(tp+sl):.0f}%")
print('each number, set 1, +30/-15, lowest fifth to highest (average after costs)')
for j,n in enumerate(F):
    b=np.digitize(X[:,j],np.quantile(X[:,j],[.2,.4,.6,.8]));print(f"  {n:18}",' '.join(f"{np.average(Y[b==k,2],weights=w[b==k]):+6.1f}" if (b==k).any() else '     -' for k in range(5)))
fold=np.arange(len(A))[g]%5;best=None
for e in range(5):
    for lam in (30,300,3000):
        P=np.zeros(len(X))
        for k in range(5):tr=fold!=k;_,gg=np.unique(g[tr],return_inverse=True);P[~tr]=Model(X[tr],Y[tr,e],gg,lam)(X[~tr])
        l=trades(A,P,np.quantile(P,.95),e)
        if len(l)>=20 and (best is None or mean(l)>best[0]):best=(mean(l),e,lam,l)
_,e,lam,l=best;say(f'set 1, left-out coins, sale {EX[e]}, {lam}',l);M=Model(X,Y[:,e],g,lam);cut=np.quantile(M(X),.95)
B,_=load(D2,seen);XB,YB,WB,gB=flat(B);sB=M(XB);print('set 2: coins',len(B),'moments',len(XB));say('SET 2, ONCE',trades(B,sB,cut,e));say('set 2, any moment',trades(B,np.random.default_rng(1).random(len(XB)),.9,e))
