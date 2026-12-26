import numpy as np, pandas as pd, os, time, glob, json
from eng import *
S_=list(np.load(D+'g_S.npy')); H0=1567296000//3600
a=np.load(D+'score_B6b.npy'); A_=pd.DataFrame(dict(sym=[S_[int(j)] for j in a[:,1]],t=((a[:,0]+H0)*3600).astype(np.int64),net=a[:,2],hrs=a[:,3],how=a[:,4],half=a[:,5]))
r=pd.read_pickle(D+'check1/base.pkl'); m=A_.merge(r[['sym','t','net','kind','v']],on='sym',how='outer',suffixes=('_a','_m'))
print('author',len(A_),'mine',len(r),'both',m.net_a.notna().mul(m.net_m.notna()).sum())
print('only author:'); print(m[m.net_m.isna()].to_string()); print('only mine:'); print(m[m.net_a.isna()].to_string())
b=m.dropna(subset=['net_a','net_m']); print('same entry hour in',(b.t_a==b.t_m).sum(),'of',len(b),'; biggest difference in result %.4f%%'%((b.net_a-b.net_m).abs().max()*100))
print(b[(b.net_a-b.net_m).abs()>5e-4].to_string())
C=load()
for s in m[m.net_m.isna()].sym:
    d=C[s]; g=d['g']; print(s,'dollars in last 24h %.0f, in last 25h %.0f'%(np.nansum(g[697:721,4]),np.nansum(g[696:721,4])),'price vs hour-3 close %.4f'%(g[720,3]/g[3,3]-1))
print('== every rule scored on 2025-26 in the same run')
for f in sorted(glob.glob(D+'score_*.npy')):
    x=np.load(f)[:,2]; s=np.sort(x); k=max(1,int(np.ceil(len(x)*.01)))
    print(os.path.basename(f),'bets',len(x),'won %.0f%%'%((x>0).mean()*100),'avg %+.2f%%'%(x.mean()*100),'w/o best 1%% %+.2f%%'%(s[:-k].mean()*100),'worst %.0f%%'%(x.min()*100),'t %.2f'%(x.mean()/x.std()*len(x)**.5))
print('== file times'); 
for f in ('PREREG_B.md','b6.py','b6.json','tp.py','tp.json','score_all.py','score_B3a.npy','score_B6b.npy'): print(f,time.strftime('%H:%M:%S',time.gmtime(os.path.getmtime(D+f))),os.path.getsize(D+f))
tp=json.load(open(D+'tp.json')); print('== best picks with TP1/TP2 before 2025 (t, day, cond, tp1,tp2,stop,hold,be,n,avg,won,cut,worst)')
for q in tp[:12]: print([round(v,4) if isinstance(v,float) else v for v in q])
bb=[q for q in tp if q[7]]; print('best with stop to entry:'); [print([round(v,4) if isinstance(v,float) else v for v in q]) for q in bb[:3]]
print('days among the best 300',pd.Series([q[1] for q in tp]).value_counts().to_dict())
