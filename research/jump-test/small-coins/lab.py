# Loads the 5-minute prices, makes what could be known at each moment, and what each way of selling would have made.
import json,glob,os,time,numpy as np
from numba import njit
HERE=os.path.dirname(os.path.abspath(__file__))+'/';SOL=61.0;D=61.0
def clean(c):
    a=np.array(sorted(c),float)
    if len(a)<3: return None
    a=a[(a[:,1:5]>0).all(1)]
    if len(a)<3: return None
    k=np.ones(len(a),bool);k[1:]=np.diff(a[:,0])>0;a=a[k];cl=a[:,4]
    bad=np.zeros(len(a),bool) # one candle five times off its neighbours on both sides is a wrong price
    bad[1:-1]=((cl[1:-1]>5*cl[:-2])&(cl[1:-1]>5*cl[2:]))|((cl[1:-1]<cl[:-2]/5)&(cl[1:-1]<cl[2:]/5))
    a=a[~bad];o,h,l,c=a[:,1],a[:,2],a[:,3],a[:,4]
    a[:,2]=np.minimum(np.maximum(h,np.maximum(o,c)),2*np.maximum(o,c));a[:,3]=np.maximum(np.minimum(l,np.minimum(o,c)),np.minimum(o,c)/2)
    return a
def grid(a,end):
    t0=int(a[0,0]);n=int(max(a[-1,0],min(end,a[-1,0]+86400))-t0)//300+1;i=((a[:,0]-t0)//300).astype(int)
    has=np.zeros(n,bool);has[i]=True;last=np.maximum.accumulate(np.where(has,np.arange(n),0))
    c=np.zeros(n);c[i]=a[:,4];c=c[last];o=c.copy();h=c.copy();l=c.copy();v=np.zeros(n)
    o[i]=a[:,1];h[i]=a[:,2];l[i]=a[:,3];v[i]=a[:,5]
    return t0,o,h,l,c,v
def load(files=None):
    P=[]
    for f in files or sorted(glob.glob(HERE+'data/c5/*.json')):
        d=json.load(open(f));a=clean(d['c'])
        if a is None: continue
        t0,o,h,l,c,v=grid(a,d['got']);P.append(dict(mint=d['mint'],born=d['born'],t0=t0,o=o,h=h,l=l,c=c,v=v,ath=d.get('ath')))
    return P
def fee(mc): # what the pool takes each way, by size of the coin in SOL
    m=mc/SOL;return np.select([m<1470,m<5000,m<20000,m<60000],[.012,.0105,.008,.0055],.003)
