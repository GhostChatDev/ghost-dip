#!/usr/bin/env python3
"""Scores the rules of PASS-MARKS.md on what fetch.py saved. Use: python3 score.py OUTDIR"""
import json,sys,os,random,bisect
D=sys.argv[1];rows=sorted(json.load(open(D+'/calls.json')),key=lambda r:r['t']);coins=set(json.load(open(D+'/coins.json')))
bars={}
for m in sorted({r['m'] for r in rows}):
    p=f'{D}/p/{m}.json'
    if os.path.exists(p):
        b=json.load(open(p))
        if b:bars[m]=([x[0] for x in b],b)
def trade(m,at,cap):
    """Percent after costs of a buy at the first minute that begins 30 s or more after `at` (seconds); None = no price near it."""
    ts,b=bars[m];i=bisect.bisect_left(ts,at+30)
    if i>=len(ts) or ts[i]-at>150:return None
    p=b[i][1]
    if not p>0:return None
    small=cap<=60000;cost=5.3 if small else 3.;half=False;got=0.;last=p
    for x in b[i:]:
        if x[0]>=ts[i]+300:break
        o,h,l,c=(v/p for v in x[1:5]);last=c;stop=1. if half else .92
        if l<=stop:return 100*(got+(.5 if half else 1)*min(stop,o)-1)-cost
        if not half and h>=1.08:
            if small:return 8-cost
            half=True;got=.54
        if half and h>=1.16:return 100*(got+.58-1)-cost
    return 100*(got+(.5 if half else 1)*last-1)-cost
by={}
for r in rows:by.setdefault(r['m'],[]).append(r)
start=rows[0]['t']+2*3600e3;first=[];crowd=[]
for m,l in by.items():
    if m not in bars:continue
    if l[0]['t']>=start and 5e3<=l[0]['cap']<=1e6:first.append((m,l[0]['t']/1000,l[0]['cap']))
    for i,r in enumerate(l):
        if len({x['w'] for x in l[:i+1] if x['t']>r['t']-300e3})>=3:
            if 5e3<=r['cap']<=1e6:crowd.append((m,r['t']/1000,r['cap']))
            break
R=random.Random(11);free={}
for m in bars:
    calls=[r['t']/1000 for r in by[m]];free[m]=[x[0] for x in bars[m][1] if not any(0<=x[0]-c<=600 for c in calls) and rows[0]['t']/1000<=x[0]]
size={m:(by[m][0]['cap']/by[m][0]['price'] if by[m][0]['price']>0 else 1e9) for m in bars}
def twin(m,lo,hi):
    for _ in range(12):
        if not free[m]:return None
        t=R.choice(free[m]);ts,b=bars[m];cap=b[bisect.bisect_left(ts,t)][1]*size[m]
        if lo<=cap<=hi:
            x=trade(m,t-30,cap)
            if x is not None:return x
    return None
print('callouts',len(rows),'hours',round((rows[-1]['t']-rows[0]['t'])/36e5,1),'coins drawn',len(coins),'with prices',len(bars))
for name,l,lo,hi in [(n+w,[x for x in l if a<=x[2]<b and (a<8e3 or x[0] in coins)],a,b) for a,b,w in ((8e3,1e6+1,''),(5e3,8e3,', $5k to $8k')) for n,l in (('First',first),('Crowd',crowd))]:
    done=[(m,x) for m,t,c in l if (x:=trade(m,t,c)) is not None];p=sorted((x for _,x in done),reverse=True);n=len(p)
    print(f'\n{name}: signals {len(l)}, trades {n}')
    if n<5:continue
    avg=sum(p)/n;wo=sum(p[3:])/(n-3);pool={m:[y for _ in range(20) if (y:=twin(m,lo,hi)) is not None] for m,_ in done};k=[m for m,_ in done if pool[m]]
    a=sum(x for m,x in done if pool[m])/len(k);draws=[sum(R.choice(pool[m]) for m in k)/len(k) for _ in range(1000)];beat=sum(a>d for d in draws)/10
    print(f'average {avg:+.2f}%, without the best 3 {wo:+.2f}%, up {100*sum(x>0 for x in p)/n:.0f}%, at 1 SOL ($61) {avg*.61*n:+.2f} dollars in all')
    print(f'before costs {avg+sum(5.3 if c<=60000 else 3 for m,t,c in l)/len(l):+.2f}%; random minutes of the same coins {sum(draws)/1000:+.2f}%; better than {beat:.1f}% of draws')
    print('NOT JUDGED: fewer than 100' if n<100 else 'PASS' if avg>0 and wo>0 and beat>=95 else 'FAILED')
