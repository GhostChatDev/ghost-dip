#!/usr/bin/env python3
"""The picked rule, only after a moment that was known then. Use: python3 check.py DIR   (DIR/p = prices, DIR/calls.json or DIR/coins.json = the moments)"""
import json,sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import search as s
D=s.D;known={}
if os.path.exists(D+'/calls.json'):
    for r in json.load(open(D+'/calls.json')):known[r['m']]=min(known.get(r['m'],9e18),r['t']/1000)
else:known={m:c['seen'] for m,c in json.load(open(D+'/coins.json')).items()}
C=[]
for f in sorted(os.listdir(D+'/p')):
    m,l=s.coin(f);C.append([x for x in l if x[0]+60>=known.get(m,9e18)])
print('coins',len(C),'with a signal of any kind',sum(bool(c) for c in C))
s.say('PICKED new high, $5k-8k, +50/-20, 30 min',s.run(C,'newhigh',5e3,8e3,0,3));s.say('OWNER 2.55%, +8/-8, 5 min',s.run(C,'up2.55+',5e3,1e6,0,0));s.say('TODAY 15%, +8/-8, 5 min',s.run(C,'up15+',5e3,1e6,0,0))