def liq(mc): return 72*np.sqrt(mc) # dollars on both sides of a finished pump.fun pool (measured on 6 live ones: 69 to 93)
def side(mc,D=D,app=.01): return fee(mc)+D/(liq(mc)/2)+app # part lost each way
FE='age mc v15 v60 v240 v1440 r5 r15 r30 r60 r240 r720 r1440 ddath dd24 up24 acc15 acc60 upv60 act2h act24h sd60 sd240 sinceath green60 hour turn1 turn24 range60 fromlow4 sincebirth'.split()
def feats(p):
    c,o,h,l,v=p['c'],p['o'],p['h'],p['l'],p['v'];n=len(c);i=np.arange(n);t=p['t0']+300*(i+1);F={}
    cv=np.concatenate([[0],np.cumsum(v)]);S=lambda k:cv[i+1]-cv[np.maximum(i+1-k,0)]
    F['age']=(t-p['born'])/3600;F['mc']=c*1e9
    for k,w in ((3,'v15'),(12,'v60'),(48,'v240'),(288,'v1440')): F[w]=S(k)
    for k,w in ((1,'r5'),(3,'r15'),(6,'r30'),(12,'r60'),(48,'r240'),(144,'r720'),(288,'r1440')): F[w]=np.where(i>=k,c/c[np.maximum(i-k,0)]-1,c/o[0]-1)
    ath=np.maximum.accumulate(c);F['ddath']=c/ath-1;F['sinceath']=(i-np.maximum.accumulate(np.where(c>=ath,i,0)))/12
    def roll(x,k,fn):
        from numpy.lib.stride_tricks import sliding_window_view as sw
        y=np.concatenate([np.full(k-1,x[0]),x]);return fn(sw(y,k),axis=1)
    hi24=roll(c,288,np.max);lo24=roll(c,288,np.min);F['dd24']=c/hi24-1;F['up24']=c/lo24-1
    F['fromlow4']=c/roll(c,48,np.min)-1;F['range60']=roll(h,12,np.max)/roll(l,12,np.min)-1
    F['acc15']=F['v15']/np.maximum(F['v60']/4,1);F['acc60']=F['v60']/np.maximum(F['v240']/4,1)
    up=np.concatenate([[0],np.cumsum(v*(c>o))]);F['upv60']=(up[i+1]-up[np.maximum(i-11,0)])/np.maximum(F['v60'],1)
    a=np.concatenate([[0],np.cumsum(v>0)]);F['act2h']=(a[i+1]-a[np.maximum(i-23,0)])/24;F['act24h']=(a[i+1]-a[np.maximum(i-287,0)])/np.minimum(i+1,288)
    r=np.concatenate([[0],np.diff(np.log(c))]);r2=np.concatenate([[0],np.cumsum(np.clip(r,-1,1)**2)])
    F['sd60']=np.sqrt((r2[i+1]-r2[np.maximum(i-11,0)])/12);F['sd240']=np.sqrt((r2[i+1]-r2[np.maximum(i-47,0)])/48)
    g=np.concatenate([[0],np.cumsum((c>o)*1.)]);F['green60']=(g[i+1]-g[np.maximum(i-11,0)])/12
    F['hour']=(t%86400)/3600;L=liq(F['mc']);F['turn1']=F['v60']/L;F['turn24']=F['v1440']/L;F['sincebirth']=c/o[0]-1
    F['t']=t.astype(float);return F
@njit(cache=True)
def exits(o,h,l,c,e,U,DN,T,trail,careful):
    # e = the candle after the look: bought at its open. Gives (price ratio at the sale, candles held, how: 1 up, 2 down, 3 time, 4 trail, 0 still open).
    n=len(c);p=o[e] if not careful else max(o[e],c[e]);pk=p
    j=e if not careful else e+1
    while j<n:
        if careful:
            r=c[j]/p;k=o[j+1]/p if j+1<n else r
            if DN>0 and r<=1-DN: return min(k,r),j-e+1,2
            if U>0 and r>=1+U: return min(k,r),j-e+1,1
            if trail>0 and c[j]<=pk*(1-trail): return min(k,r),j-e+1,4
            pk=max(pk,c[j])
            if j-e+1>=T: return min(k,r),j-e+1,3
        else:
            if DN>0 and l[j]<=p*(1-DN):
                s=1-DN;x=c[j]/p
                if o[j]/p<s: s=o[j]/p
                return (s if x>=s else (s+x)/2),j-e+1,2
            if trail>0 and l[j]<=pk*(1-trail) and j>e:
                s=pk*(1-trail)/p;x=c[j]/p
                if o[j]/p<s: s=o[j]/p
                return (s if x>=s else (s+x)/2),j-e+1,4
            if U>0 and h[j]>=p*(1+U): return 1+U,j-e+1,1
            pk=max(pk,c[j])
            if j-e+1>=T: return c[j]/p,j-e+1,3
        j+=1
    return c[n-1]/p,n-e,0
def net(r,mc,D=D,app=.01): # dollars a trade of D makes when the price goes r times
    return D*(1-side(mc,D,app))*r*(1-side(mc*r,D*r,app))-D-.04
def pool(r,mc,feeshare,D=D): # the same money as a share of the pool: half of it is swapped in and out, the price moves it by the square root
    c0=side(mc,D/2);inn=D-D/2*c0-.02;val=inn*np.sqrt(r);return val-val/2*side(mc*r,D/2)-.02+D*feeshare-D
