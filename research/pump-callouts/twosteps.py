# Test 66, added later, to describe only: the lead counted the way test 67 trades (the first of the good callers, also when somebody else called the coin before),
# and the same with TP1 and TP2 (half sold at each; minute closes). Use: python3 twosteps.py KARMADIR
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from score import *
C=load(sys.argv[1]);H=collections.defaultdict(list);G=[];seen=set()
for c in C:
    past=[r for t,r in H[c['who']] if t+3600<c['at']];ok=len(past)>=5 and np.mean(np.clip(past,-1,1))>0
    r=trade(c,0,SALES['5 minutes'])
    if np.isfinite(r):H[c['who']].append((c['at'],r))
    if ok and 400<=c['usd']*c['p'][AT]<16000 and c['mint'] not in seen:seen.add(c['mint']);G.append(c)
def two(c,late,a,b,stop,mins=15,be=False):
    p=c['p'];i=AT+late;e=p[i]
    if not e>0:return np.nan
    fee=.053 if c['usd']*p[AT]<1000 else .025;half=None
    for k in range(i+1,min(i+mins,70)+1):
        r=p[k]/e-1
        if half is None and r>=a:half=a
        if half is not None and r>=b:return (half+b)/2-fee
        if r<=-stop:return ((half if half is not None else r)+r)/2-fee
        if be and half is not None and r<=0:return (half+r)/2-fee
    r=p[min(i+mins,70)]/e-1;return ((half if half is not None else r)+r)/2-fee
mid=np.median([c['at'] for c in G]);print(len(G))
for late in (0,1):
    line(f'hold 15, minute {late}',[two(c,late,9e9,9e9,9) for c in G],[c['mint'] for c in G])
    for a,b in ((.1,.3),(.2,.5),(.3,1),(.5,1.5),(.5,2),(1,3)):
        for st in (9,.3):line(f'TP1 +{a:.0%} TP2 +{b:.0%} stop {st if st<9 else "none"}, minute {late}',[two(c,late,a,b,st) for c in G],[c['mint'] for c in G])
for n,h in (('first half',[c for c in G if c['at']<mid]),('second half',[c for c in G if c['at']>=mid])):
    for a,b in ((9e9,9e9),(.5,2),(.3,1)):line(f'{n} TP {a if a<9 else "none"}/{b if b<9 else ""}, minute 1',[two(c,1,a,b,9) for c in h],[c['mint'] for c in h])
