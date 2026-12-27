#!/usr/bin/env python3
"""How fast must it be? Use: python3 speed.py DATADIR   (after check.py and fetch.py)"""
import sys,os,time,pickle,importlib.util
import numpy as np
D=sys.argv[1];sp=importlib.util.spec_from_file_location('check',os.path.join(os.path.dirname(os.path.abspath(__file__)),'check.py'));k=importlib.util.module_from_spec(sp);sp.loader.exec_module(k)
def minutes(x):
    a=x[0]+3600;p=f"{D}/m1/{x[1]}-{time.strftime('%Y-%m-%d',time.gmtime(a))}.csv"
    if not os.path.exists(p):return None
    M={}
    for l in open(p):
        q=l.split(',')
        if q[0].isdigit():
            t=int(q[0])//1000
            if a<=t<a+3600:M[(t-a)//60]=[float(z) for z in q[1:5]]
    return M or None
def bet(x,M,m,slip=0.,cost=.002,tp=.10,sl=.05):
    """Entered at the opening price of minute m of the first hour."""
    c=[t for t in sorted(M) if t>=m]
    if not c:return None
    p=M[c[0]][0];last=p
    for t in c:
        o,h,l,last=M[t]
        if h>=p*(1+sl):return 1-max(1+sl,o/p)*(1+slip)-cost
        if l<=p*(1-tp):return tp-cost
    pay=0.;P,f,left=x[4],x[5],x[6]
    for h in range(1,min(72,left,len(P))):
        pay+=f[h];o,hi,lo,last=P[h]
        if hi>=p*(1+sl):return 1-max(1+sl,o/p)*(1+slip)+pay-cost
        if lo<=p*(1-tp):return tp+pay-cost
    return 1-last/p+pay-cost
def table(X,Q,fund=0.):
    for m in (0,1,2,5,10,15,30):
        for slip in (0.,.005):
            r=np.array([y+fund for y in (bet(x,M,m,slip) for x,M in Q) if y is not None]);print(f"  {m:2} minutes late{', stops 0.5% worse' if slip else '':20} {len(r):5} bets, {100*(r>0).mean():.0f}% won, {100*r.mean():+.2f}% each, {100*k.wo(r):+.2f}% without the best 1%, noise {100*r.std()/np.sqrt(len(r)):.2f}%")
if __name__=='__main__':
    X=pickle.load(open(D+'/events.pkl','rb'));Y={(x[0],x[1]):x for x in X};base=k.run(X,k.Z,k.E);Q=[(Y[b[0],b[1]],minutes(Y[b[0],b[1]])) for b in base];n=len(Q);Q=[q for q in Q if q[1]]
    print('bets',n,'with minutes',len(Q),'| the same ones by hours',f"{100*np.mean([k.bet(x)[0] for x,_ in Q]):+.2f}%");table(X,Q)
    mv=[(M[min(M)][0],M.get(m,[None]*4)[0]) for m in (1,) for _,M in Q if M];print('price move of the first minutes after the hour closed (below 0 = it fell on without the bot):',' '.join(f"{m}min {100*np.mean([M[m][0]/M[min(M)][0]-1 for _,M in Q if m in M]):+.2f}%" for m in (1,2,5,10,15,30,59)))
    pf=[k.bet(x)[0]-k.bet((*x[:5],[0.]*len(x[5]),x[6]))[0] for x,_ in Q];print(f"funding in each bet, on average {100*np.mean(pf):+.3f}%")
