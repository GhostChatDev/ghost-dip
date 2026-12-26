#!/usr/bin/env python3
"""Draws one jump a coin from what research/callouts/fetch.py saved, with what was known then and how it ended. Use: python3 jumps.py CALLSDIR OUTFILE"""
import json,sys,os,random
D,OUT=sys.argv[1:3];R=random.Random(5);calls={}
for r in json.load(open(D+'/calls.json')):calls.setdefault(r['m'],[]).append((r['t']/1000,r['w']))
def end(b,i,cap):
    p=b[i][1];small=cap<=6e4;cost=5.3 if small else 3.;half=False;got=0.;last=1.
    for x in b[i:]:
        if x[0]>=b[i][0]+300:break
        o,h,l,c=(v/p for v in x[1:5]);last=c;stop=1. if half else .92
        if l<=stop:return 100*(got+(.5 if half else 1)*min(stop,o)-1)-cost
        if not half and h>=1.08:
            if small:return 8-cost
            half=True;got=.54
        if half and h>=1.16:return 100*(got+.58-1)-cost
    return 100*(got+(.5 if half else 1)*last-1)-cost
out=[]
for f in sorted(os.listdir(D+'/p')):
    m=f[:-5];b=json.load(open(f'{D}/p/{f}'));J=[]
    for i in range(3,len(b)-1):
        t=b[i][0];w=[x for x in b[max(0,i-3):i] if t-120<=x[0]<t];five=[x for x in b[max(0,i-5):i+1] if x[0]>t-300];cap=b[i][4]*1e9
        if w and 5e3<=cap<=1e6 and b[i][4]>=1.15*min(x[3] for x in w) and sum(x[5] for x in five)>=500 and b[i+1][0]-t<=120:J.append(i)
    if not J:continue
    i=R.choice(J);t=b[i][0];now=t+60;px=b[i][4];w=[x for x in b[max(0,i-3):i] if t-120<=x[0]<t];five=[x for x in b[max(0,i-5):i+1] if x[0]>t-300];hi=max(x[2] for x in b[:i+1]);C=[c for c in calls.get(m,[]) if c[0]<=now]
    out.append({'q':{'capUsd':round(px*1e9),'upPctLast2Minutes':round(100*(px/min(x[3] for x in w)-1)),'changePct5min':round(100*(px/five[0][1]-1)),'volumeUsd5min':round(sum(x[5] for x in five)),'volumeUsdLastMinute':round(b[i][5]),
        'ageMinutes':round((now-b[0][0])/60),'belowHighestPct':round(100*(1-px/hi)),'closesLast10MinutesPctOfNow':[round(100*x[4]/px) for x in b[max(0,i-9):i+1]],'differentCallersLast5Minutes':len({c[1] for c in C if c[0]>now-300}),'differentCallersSoFar':len({c[1] for c in C})},'pct':end(b,i+1,px*1e9)})
R.shuffle(out);json.dump(out,open(OUT,'w'));print('jumps',len(out),'under $8k',sum(o['q']['capUsd']<8e3 for o in out))
