# B6: bet against new coins. Picked on coins listed before 2025; "score" runs the frozen ones once on 2025-2026.
import numpy as np,time,sys,itertools,json
from b1 import *
from b3 import one,sweep
def events(day,cn,C,D,first,last,b168,a,b):
    e=first+int(day*24);ok=(e<last)&(e>=a)&(e<b);j=np.nonzero(ok)[0];i=e[ok]
    # must be tradable: $1M a day over its last day
    v=np.array([V[max(x-24,0):x+1,y].sum() for x,y in zip(i,j)]);k=v>=1e6;i,j=i[k],j[k]
    base=C[first[j]+3,j] if len(j) else np.zeros(0) # price 3 hours after it was listed
    r=C[i,j]/base-1
    m={'any':np.ones(len(i),bool),'coin up since listed':r>0,'coin down since listed':r<=0,'Bitcoin up 7d':b168[i]>0,'Bitcoin down 7d':b168[i]<=0}[cn]
    i,j=i[m],j[m];o=np.argsort(i,kind='stable');return i[o],j[o]
if __name__=='__main__':
    t0=time.time();O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];b=S.index('BTCUSDT');A,B=hour(2020,1),hour(2025,1);b168=np.full(len(C),np.nan);b168[168:]=C[168:,b]/C[:-168,b]-1
    print('coins first listed per year:',{y:int(((first>=hour(y,1))&(first<hour(y+1,1))).sum()) for y in range(2020,2027)})
    X=np.array(list(itertools.product((.1,.2,.4,.6,9.),(.15,.25,.5,1.,9.),(24,72,168,336,720,1440))));res=[];n=0
    for day in (1,2,3,7,14,30):
        for cn in ('any','coin up since listed','coin down since listed','Bitcoin up 7d','Bitcoin down 7d'):
            I,J=events(day,cn,C,None,first,last,b168,A,B)
            if len(I)<60: continue
            for x in X:
                k=I+int(x[2])<B # it must have ended before the scoring part
                r=one(I[k],J[k],O,H,L,C,F,last,x[0],x[1],int(x[2]),5,True,.001+FIX);n+=1
                if len(r)<60: continue
                s=np.sort(r);c=max(1,int(np.ceil(len(r)*.01)));cut=s[:-c].mean()
                if cut>0: res.append((r.mean()/r.std()*np.sqrt(len(r)),day,cn,*x,len(r),r.mean(),(r>0).mean(),cut,r.min()))
    res.sort(key=lambda r:-r[0]);print('settings tried',n,'; above 0 without the best 1%, with 60+ bets:',len(res))
    for r in res[:14]: print(f"{r[1]} days after listing, {r[2]}, take {r[3]:.0%} stop {r[4]:.0%} time {r[5]/24:.0f}d: {r[6]} bets, won {r[8]:.0%}, average {r[7]:+.2%}, w/o best 1% {r[9]:+.2%}, worst {r[10]:+.0%}, t {r[0]:.1f}")
    json.dump([list(map(lambda v:v if isinstance(v,str) else float(v),r)) for r in res[:300]],open('b6.json','w'));print('with a stop of 50% or less:')
    for r in [r for r in res if r[4]<=.5][:6]: print(f"   {r[1]} days after listing, {r[2]}, take {r[3]:.0%} stop {r[4]:.0%} time {r[5]/24:.0f}d: {r[6]} bets, won {r[8]:.0%}, average {r[7]:+.2%}, w/o best 1% {r[9]:+.2%}, worst {r[10]:+.0%}, t {r[0]:.1f}")
    print(round(time.time()-t0),'s')
