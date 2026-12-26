import numpy as np, pandas as pd, json, time
from c09_grid import *
TF=set(json.load(open(D+'check1/tradfi2.json')))
r=pd.read_pickle(D+'check1/base.pkl').sort_values(['t','sym']); base=r.net.mean()
P=(.05,.2,.5,72)
# rolling 24h dollars and 7-day volatility per flat row
V24=np.full(len(V),np.nan); VOL=np.full(len(V),np.nan)
for k in range(len(names)):
    a,b=off[k],off[k+1]
    V24[a:b]=pd.Series(np.nan_to_num(V[a:b])).rolling(24).sum().values
    x=np.r_[np.nan,np.diff(np.log(Cl[a:b]))]; VOL[a:b]=pd.Series(x).rolling(168,min_periods=100).std().values
pool=[]  # for every bet: outcome of every other coin available at that hour
t0=time.time()
for x in r.itertuples():
    for k in range(len(names)):
        i=(int(x.t)-T0[k])//H           # row that starts at the entry hour
        if i<24 or off[k]+i>=off[k+1]: continue
        g=off[k]+i
        if np.isnan(O[g]) or not V24[g-1]>=1e6 or names[k]==x.sym: continue
        net,xi=one(O,Hi,L,Cl,FR,g,min(g+71,off[k+1]-1),O[g],*P[:3])
        pool.append((x.Index,k,i/24,VOL[g-1],net-COST,names[k] in TF))
Q=pd.DataFrame(pool,columns='bet k age vol net tf'.split()); Q.to_pickle(D+'check1/pool.pkl')
own=[]
for x in r.itertuples():
    k=names.index(x.sym); g=off[k]+(int(x.t)-T0[k])//H; own.append(VOL[g-1])
r['vol']=own
print('candidates',len(Q),'seconds',round(time.time()-t0,1)); print('median 7-day hourly swing: rule coins %.2f%%, other coins %.2f%%'%(r.vol.median()*100,Q.vol.median()*100))
rg=np.random.default_rng(7)
def test(txt,sel,keep=None,n=2000):
    q=Q[sel]; g={b:v.net.values for b,v in q.groupby('bet')}
    rr=r if keep is None else r[keep]
    ids=[i for i in rr.index if i in g]; b=rr.loc[ids].net.mean()
    M=np.array([[g[i][rg.integers(len(g[i]))] for i in ids] for _ in range(n)]) ; m=M.mean(1)
    print(f"{txt:62s} bets with a stand-in {len(ids)}, rule {b*100:+.2f}%, stand-ins {m.mean()*100:+.2f}% (sd {m.std()*100:.2f}), rule better in {np.mean(b>m)*100:.1f}% of {n}")
    return m
test('any other coin with $1M a day',np.ones(len(Q),bool))
test('  real coins only against real coins',(~Q.tf).values,keep=~r.sym.isin(TF).values)
test('other YOUNG coins (10-90 days, not 26-34)',((Q.age>=10)&(Q.age<=90)&((Q.age<26)|(Q.age>34))).values)
test('  real coins only',((~Q.tf)&(Q.age>=10)&(Q.age<=90)&((Q.age<26)|(Q.age>34))).values,keep=~r.sym.isin(TF).values)
vv=Q.bet.map(r.vol); test('any other coin with similar wildness (7-day swing within 25%)',((Q.vol/vv).between(.75,1.3333)).values)
test('  real coins only',((~Q.tf)&(Q.vol/vv).between(.75,1.3333)).values,keep=~r.sym.isin(TF).values)
