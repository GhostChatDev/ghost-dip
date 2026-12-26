import numpy as np, pandas as pd, json
from c09_grid import *
P=np.array([(.05,.2,.5,72.)]); TF=set(json.load(open(D+'check1/tradfi2.json')))
def val(day,w,low=1,vol=1e6,cls=None):
    en,ends,tt,ks,rel=signals(day,low,*WIN[w],vol=vol,cls=cls)
    x=grid(O,Hi,L,Cl,FR,en,ends,tt,P,COST,5)[0]; x=x[~np.isnan(x)]; return len(x),x.mean()*100,x.mean()/x.std()*len(x)**.5
print('entry later or earlier than the rule, in hours (avg % a bet, n):')
for h in (-96,-72,-48,-36,-24,-18,-12,-6,-3,-2,-1,0,1,2,3,6,12,18,24,30,36,42,48,60,72,96):
    a=val(30+h/24,'pre'); b=val(30+h/24,'test'); c=val(30+h/24,'test',cls=lambda s:s not in TF); print(f'{h:+4d} h   before 2025 {a[1]:+.2f} ({a[0]})   2025-26 {b[1]:+.2f} ({b[0]}) t {b[2]:.1f}   real coins only {c[1]:+.2f} ({c[0]})')
print('volume floor, 2025-26 / before 2025:')
for v in (0,3e5,1e6,3e6,5e6,1e7,3e7,1e8):
    a=val(30,'pre',vol=v); b=val(30,'test',vol=v); print(f'  ${v/1e6:.1f}M: before {a[1]:+.2f} ({a[0]})  after {b[1]:+.2f} ({b[0]}) t {b[2]:.1f}')
# by size inside the rule
r=pd.read_pickle(D+'check1/base.pkl'); r['tf']=r.sym.isin(TF); q=pd.qcut(r.v,4); print((r.groupby(q).net.agg(['size','mean','min'])*[1,100,100]).round(2).to_string())
# how the first-24h / 24-48h / 48-72h contribute, real coins, plain price
C=load(); 
for w,(a,b) in WIN.items():
    en,ends,tt,ks,rel=signals(30,1,a,b); z=[]
    for e,n in zip(en,ends):
        if e+71<=n: z.append([1-Cl[e+23]/O[e],1-Cl[e+47]/O[e],1-Cl[e+71]/O[e]])
    z=np.array(z)*100; print(w,'plain fall after 24/48/72 h: mean',z.mean(0).round(2),'median',np.median(z,0).round(2),'share falling',(z>0).mean(0).round(2))
