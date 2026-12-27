#!/usr/bin/env python3
"""The test of README.md. Use: python3 ideas.py CALLSDIR RECORDEDDIR..."""
import json,sys,os
calls_dir,fresh_dirs=sys.argv[1],sys.argv[2:]
def load(D):
    if os.path.exists(D+'/calls.json'):
        known={}
        for r in json.load(open(D+'/calls.json')):known[r['m']]=min(known.get(r['m'],9e18),r['t']/1000)
    else:known={m:c['seen'] for m,c in json.load(open(D+'/coins.json')).items()}
    return {f[:-5]:(json.load(open(D+'/p/'+f)),known.get(f[:-5],9e18)) for f in sorted(os.listdir(D+'/p'))}
def signal(b,i,kind):
    """Only b[0..i] may be read."""
    t,c=b[i][0],b[i][4];cap=c*1e9
    if i<3 or not 5e3<=cap<=1e6 or sum(x[5] for x in b[max(0,i-5):i+1] if x[0]>t-300)<500:return False
    if kind=='jump':
        lo=[x[3] for x in b[max(0,i-3):i] if x[0]>=t-120];return bool(lo) and min(lo)>0 and c/min(lo)>=1.15
    hi=max(x[2] for x in b[max(0,i-30):i+1] if x[0]>=t-1800);return b[i-1][4]>0 and c<=.8*hi and c/b[i-1][4]>=1.0255
ROI={'R1':([(0,.5),(2,.3),(5,.15),(10,.05)],.20,30),'R2':([(0,.3),(1,.15),(3,.08),(5,.03)],.15,10)}
TRAIL={'T1':(.15,.15,.10,30),'T2':(.20,.30,.15,60),'T3':(.08,.08,.05,10)}
SLIP=float(os.environ.get('SLIP','0')) # a stop fills this much under its level
def sell(b,j,how,cost=0.):
    """Bought at the open of minute j. Returns (percent before costs, money put in (first buy = 1), end time, why)."""
    p=b[j][1];start=b[j][0];peak=1.;last=1.;t=start
    if how in('G','G2'):
        units=1/p;spent=1.;steps=[(.88,.24),(.84,.26),(.80,.28)];k=0
        for x in b[j:]:
            if x[0]>=start+3600:break
            t,low,high=x[0],x[3],x[2]
            while k<3 and low<=p*steps[k][0]:
                at=min(p*steps[k][0],x[1]);units+=steps[k][1]/at;spent+=steps[k][1];k+=1
            avg=spent/units;last=x[4]
            want=1.03 if how=='G' else 1.03+cost/100 # G2: 3% after costs
            if high>=avg*want and x[0]>start:return 100*(want-1),spent,t+60,'target'
        return 100*(last*units/spent-1),spent,t+60,'time'
    mins=ROI[how][2] if how in ROI else TRAIL[how][3] if how in TRAIL else 5
    for x in b[j:]:
        if x[0]>=start+60*mins:break
        t=x[0];o,h,l,c=(v/p for v in x[1:5]);last=c
        if how in ROI:stop=1-ROI[how][1]
        elif how in TRAIL:s,after,by,_=TRAIL[how];stop=max(1-s,peak*(1-by)) if peak>=1+after else 1-s
        else:stop=.92
        if l<=stop:return 100*(min(stop,o)*(1-SLIP)-1),1.,t+60,'stop'
        if how in ROI:
            age=(x[0]-start)/60;want=[v for m,v in ROI[how][0] if age>=m][-1]
            if h>=1+want:return 100*want,1.,t+60,'target'
        elif how=='now' and h>=1.08:return 8.,1.,t+60,'target'
        peak=max(peak,h)
    return 100*(last-1),1.,t+60,'time'
bad=0
def trades(C,kind,how):
    global bad;out=[]
    for m,(b,known) in C.items():
        free=0
        for i in range(3,len(b)-1):
            t=b[i][0]
            if t<free or t+60<known or b[i+1][0]-t>120 or b[i+1][1]<=0 or not signal(b,i,kind):continue
            if not signal(b[:i+1],i,kind):bad+=1 # freqtrade's idea: the same with the future cut off
            cost=5.3 if b[i][4]*1e9<=6e4 else 3.;pct,put,end,why=sell(b,i+1,how,cost)
            out.append({'r':(pct-cost)*put,'put':put,'t':b[i+1][0],'end':end,'why':why});free=end+(3600 if pct<cost else 0)
    return out
mean=lambda l:sum(l)/len(l) if l else float('nan')
def line(name,o):
    r=[x['r'] for x in o];n=len(r)
    print(f"  {name:28} {n:5} trades {mean(r):+7.2f}% each, up {100*sum(x>0 for x in r)/max(1,n):3.0f}%, without best 3 {mean(sorted(r)[:-3]):+7.2f}%, worst {min(r) if r else 0:+.0f}%")
def guard(o,on):
    """Two at most at once; with the guard, no buy for an hour after 3 stops within an hour."""
    busy=[];stops=[];until=0;done=[]
    for x in sorted(o,key=lambda x:x['t']):
        busy=[e for e in busy if e['end']>x['t']]
        hits=sorted(e['end'] for e in done if e['why']=='stop' and x['t']-3600<e['end']<=x['t'])
        if on and len(hits)>=3:until=max(until,hits[-1]+3600)
        if len(busy)>=2 or on and x['t']<until:continue
        busy.append(x);done.append(x)
    return done
C=load(calls_dir);F={}
for D in fresh_dirs:
    for m,v in load(D).items():
        if m not in C:F.setdefault(m,v)
print('called coins',len(C),'recorded coins',len(F))
for kind in ('jump','dip'):
    print(f'\n== entry: {kind}. Picked on the called coins:')
    res={h:trades(C,kind,h) for h in ['now','R1','R2','T1','T2','T3','G','G2']}
    for h,o in res.items():line(h,o)
    best=max(['R1','R2','T1','T2','T3'],key=lambda h:mean([x['r'] for x in res[h]]))
    print(f' scored once on the recorded coins (picked: {best})')
    for h in ['now',best,'G','G2']:line(h,trades(F,kind,h))
print('\nStoplossGuard, the bot\'s entry and sale, at $61 a trade:')
for nm,D in (('called',C),('recorded',F)):
    base=trades(D,'jump','now')
    for on in (False,True):
        d=guard(base,on);print(f"  {nm:9} {'with guard' if on else 'without   '} {len(d):5} trades, {mean([x['r'] for x in d]):+.2f}% each, {sum(x['r'] for x in d)*.61:+8.0f} dollars in all")
print('look-ahead faults:',bad)
