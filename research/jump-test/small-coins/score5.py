import numpy as np,warnings;warnings.filterwarnings('ignore')
from build import *
P,Z=build('score');Q=Z['mcx'];t=Z['t'];coin=Z['coin'].astype(int);o=np.lexsort((coin,t));R=np.random.default_rng(7)
plans=[('S1',(Z['r240']<=.0119)&(Z['r1440']>=1.51),(.15,.5,576,0.)),('S2',(Z['v60']<=1.02e4)&(Z['dd24']>=-.703)&(Z['sinceath']<=20.2),(.25,.5,288,0.)),('S3',(Z['r60']<=-.118)&(Z['hour']<=12.5),(.25,.5,288,0.))]
print('coins',len(P),'with moments from 17 Dec on',len(set(coin)),'moments',len(t),'days',len(set(t//86400)))
def walk(order,b): # in time order, at most 2 open, a coin not again for 24 h
    free=[0,0];last={};out=[]
    for a in order:
        if t[a]-last.get(coin[a],-1e18)<86400: continue
        k=0 if free[0]<=t[a] else 1 if free[1]<=t[a] else None
        if k is None: continue
        free[k]=t[a]+300*Z['HU'][a,b];last[coin[a]]=t[a];out.append(a)
    return np.array(out,int)
for nm,m,e in plans:
    b=EX.index(e);A=walk([a for a in o if m[a]],b);u=net(Z['RU'][A,b].astype(float),Q[A]);k=net(Z['RC'][A,b].astype(float),Q[A]);s=np.sort(u);days=len(set(t[A]//86400));al=net(Z['RU'][:,b].astype(float),Q)
    rnd=[]
    for q in range(1000): rnd.append(net(Z['RU'][(B:=walk(np.sort(R.choice(len(t),min(len(t),4*len(A)),replace=False))[np.argsort(t[np.sort(R.choice(len(t),min(len(t),4*len(A)),replace=False))])] if False else sorted(R.choice(len(t),min(len(t),4*len(A)),replace=False),key=lambda x:t[x]),b)[:len(A)]),b].astype(float),Q[B]).mean())
    rnd=np.array(rnd);mk=[len(A)>=40 and len(set(coin[A]))>=30 and days>=7,u.mean()>0 and s[:-3].mean()>0,(u.mean()>rnd).mean()>=.98,k.mean()>0]
    print(f"{nm}: {len(A)} trades on {len(set(coin[A]))} coins, {days} days, won {np.mean(u>0):.0%}, average ${u.mean():+.2f} (w/o best 3 {s[:-3].mean():+.2f}), careful ${k.mean():+.2f}, worst ${u.min():+.0f}; random moments ${rnd.mean():+.2f}, better in {(u.mean()>rnd).mean():.1%} | {mk} -> {'PASS' if all(mk) else 'FAIL'}; all {int(m.sum())} fitting moments ${al[m].mean():+.2f}")
for e in ((.5,.2,576,0.),(.25,.2,144,0.),(.15,.5,576,0.)):
    b=EX.index(e);x=net(Z['RU'][:,b].astype(float),Q);print('any moment',e,f'won {np.mean(x>0):.0%} average ${x.mean():+.2f}')
