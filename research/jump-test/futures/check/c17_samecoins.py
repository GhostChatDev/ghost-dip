"""same coins, other days: how special is day 30?  also: was any choice of 'day' among 10..60 as good, and paired differences"""
import numpy as np, pandas as pd, json
from c09_grid import *
P=np.array([(.05,.2,.5,72.)]); r=pd.read_pickle(D+'check1/base.pkl')
rows={}
for w,(a,b) in WIN.items():
    # all coins, day d outcome without the cap, with the condition checked at that day
    tab={}
    for day in range(8,75):
        en,ends,tt,ks,rel=signals(day,1,a,b)
        x=grid(O,Hi,L,Cl,FR,en,ends,tt,P,COST,60)[0]
        tab[day]=pd.Series(x,index=[names[k] for k in ks])
    T_=pd.DataFrame(tab); m30=T_[30].mean(); oth=T_[[d for d in T_ if d<=26 or d>=34]]
    print(w,'day 30 no cap: n %d mean %+.2f%%; other days (8-26, 34-74): mean of all bets %+.2f%%'%(T_[30].notna().sum(),m30*100,np.nanmean(oth.values)*100))
    # paired: day 30 of a coin minus the mean of the same coin's other days
    both=T_[30].notna()&(oth.notna().sum(1)>=5); dif=(T_[30]-oth.mean(1))[both]
    print('   same coin, day 30 minus its other days: %+.2f%%, t %.2f, n %d'%(dif.mean()*100,dif.mean()/dif.std()*np.sqrt(len(dif)),len(dif)))
    pl=T_.mean()*100; blocks={f'{d}-{d+3}':round(pl.loc[d:d+3].mean(),2) for d in range(8,72,4)}; print('   4-day blocks:',blocks)
    w4=pd.Series({d:pl.loc[d:d+3].mean() for d in range(8,72)}); print('   28-31 block rank among all 4-day blocks: %d of %d'%((w4>w4[28]).sum()+1,len(w4)))
