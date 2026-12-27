#!/usr/bin/env python3
"""The rule on 1 to 26 December 2026. Use: python3 december.py DATADIR find|score   (fetch.py december, find, fetch.py decminutes, score)"""
import sys,os,time,pickle,json,importlib.util,calendar
import numpy as np
here=os.path.dirname(os.path.abspath(__file__));D=sys.argv[1]
def mod(n):
    sp=importlib.util.spec_from_file_location(n,f'{here}/{n}.py');m=importlib.util.module_from_spec(sp);sys.modules[n]=m;sp.loader.exec_module(m);return m
k=mod('check');z=mod('speed');N0=calendar.timegm((2026,11,10,0,0,0));A=calendar.timegm((2026,12,1,0,0,0));Z=calendar.timegm((2026,12,27,0,0,0));FUND=-.00218
if sys.argv[2]=='find':
    X=[];have=0;os.makedirs(D+'/t/k',exist_ok=True);os.makedirs(D+'/t/f',exist_ok=True);names=[]
    for s in sorted(json.load(open(D+'/spotmap.json'))):
        R=[]
        for d in range(1,27):
            p=f'{D}/dec/{s}-{d:02d}.csv'
            if os.path.exists(p):
                for l in open(p):
                    q=l.split(',')
                    if q[0].isdigit():R.append([int(q[0])/1000]+[float(q[i]) for i in (1,2,3,4,7,8,10)])
        if not R or not os.path.exists(f'{D}/k/{s}.npz'):continue
        a=np.load(f'{D}/k/{s}.npz')['a'];a=np.vstack([a[a[:,0]>=N0],np.array(R)]);a=a[np.argsort(a[:,0],kind='stable')];a=a[np.r_[True,np.diff(a[:,0])>0]];np.savez(f'{D}/t/k/{s}.npz',a=a);names.append(s);have+=1
    k.D=D+'/t'
    for s in names:X+=k.coin(s)
    X=sorted((x for x in X if A<=x[0] and x[2]>=20 and x[3]<=-.03),key=lambda x:x[0]);pickle.dump(X,open(D+'/dec.pkl','wb'));print('coins with December prices',have,'signals',len(X))
else:
    X=pickle.load(open(D+'/dec.pkl','rb'));Y={(x[0],x[1]):x for x in X};b=k.run(X,A,Z);r=np.array([q[2] for q in b])+FUND;print(f'by hours: {len(r)} bets that could run 72 hours, {100*(r>0).mean():.0f}% won, {100*r.mean():+.2f}% each with average funding, noise {100*r.std()/np.sqrt(len(r)):.2f}%, best {100*r.max():+.0f}%, worst {100*r.min():+.0f}%')
    Q=[(Y[q[0],q[1]],z.minutes(Y[q[0],q[1]])) for q in b];Q=[q for q in Q if q[1]];print('with minutes',len(Q));z.table(X,Q,FUND)
