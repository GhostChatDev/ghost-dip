#!/usr/bin/env python3
"""Holds the answers of ask.mjs against how the jumps ended. Use: python3 score.py JUMPS ANSWERS"""
import json,sys,math
J=json.load(open(sys.argv[1]));A=json.load(open(sys.argv[2]));P=[j['pct'] for j in J];mean=lambda l:sum(l)/len(l) if l else float('nan')
def line(name,buy,skip):
    if len(buy)<2 or len(skip)<2:return print(f'{name:34} BUY {len(buy)} SKIP {len(skip)}: nothing to compare')
    v=lambda l:sum((x-mean(l))**2 for x in l)/(len(l)-1)/len(l);z=(mean(buy)-mean(skip))/math.sqrt(v(buy)+v(skip));wo=mean(sorted(buy)[:-3]) if len(buy)>5 else float('nan')
    print(f"{name:34} BUY {len(buy):3} avg {mean(buy):+6.2f}% (up {100*sum(x>0 for x in buy)/len(buy):.0f}%, without best 3 {wo:+.2f}%) | SKIP {len(skip):3} avg {mean(skip):+6.2f}% | gap {z:+.1f} x noise")
print(f'all {len(P)} jumps: average {mean(P):+.2f}% after costs, up {100*sum(x>0 for x in P)/len(P):.0f}%')
for m,l in A.items():line(m.split('/')[1],[p for p,a in zip(P,l) if a['a']=='BUY'],[p for p,a in zip(P,l) if a['a']=='SKIP'])
say=[sum(l[i]['a']=='BUY' for l in A.values()) for i in range(len(J))]
for k in (2,3):line(f'{k} or more of {len(A)} say BUY',[p for p,s in zip(P,say) if s>=k],[p for p,s in zip(P,say) if s<k])
for m,l in A.items():
    q=[(a.get('p'),p) for a,p in zip(l,P) if a.get('p') is not None]
    if len(q)>50:
        k=len(q)//3;q.sort(key=lambda x:-x[0]);print(f"{m.split('/')[1]:24} by its chance: best third {mean([p for _,p in q[:k]]):+.2f}%, middle {mean([p for _,p in q[k:-k]]):+.2f}%, worst {mean([p for _,p in q[-k:]]):+.2f}%")
    if len(q)>50:
        q.sort(reverse=True);n=len(q)//10;line(m.split('/')[1]+' top tenth',[p for _,p in q[:n]],[p for _,p in q[n:]]);print('   probability from',round(q[-1][0],2),'to',round(q[0][0],2))
for a,b,n in ((5e3,8e3,'$5k-8k'),(8e3,6e4,'$8k-60k'),(6e4,1e9,'over $60k')):
    l=[j['pct'] for j in J if a<=j['q']['capUsd']<b];print(f'size {n}: {len(l)} jumps, average {mean(l):+.2f}%')
