# The owner's rule: two targets. Half is taken at TP1, the rest at TP2; after TP1 the stop of the rest goes to the entry price.
import numpy as np,time,sys,itertools,json
from b1 import *
from numba import njit,prange
@njit(cache=True)
def bet2(O,H,L,C,F,i,j,t1,t2,stop,hold,end,short,be):
    p=O[i,j];f=0.;got=0.;part=1.;st=stop
    for k in range(i,i+hold):
        if k>end or not C[k,j]>0:
            q=C[k-1,j]/p-1;return got+part*(-q if short else q),f,k-i,4,part<1
        if k>i: f+=part*(F[k,j] if short else -F[k,j])*O[k,j]/p
        if short: up=H[k,j]/p-1;dn=1-L[k,j]/p;op=O[k,j]/p-1;cl=1-C[k,j]/p
        else: up=1-L[k,j]/p;dn=H[k,j]/p-1;op=1-O[k,j]/p;cl=C[k,j]/p-1
        # up = how far it went against the bet, dn = how far with it. The stop counts first when one hour holds both.
        if up>=st: return got+part*-max(op,st),f,k-i+1,2,part<1
        if part==1. and dn>=t1:
            if dn>=t2: return .5*t1+.5*t2,f,k-i+1,1,True
            got=.5*t1;part=.5
            if be:
                st=0.
                if cl<=0: return got,f,k-i+1,2,True # back at the entry within the same hour
        elif dn>=t2: return got+part*t2,f,k-i+1,1,part<1
    q=C[i+hold-1,j]/p-1;return got+part*(-q if short else q),f,hold,3,part<1
@njit(cache=True)
def one2(I,J,O,H,L,C,F,last,t1,t2,stop,hold,slots,short,be,cost):
    n=len(I);out=np.zeros((n,6));m=0;free=np.zeros(slots,np.int64);who=np.full(slots,-1)
    for a in range(n):
        e=I[a]+1;j=J[a];s=-1;dup=False
        for k in range(slots):
            if free[k]>e and who[k]==j: dup=True
            if free[k]<=e and s<0: s=k
        if dup or s<0 or e>last[j] or not O[e,j]>0: continue
        g,f,h,w,half=bet2(O,H,L,C,F,e,j,t1,t2,stop,hold,last[j],short,be);free[s]=e+h;who[s]=j;out[m,0]=e;out[m,1]=j;out[m,2]=g+f-cost;out[m,3]=h;out[m,4]=w;out[m,5]=1. if half else 0.;m+=1
    return out[:m]
def st(r): s=np.sort(r);c=max(1,int(np.ceil(len(r)*.01)));return len(r),r.mean(),(r>0).mean(),s[:-c].mean(),r.min(),r.mean()/max(r.std(),1e-9)*np.sqrt(len(r))
if __name__=='__main__':
    from b6 import events
    import b6;b6.V=np.array(G['V'])
    t0=time.time();O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];b=S.index('BTCUSDT');A,B=hour(2020,1),hour(2025,1);b168=np.full(len(C),np.nan);b168[168:]=C[168:,b]/C[:-168,b]-1;res=[];n=0
    X=[x for x in itertools.product((.05,.1,.15,.2),(.2,.3,.4,.6),(.1,.15,.25,.5),(72,168,336),(True,False)) if x[1]>x[0]]
    for day in (1,2,3,7,14,30):
        for cn in ('any','coin up since listed','coin down since listed','Bitcoin up 7d','Bitcoin down 7d'):
            I,J=events(day,cn,C,None,first,last,b168,A,B)
            for t1,t2,sl,h,be in X:
                k=I+h<B
                if k.sum()<60: continue
                r=one2(I[k],J[k],O,H,L,C,F,last,t1,t2,sl,h,5,True,be,.001+FIX+.02/61)[:,2];n+=1
                if len(r)<60: continue
                z=st(r)
                if z[3]>0: res.append((z[5],day,cn,t1,t2,sl,h,be,*z[:5]))
    res.sort(key=lambda r:-r[0]);print('settings tried',n,'; above 0 without the best 1%:',len(res),round(time.time()-t0),'s')
    def line(r): return f"{r[1]}d after listing, {r[2]}, TP1 {r[3]:.0%} TP2 {r[4]:.0%} stop {r[5]:.0%} time {r[6]/24:.0f}d, stop to entry {'yes' if r[7] else 'no'}: {r[8]} bets, won {r[10]:.0%}, average {r[9]:+.2%}, w/o best 1% {r[11]:+.2%}, worst {r[12]:+.0%}, t {r[0]:.1f}"
    for r in res[:8]: print(line(r))
    print('stop to entry after TP1:');[print('  ',line(r)) for r in [r for r in res if r[7]][:4]]
    print('wins most often:');[print('  ',line(r)) for r in sorted([r for r in res if r[0]>3],key=lambda r:-r[10])[:4]]
    json.dump([list(map(lambda v:v if isinstance(v,(str,bool)) else float(v),r)) for r in res[:300]],open('tp.json','w'))
