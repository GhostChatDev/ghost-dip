import numpy as np, pandas as pd
D='/tmp/claude-0/s/628747885808/scratchpad/bin/'
X=pd.read_pickle(D+'check1/grid.pkl'); X['avg']*=100; X['avg99']*=100
t=X[X.win=='test']; p=X[X.win=='pre']
for low in (1,0,-1):
    a=t[t.low==low]
    print(f'== 2025-26, lower-than-listing={low}: share of {len(a[a.day==30])} exit settings above 0 / median avg / best avg, by day')
    print(a.groupby('day').avg.agg([lambda v:(v>0).mean()*100,'median','max','min']).round(2).T.to_string())
a=t[(t.low==1)]
print('\n== exits near the rule, by day (rows) and stop (columns): avg % with TP1 5, TP2 20, 72h'); print(a[(a.tp1==.05)&(a.tp2==.2)&(a.hold==72)].pivot(index='day',columns='sl',values='avg').round(2).to_string())
print('\n== day (rows) and hold hours (columns): TP1 5, TP2 20, stop 50'); print(a[(a.tp1==.05)&(a.tp2==.2)&(a.sl==.5)].pivot(index='day',columns='hold',values='avg').round(2).to_string())
d=a[a.day==30]
print('\n== day 30: stop x hold (TP1 5,TP2 20)'); print(d[(d.tp1==.05)&(d.tp2==.2)].pivot(index='sl',columns='hold',values='avg').round(2).to_string())
print('\n== day 30: TP1 x TP2 (stop 50, 72h)'); print(d[(d.sl==.5)&(d.hold==72)].pivot(index='tp1',columns='tp2',values='avg').round(2).to_string())
print('\n== day 30, no lower-than-listing condition: TP1 x TP2 (stop 50, 72h)'); d0=t[(t.low==0)&(t.day==30)]; print(d0[(d0.sl==.5)&(d0.hold==72)].pivot(index='tp1',columns='tp2',values='avg').round(2).to_string())
r=d[(d.tp1==.05)&(d.tp2==.2)&(d.sl==.5)&(d.hold==72)].avg.iloc[0]
print('\nrank of the chosen exit among the 828 at day 30 in 2025-26: %d of %d'%((d.avg>r).sum()+1,len(d)))
al=a; print('rank among all days with the condition: %d of %d; share of all settings (20-40 days) above 0: %.0f%%, median %.2f%%'%((al.avg>r).sum()+1,len(al),(al.avg>0).mean()*100,al.avg.median()))
w=al[(al.day>=28)&(al.day<=31)]; o=al[(al.day<28)|(al.day>31)]
print('days 28-31: share above 0 %.0f%% median %.2f; other days 20-26 and 32-40: share above 0 %.0f%% median %.2f'%((w.avg>0).mean()*100,w.avg.median(),(o.avg>0).mean()*100,o.avg.median()))
# pre-2025 the same
pp=p[p.low==1]; w=pp[(pp.day>=28)&(pp.day<=31)]; o=pp[(pp.day<28)|(pp.day>31)]
print('pre-2025 days 28-31: share above 0 %.0f%% median %.2f; other days: share above 0 %.0f%% median %.2f'%((w.avg>0).mean()*100,w.avg.median(),(o.avg>0).mean()*100,o.avg.median()))
m=p.merge(t,on=['low','day','tp1','tp2','sl','hold'],suffixes=('_p','_t'))
m=m[m.low>=0]
print('correlation of pre-2025 and 2025-26 averages over all settings: %.2f'%m.avg_p.corr(m.avg_t))
m['tp']=m.avg_p/m.sd_p*np.sqrt(m.n_p)/100
top=m.sort_values('avg_p',ascending=False)
for k in (10,50,100,500): print(f'best {k} pre-2025 settings: pre {top.head(k).avg_p.mean():+.2f}%  -> 2025-26 {top.head(k).avg_t.mean():+.2f}%, above 0: {(top.head(k).avg_t>0).mean()*100:.0f}%, days {sorted(top.head(k).day.unique())}')
print(top.head(12)[['low','day','tp1','tp2','sl','hold','n_p','avg_p','n_t','avg_t']].round(2).to_string())
