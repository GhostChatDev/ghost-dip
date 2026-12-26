"""mark 3 (better than another coin at the same hours in 98% of tries), many more tries, author's own pool definition and fairer pools"""
import numpy as np, pandas as pd, json
from c09_grid import *
TF=set(json.load(open(D+'check1/tradfi2.json'))); r=pd.read_pickle(D+'check1/base.pkl').sort_values(['t','sym'])
Q=pd.read_pickle(D+'check1/pool.pkl')
@nb.njit(parallel=True)
def draws(st,cn,x,tries):
    out=np.zeros(tries)
    for q in nb.prange(tries):
        np.random.seed(1000+q); s=0.0
        for a in range(len(st)): s+=x[st[a]+np.random.randint(0,cn[a])]
        out[q]=s/len(st)
    return out
def run_(txt,sel,keep=None,tries=200000):
    q=Q[sel]; rr=r if keep is None else r[keep]; g=q.groupby('bet').net.apply(np.array); ids=[i for i in rr.index if i in g.index]
    X=[g[i] for i in ids]; cn=np.array([len(v) for v in X]); st=np.r_[0,np.cumsum(cn)[:-1]]; o=draws(st,cn,np.concatenate(X),tries); b=rr.loc[ids].net.mean()
    # exact mean and sd as well
    print(f"{txt:66s} n {len(ids)} rule {b*100:+.2f}% stand-ins {o.mean()*100:+.2f}% better in {np.mean(b>o)*100:.2f}% of {tries}  -> {'pass' if np.mean(b>o)>=.98 else 'FAIL'} at 98%")
    return np.mean(b>o)
yng=((Q.age>=10)&(Q.age<=90)&((Q.age<26)|(Q.age>34)))
real=(~Q.tf); kr=~r.sym.isin(TF).values
print('spread of a 1,000-try estimate near 98.4%%: +-%.1f points'%(2*np.sqrt(.984*.016/1000)*100))
run_('any other coin, 7+ days old (like the author)',(Q.age>=7.2).values)
run_('any other coin 7+ days old, real coins only on both sides',(real&(Q.age>=7.2)).values,kr)
run_('other young coins 10-90 days',yng.values)
run_('other young coins, real coins only on both sides',(yng&real).values,kr)
own=[]
for x in r.itertuples():
    k=names.index(x.sym); g=off[k]+(int(x.t)-T0[k])//H; p=pd.Series(np.r_[np.nan,np.diff(np.log(Cl[g-169:g]))]).std(); own.append(p)
r['vol']=own; vv=Q.bet.map(r.vol); like=(Q.vol/vv).between(.75,1.3333)
run_('any coin as wild (7-day swing within 25%)',like.values); run_('  real coins only on both sides',(like&real).values,kr)
# the rule on both sides random: the rule's own luck too -> difference with week resampling
m=Q[yng].groupby('bet').net.mean(); r['peer']=r.index.map(m); m2=Q[(Q.age>=7.2)].groupby('bet').net.mean(); r['any']=r.index.map(m2)
wk=((r.t//86400+3)//7).astype(int)
for c in ('peer','any'):
    z=r.dropna(subset=[c]); d=(z.net-z[c]); w=wk.loc[z.index]; s=d.groupby(w).sum(); n=d.groupby(w).size(); rg=np.random.default_rng(3); W=len(s)
    ix=rg.integers(0,W,(50000,W)); b=s.values[ix].sum(1)/n.values[ix].sum(1); q=np.quantile(b,[.025,.975])*100
    print(f"rule minus average of {'young coins' if c=='peer' else 'all other coins'} at the same hour: {d.mean()*100:+.2f}%, weeks resampled 95% range {q[0]:+.2f}% to {q[1]:+.2f}%, at or below zero {np.mean(b<=0)*100:.1f}%")
for k in (6,8): print(f'chance that at least one of {k} worthless rules passes a 1-in-{1/.026:.0f} (2.6%) mark by luck: {(1-(1-.026)**k)*100:.0f}%; a 1.6% mark: {(1-(1-.016)**k)*100:.0f}%')
