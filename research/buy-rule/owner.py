#!/usr/bin/env python3
"""The owner's candidate: a new 15-minute high at $10k to $100k, +50/-20%, 1 hour. Use: python3 owner.py DIR"""
import json,os,sys,random
D=sys.argv[1];known={};R=random.Random(3)
if os.path.exists(D+'/calls.json'):
    for r in json.load(open(D+'/calls.json')):known[r['m']]=min(known.get(r['m'],9e18),r['t']/1000)
else:known={m:c['seen'] for m,c in json.load(open(D+'/coins.json')).items()}
def signals(b):
    S=[]
    for i in range(3,len(b)-1):
        t,c=b[i][0],b[i][4];past=[x[2] for x in b[max(0,i-15):i] if x[0]>=t-900]
        if 1e4<=c*1e9<=1e5 and b[i+1][0]-t<=120 and b[i+1][1]>0 and len(past)>=3 and sum(x[5] for x in b[max(0,i-5):i+1] if x[0]>t-300)>=500:S.append((i,c>max(past)))
    return S
def trade(b,i,tp=50,sl=20,mins=60):
    p=b[i+1][1];cap=b[i][4]*1e9;cost=5.3 if cap<=6e4 else 3.;end=b[i+1][0]+60*mins;last=1;t=b[i+1][0];why='time'
    for x in b[i+1:]:
        if x[0]>=end:break
        last,t=x[4]/p,x[0]
        if x[3]/p<=1-sl/100:last=min(1-sl/100,x[1]/p);why='stop';break
        if x[2]/p>=1+tp/100:last=1+tp/100;why='target';break
    return 100*(last-1)-cost,t+60,why
def run(pick,after):
    out=[]
    for m,b in P.items():
        free=0
        for i,h in SG[m]:
            t=b[i][0]
            if t<free or after and t+60<known.get(m,9e18) or not pick(h):continue
            x,e,w=trade(b,i);out.append((x,w,b[i][4]*1e9));free=e+(3600 if x<0 else 0)
    return out
mean=lambda l:sum(l)/len(l) if l else float('nan')
def say(n,o):
    l=[x[0] for x in o];w=[x[1] for x in o]
    print(f"{n:44} {len(l):4} trades, {mean(l):+6.2f}% each, up {100*sum(x>0 for x in l)/max(1,len(l)):.0f}%, without best 3 {mean(sorted(l)[:-3]):+.2f}% | target {w.count('target')} stop {w.count('stop')} time {w.count('time')} | at $61 {.61*sum(l):+.0f} dollars")
P={f[:-5]:json.load(open(D+'/p/'+f)) for f in sorted(os.listdir(D+'/p'))};SG={m:signals(b) for m,b in P.items()}
say('OWNER, without hindsight (this counts)',run(lambda h:h,True));say('OWNER, all, with hindsight',run(lambda h:h,False))
say('any minute, same coins, no hindsight',run(lambda h:R.random()<.1,True))
o=run(lambda h:h,True)
for a,b in ((1e4,3e4),(3e4,1e5)):say(f'   of it ${a/1e3:.0f}k-{b/1e3:.0f}k',[x for x in o if a<=x[2]<b])
