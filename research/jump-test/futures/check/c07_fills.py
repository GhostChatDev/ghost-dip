"""how much of the result hangs on what is assumed inside one hour, and on perfect fills"""
import numpy as np, pandas as pd, numba as nb
from eng import *
from c03_rebuild import sig
C=load(); S=sig(); A,B=ts(2025,1,1),ts(2026,12,1); S=S[(S.t>=A)&(S.t<B)].sort_values(['t','sym'])
@nb.njit
def sh(o,h,l,c,fr,e,tp1,tp2,sl,hold,pess,thru,slipstop,slipin,gapstop):
    """pess 0: rule text. 1: TP1 hour with high>=entry -> rest closed at entry, but not in the entry hour (its high is always >= open)
    2: the same, entry hour too when the high is >0.1% above entry. thru: price must trade this share beyond a target to fill it"""
    E0=o[e]; E=E0*(1-slipin); n=len(o); q=1.0; got=0.0; fu=0.0; hit=False; last=min(e+hold-1,n-1); lc=E
    amb=0
    for i in range(e,last+1):
        if np.isnan(o[i]): continue
        if i>e: fu+=q*fr[i]
        lc=c[i]; st=E if hit else E*(1+sl)
        if h[i]>=st:
            px=st
            if gapstop and o[i]>st: px=o[i]
            px*=1+slipstop
            return got+q*(1-px/E),fu,i,(2 if hit else 1),amb
        t1=E*(1-tp1); t2=E*(1-tp2)
        if not hit:
            if l[i]<=t1*(1-thru):
                got+=0.5*tp1; q=0.5; hit=True
                back=h[i]>=E if i>e else h[i]>=E*1.001
                if back and c[i]<E: amb=1 if i>e else 2
                if back and l[i]<=t2: amb+=2
                if (pess==1 and i>e and back) or (pess==2 and back): return got+q*(1-E*(1+slipstop)/E),fu,i,2,amb
                if l[i]<=t2*(1-thru): return got+0.5*tp2,fu,i,3,amb
                if c[i]>=E: return got+q*(1-E*(1+slipstop)/E),fu,i,2,amb
        elif l[i]<=t2*(1-thru): return got+0.5*tp2,fu,i,3,amb
    return got+q*(1-lc/E),fu,last,(5 if hit else 4),amb
def go(txt,cost=COST,**k):
    a=dict(pess=0,thru=0.,slipstop=0.,slipin=0.,gapstop=0); a.update(k)
    op=[];x=[];am=[];kd=[]
    for r in S.itertuples():
        op=[u for u in op if u>r.t]
        if len(op)>=5: continue
        d=C[r.sym]; g=d['g']
        got,fu,xi,kk,amb=sh(g[:,0],g[:,1],g[:,2],g[:,3],d['fr'],r.e,.05,.2,.5,72,a['pess'],a['thru'],a['slipstop'],a['slipin'],a['gapstop'])
        op.append(d['t0']+(xi+1)*H); x.append(got+fu-cost); am.append(amb); kd.append(kk)
    x=np.array(x); am=np.array(am); kd=np.array(kd)
    print(f"{txt:75s} {len(x)} bets won {np.mean(x>0)*100:.1f}% avg {x.mean()*100:+.3f}% no best1% {np.sort(x)[:-3].mean()*100:+.3f}% worst {x.min()*100:.1f}%")
    return x,am,kd
x,am,kd=go('rule text')
print('   TP1 hour in which the price was ALSO at or above entry but the close was below (order unknown): after the entry hour',(am==1).sum(),' in the entry hour',(am==2).sum(),' with TP2 in the same hour',(am>=3).sum())
go('rest closed at entry if TP1 hour touched entry (not entry hour)',pess=1)
go('  same, entry hour too when its high was >0.1% above entry (worst case)',pess=2)
go('stop fills at the open when the hour opens past it',gapstop=1)
for th in (.0005,.001,.0025,.005): go(f'targets need the price {th*100:.2f}% beyond them',thru=th)
for sl in (.002,.005,.01): go(f'stops slip {sl*100:.1f}%',slipstop=sl)
for si in (.001,.0025,.005): go(f'entry {si*100:.2f}% worse',slipin=si)
go('all: worst order (not entry hour), 0.1% beyond, stops slip 0.5%, entry 0.1% worse, gaps',pess=1,thru=.001,slipstop=.005,slipin=.001,gapstop=1)
go('all with worst order in the entry hour too',pess=2,thru=.001,slipstop=.005,slipin=.001,gapstop=1)
