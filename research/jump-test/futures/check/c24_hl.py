import json, numpy as np, pandas as pd, time
from eng import *
TF=set(json.load(open(D+'check1/tradfi2.json')))
F=json.load(open(D+'hl/first.json')); r=pd.read_pickle(D+'check1/base.pkl'); print('Hyperliquid coins',len(F),'with a first day',sum(v[0] is not None for v in F.values()),'taken off',sum(v[1] for v in F.values()))
def base(s):
    s=s[:-4]
    for p in ('1000000','1000','1M'):
        if s.startswith(p) and len(s)>len(p): return s[len(p):]
    return s
hl={}
for k,v in F.items():
    n=k[1:] if k[0]=='k' and k[1:].isupper() else k
    if v[0]: hl[n]=(v[0],v[1])
r['hl0']=r.sym.map(lambda s:hl.get(base(s),(np.nan,0))[0]); r['tf']=r.sym.isin(TF)
on=r[r.hl0.notna()&(r.hl0<=r.t)]
print('rule bets in 2025-26 on Binance prices:',len(r),'; coin listed on Hyperliquid by the entry hour:',len(on),'(%.0f%%)'%(len(on)/len(r)*100),'real coins',(~on.tf).sum())
def d(x,t): 
    x=x.net.values; print(f'  {t}: n {len(x)} won {(x>0).mean()*100:.0f}% avg {x.mean()*100:+.2f}% worst {x.min()*100:.0f}% t {x.mean()/x.std()*len(x)**.5:.2f}')
d(on,'also on Hyperliquid'); d(r[~r.index.isin(on.index)],'not on Hyperliquid at that time'); d(r[~r.index.isin(on.index)&~r.tf],'not there, real coins')
q=pd.to_datetime(on.t,unit='s').dt.to_period('Q'); print((on.groupby(q).net.agg(['size','mean'])*[1,100]).round(2).T.to_string())
n=[v[0] for v in F.values() if v[0] and ts(2024,12,2)<=v[0]<ts(2026,11,1)]; print('coins first listed on Hyperliquid itself between Dec 2024 and Oct 2026:',len(n), 'by quarter',pd.Series(pd.to_datetime(n,unit='s')).dt.to_period('Q').value_counts().sort_index().to_dict())
# the rule with 30 days counted from the Hyperliquid listing, but on Binance prices when that coin exists there
from c03_rebuild import *
C=load(); inv={}
for s in C: inv.setdefault(base(s),s)
rows=[]
for k,(t0,dl) in hl.items():
    if k not in inv or t0 is None: continue
    s=inv[k]; d_=C[s]; g=d_['g']
    for lab in (0,):
        e0=(t0-d_['t0'])//H
        if -26<=e0<0: e0=0      # the exchange date is a whole day (00:00 UTC): same-day listings
        e=e0+720+1
        if e0<0 or e0+3>=len(g) or e+1>=len(g) or e<25: continue
        t=d_['t0']+e*H
        if not ts(2025,1,1)<=t<ts(2026,12,1): continue
        if np.nansum(g[e-24:e,4])<1e6 or not g[e-1,3]<g[e0+3,3]: continue
        got,fu,xi,kk,mf,ma=short2(g[:,0],g[:,1],g[:,2],g[:,3],d_['fr'],e,.05,.2,.5,72,0); rows.append((k,t,got+fu-COST))
z=pd.DataFrame(rows,columns='sym t net'.split()); d(z,'30 days counted from the Hyperliquid listing day, Binance prices'); z['same']=[abs(hl[k][0]-C[inv[k]]['t0'])<26*3600 for k in z.sym]; d(z[z.same],'   listed on both within a day'); d(z[~z.same],'   listed on Hyperliquid at another time'); print(z.sort_values('net').head(4).to_string())
