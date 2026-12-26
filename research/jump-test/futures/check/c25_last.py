import numpy as np, pandas as pd, json
from c09_grid import *
from c03_rebuild import sig, run, desc
TF=set(json.load(open(D+'check1/tradfi2.json')))
def ex(day,w,P,cap=5,low=1,cost=COST,cls=None):
    en,ends,tt,ks,rel=signals(day,low,*WIN[w],cls=cls); x=grid(O,Hi,L,Cl,FR,en,ends,tt,np.array([P]),cost,cap)[0]; x=x[~np.isnan(x)]; return x
def s(x): return f"n {len(x)} won {(x>0).mean()*100:.0f}% avg {x.mean()*100:+.2f}% sd {x.std()*100:.1f} t {x.mean()/x.std()*len(x)**.5:.2f} worst {x.min()*100:.0f}%"
print('what TP1/TP2 does (day 30, stop 50%, 72 h):')
for nm,P in (('rule TP1 5 / TP2 20, stop to entry',(.05,.2,.5,72)),('no targets, only stop 50% and 72 h',(9.,10.,.5,72)),('no targets, no stop',(9.,10.,99.,72))):
    print(f'  {nm:38s} before 2025: {s(ex(30,"pre",P))}   2025-26: {s(ex(30,"test",P))}')
print('places open at once:'); [print('  ',c,s(ex(30,'test',(.05,.2,.5,72),cap=c))) for c in (1,2,3,5,10,50)]
r=pd.read_pickle(D+'check1/base.pkl'); old=['KAIAUSDT','PUNDIXUSDT','SUSDT','AUSDT','SKYUSDT','FRAXUSDT','MANTRAUSDT','GRAMUSDT','DEGOUSDT']
print('old coins under a new name / listed late:',s(r[r.sym.isin(old)].net.values),'; without them',s(r[~r.sym.isin(old)].net.values))
sd=r.net.std()
for mu in (.0124,.01,.0057): print(f'bets needed to show an average of {mu*100:.2f}% at 95%: {int((1.96*sd/mu)**2)}; at the pace of Apr-Nov 2026 ({69/8:.1f} a month) = {int((1.96*sd/mu)**2)/(69/8):.0f} months')
# losing runs
x=r.sort_values('end').net.values; k=m=0
for v in x: k=k+1 if v<=0 else 0; m=max(m,k)
print('longest run of losing bets',m,'; average win %+.2f%%, average loss %+.2f%%'%(x[x>0].mean()*100,x[x<=0].mean()*100),'; bets worse than -10%%: %d, worse than -20%%: %d'%((x<-.1).sum(),(x<-.2).sum()))
# fills + cost all together, over weeks
import c07_fills as f7
