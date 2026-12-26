import numpy as np, pandas as pd, json
from c09_grid import *
from c03_rebuild import desc
TF=set(json.load(open(D+'check1/tradfi2.json'))); r=pd.read_pickle(D+'check1/base.pkl').sort_values('t').reset_index(drop=True); r['tf']=r.sym.isin(TF)
# 1. how often does the 50% stop hit at day 30, and at other days
def stopshare(day,a,b,sel=None):
    en,ends,tt,ks,rel=signals(day,1,a,b); n=0;st=0;x=[];nos=[]
    for e,z,t in zip(en,ends,tt):
        last=min(e+71,z); net,xi=one(O,Hi,L,Cl,FR,e,last,O[e],.05,.2,.5); net-=COST
        x.append(net); hitstop=net<-.45
        st+=hitstop; n+=1
        if not hitstop: nos.append(net)
    return n,st,np.mean(x),np.mean(nos)
for w,(a,b) in WIN.items():
    rows=[(d,*stopshare(d,a,b)) for d in range(10,61)]
    X=pd.DataFrame(rows,columns='day n stops avg avg_nostop'.split()); o=X[(X.day<=26)|(X.day>=34)]; v=X[(X.day>=28)&(X.day<=31)]
    print(f"{w}: 50% stop hit: other days {o.stops.sum()}/{o.n.sum()} = {o.stops.sum()/o.n.sum()*100:.2f}% of bets; days 28-31 {v.stops.sum()}/{v.n.sum()} = {v.stops.sum()/v.n.sum()*100:.2f}%; day 30 {X[X.day==30].stops.iloc[0]}/{X[X.day==30].n.iloc[0]}")
    print(f"    average without the stopped ones: other days {np.average(o.avg_nostop,weights=o.n)*100:+.2f}%, days 28-31 {np.average(v.avg_nostop,weights=v.n)*100:+.2f}%, day 30 {X[X.day==30].avg_nostop.iloc[0]*100:+.2f}%")
    p=o.stops.sum()/o.n.sum(); n30=X[X.day==30].n.iloc[0]; 
    print(f"    with the stop rate of the other days, {n30} bets would have {p*n30:.1f} stops; average would be {(X[X.day==30].avg_nostop.iloc[0]*(1-p)-(.5+COST)*p)*100:+.2f}%")
# 2. one more or two more blow-ups
x=r.net.values
for k in (1,2,3,4,6,7): print(f'{k} more bets at -50%: average {(x.sum()-.502*k)/(len(x)+k)*100:+.2f}%',end='; ')
print(); print('blow-ups needed to erase the profit: %.1f'%(x.sum()/.502))
# 3. dollars and drawdown on $61 a bet
u=61*x; eq=np.cumsum(u[np.argsort(r.end.values)]); dd=(np.maximum.accumulate(np.r_[0,eq])-np.r_[0,eq]).max()
days=(B_:=ts(2026,12,1))-ts(2025,1,1); print(f'profit on $61 bets: ${u.sum():.0f} in {days/86400:.0f} days = ${u.sum()/(days/86400):.2f} a day; deepest fall from a high ${dd:.0f}; most money tied up $305')
# time below previous high
e=pd.Series(eq,index=pd.to_datetime(np.sort(r.end.values),unit='s')); hi=e.cummax(); under=(e<hi); 
g=(~under).cumsum(); L_=e.groupby(g).apply(lambda v:(v.index[-1]-v.index[0]).days); print('longest time without a new high: %d days, from %s'%(L_.max(), e.groupby(g).apply(lambda v:v.index[0]).iloc[L_.argmax()]))
# 4. clusters
print('open at once: ',pd.Series([((r.t<=t)&(r.end>t)).sum() for t in r.t]).value_counts().sort_index().to_dict())
wk=(r.t//86400+3)//7; W=r.groupby(wk).net.agg(['size','sum']); W=W.sort_values('sum')
print('weeks with bets',len(W),' worst 5 weeks (sum of bet returns %)',(W['sum'].head(5)*100).round(0).tolist(),W['size'].head(5).tolist(),' best 5',(W['sum'].tail(5)*100).round(0).tolist(),W['size'].tail(5).tolist())
print('without the best 5 weeks: average %+.2f%%'%(r[~wk.isin(W.tail(5).index)].net.mean()*100),' without the worst 5: %+.2f%%'%(r[~wk.isin(W.head(5).index)].net.mean()*100))
c=[];last=-1
for t,en in zip(r.t,r.end):
    if t>last: c.append(0)
    c[-1]+=1; last=max(last,en)
print('groups of overlapping bets:',len(c),'largest',sorted(c)[-5:])
# 5. real coins over time
rc=r[~r.tf]; m=pd.to_datetime(rc.t,unit='s').dt.to_period('M'); print('real-coin bets by month',m.value_counts().sort_index().to_dict())
a=rc[rc.t>=ts(2026,4,1)]; print('real coins Apr-Nov 2026: %d bets, avg %+.2f%%'%(len(a),a.net.mean()*100)); a=r[r.t>=ts(2026,4,1)]; print('all bets Apr-Nov 2026: %d, avg %+.2f%%'%(len(a),a.net.mean()*100))
h=pd.to_datetime(r.t,unit='s'); hy=h.dt.year.astype(str)+'H'+((h.dt.month-1)//6+1).astype(str); print((r.groupby(hy).net.agg(['size','mean'])*[1,100]).round(2).T.to_string())
f=r.tf; z=r[f].net; print('stock-type: n %d avg %+.2f%% t %.2f'%(len(z),z.mean()*100,z.mean()/z.std()*np.sqrt(len(z))))
