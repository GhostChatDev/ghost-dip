#!/usr/bin/env python3
"""The experiment of README.md. Use: python3 lev.py DATADIR   (after ../futures-liquidity/check.py and fetch.py)"""
import json,sys,os,time,pickle,importlib.util
import numpy as np
D=sys.argv[1];here=os.path.dirname(os.path.abspath(__file__));H0=1567296000//3600
def mod(n):
    sp=importlib.util.spec_from_file_location(n,f'{here}/../futures-liquidity/{n}.py');m=importlib.util.module_from_spec(sp);sys.modules[n]=m;sp.loader.exec_module(m);return m
k=mod('check');z=mod('speed');z.D=D
LEV=(1,2,3,5,10,20);MAR=(.10,.25,1.);liq=lambda L:1/L-.01
hour=lambda y,m=1:int((time.mktime((y,m,1,0,0,0,0,0,0))-time.timezone)//3600)
CUT,END,BEG=hour(2025),hour(2026,12),hour(2020,7)
# the new-coin fall bet, with a liquidation level
S=[str(x) for x in np.load(D+'/g_S.npy')];O,H,Lo,C,V,K,F=(np.load(f'{D}/g_{q}.npy',mmap_mode='r') for q in 'OHLCVKF');first=np.load(D+'/g_first.npy');T=C.shape[0]
EV=[]
for j in range(len(S)):
    f=int(first[j]);e=f+721
    if e+72>=T or f<24:continue
    kk=np.array(K[f:e+72,j]);real=np.nonzero(kk>0)[0]
    if not len(real) or real[-1]+f<e:continue
    c=np.array(C[f:e+72,j])
    if not (c[720]<c[3] and float(V[e-24:e,j].sum())>=1e6):continue
    EV.append((e,j,min(e+72,f+int(real[-1])+1)))
def fall(L):
    out=[]
    for e,j,end in EV:
        p=float(O[e,j]);half=False;got=0.;fund=0.;x=None;dead=False
        for h in range(e,end):
            if h>e:fund+=float(F[h,j])*(.5 if half else 1)
            hi,lo,op=float(H[h,j]),float(Lo[h,j]),float(O[h,j])
            if not half and hi>=p*(1+min(.5,liq(L))):
                if liq(L)<.5:dead=True
                else:x=max(1.5*p,op)
                break
            if half and hi>=p:x=max(p,op);break
            if not half and lo<=.95*p:half=True;got=.025
            if half and lo<=.8*p:x=.8*p;break
        else:h=end-1;x=float(C[h,j])
        r=-1. if dead else max(-1.,L*(got+(.5 if half else 1)*(1-x/p)+fund-.001-.001))
        out.append((e+H0,h+1+H0,r))
    return sorted(out)
# the volume crash
X=pickle.load(open(D+'/events.pkl','rb'));Y={(x[0],x[1]):x for x in X}
def crash(L,a,b,late=False):
    sl=min(.05,liq(L));base=k.run(X,a*3600,b*3600,sl=sl);out=[]
    for t,s,r,end in base:
        if late:
            M=z.minutes(Y[t,s])
            if not M:continue
            r=z.bet(Y[t,s],M,1,.005,sl=sl)
            if r is None:continue
        r=L*r;out.append((t/3600+1,end/3600,-1. if r<-.8 else r))
    return out
def account(R,m):
    eq=1000.;busy=[];peak=1000.;dd=0.;n=0
    for t,o,i in sorted([(q[0],1,i) for i,q in enumerate(R)]+[(q[1],0,i) for i,q in enumerate(R)]):
        if o:
            if sum(s for _,s in busy)+m*eq<=eq*1.0001:busy.append((i,m*eq));n+=1
        else:
            for u in list(busy):
                if u[0]==i:eq+=u[1]*R[i][2];busy.remove(u);peak=max(peak,eq);dd=max(dd,1-eq/peak)
    return eq,dd,n
def years(R,m,rng,n=2000):
    mo={}
    for q in R:mo.setdefault(int((q[0]-CUT)//730),[]).append(q)
    keys=sorted(mo);fin=[];half=0
    for _ in range(n):
        Y2=[(q[0]-g*730+i*760,q[1]-g*730+i*760,q[2]) for i,g in enumerate(rng.choice(keys,12)) for q in mo[g]];e,d,_=account(Y2,m);fin.append(e);half+=d>=.5
    return np.median(fin),np.quantile(fin,.05),half/n
rng=np.random.default_rng(12)
def table(name,old,new):
    print(f'\n=== {name}');best=None;bestflat=None
    print('before 2025 (to choose)        '+'   '.join(f'margin {100*m:.0f}%'.ljust(26) for m in MAR))
    for L in LEV:
        row=[]
        for m in MAR:
            e,d,n=account(old[L],m);row.append(f'${e:>9,.0f} fall {100*d:3.0f}% ({n})'.ljust(26))
            if d<=.30 and (best is None or e>best[0]):best=(e,L,m)
        print(f'  {L:2}x                         '+'   '.join(row))
    print('2025-2026                      ')
    for L in LEV:
        row=[]
        for m in MAR:
            e,d,n=account(new[L],m);lost=sum(q[2]<=-1 for q in new[L]);row.append(f'${e:>9,.0f} fall {100*d:3.0f}%'.ljust(26))
            if L==1 and (bestflat is None or e>bestflat):bestflat=e
        print(f'  {L:2}x (liquidated {100*lost/len(new[L]):2.0f}% of bets) '+'   '.join(row))
    _,L,m=best;e,d,n=account(new[L],m);med,low,half=years(new[L],m,rng);print(f'PICKED before 2025: {L}x with {100*m:.0f}% margin -> 2025-26: ${e:,.0f}, deepest fall {100*d:.0f}%; best without leverage ${bestflat:,.0f}; a year drawn again: middle ${med:,.0f}, bad (1 in 20) ${low:,.0f}, down by half at some point in {100*half:.0f}%')
    e,d,n=account(new[10],1.);med,low,half=years(new[10],1.,rng);print(f"THE OWNER'S EXAMPLE, all of it at 10x -> 2025-26: ${e:,.0f}, deepest fall {100*d:.0f}%, {n} bets taken; a year drawn again: middle ${med:,.0f}, bad (1 in 20) ${low:,.0f}, down by half at some point in {100*half:.0f}%")
fb={L:fall(L) for L in LEV};table('New-coin fall bet',{L:[q for q in fb[L] if q[0]<CUT] for L in LEV},{L:[q for q in fb[L] if CUT<=q[0]<END] for L in LEV})
old={L:crash(L,BEG,CUT) for L in LEV};table('Volume crash, entered at once (by hours)',old,{L:crash(L,CUT,END) for L in LEV})
table('Volume crash, 1 minute late, stops 0.5% worse (chosen by hours before 2025)',old,{L:crash(L,CUT,END,True) for L in LEV})
