# Moments and outcomes. part='pick' keeps only what ended before 17 Dec; part='score' keeps only moments from 17 Dec on (used once).
import sys,time,calendar,numpy as np
from lab import *
CUT=calendar.timegm((2026,12,17,0,0,0))
EX=[(U,D_,T,0.) for U in (.15,.25,.5,1.,2.,0.) for D_ in (.1,.2,.3,.5) for T in (12,48,144,288,576)]+[(0.,D_,T,tr) for tr in (.15,.25,.4) for D_ in (.2,.4) for T in (48,144,576)]
@njit(cache=True)
def run(o,h,l,c,E,X,careful):
    R=np.full((len(E),len(X)),np.nan,np.float32);H=np.zeros((len(E),len(X)),np.int32);W=np.zeros((len(E),len(X)),np.int8)
    for a in range(len(E)):
        for b in range(len(X)):
            r,k,w=exits(o,h,l,c,E[a],X[b,0],X[b,1],int(X[b,2]),X[b,3],careful);R[a,b]=r;H[a,b]=k;W[a,b]=w
    return R,H,W
def build(part,step=3,mcmin=6e4,mcmax=6e5,agemin=1.,v60=3000,v24=50000,P=None):
    P=P or load();X=np.array(EX);rows={k:[] for k in FE+['t','coin','i','mcx']};RU=[];RC=[];HU=[];HC=[];WU=[];WC=[]
    for k,p in enumerate(P):
        F=feats(p);n=len(p['c']);i=np.arange(n)
        ok=(F['mc']>=mcmin)&(F['mc']<=mcmax)&(F['age']>=agemin)&(F['v60']>=v60)&(F['v1440']>=v24)&(i%step==0)&(i<n-2)&(p['v']>0)
        ok&=(F['t']<CUT) if part=='pick' else (F['t']>=CUT)
        E=np.where(ok)[0]
        if not len(E): continue
        q=dict(p)
        if part=='pick': # nothing after the cut may be seen
            m=int((CUT-p['t0'])//300)
            for a in 'ohlcv': q[a]=p[a][:max(m,1)]
            E=E[E<len(q['c'])-2]
            if not len(E): continue
        for a in FE+['t']: rows[a].append(F[a][E])
        rows['coin'].append(np.full(len(E),k));rows['i'].append(E);rows['mcx'].append(q['o'][E+1]*1e9)
        for car,(A,B,C) in ((False,(RU,HU,WU)),(True,(RC,HC,WC))):
            r,hh,w=run(q['o'],q['h'],q['l'],q['c'],E+1,X,car);A.append(r);B.append(hh);C.append(w)
    Z={a:np.concatenate(v) for a,v in rows.items()};Z['RU'],Z['RC'],Z['HU'],Z['HC'],Z['WU'],Z['WC']=[np.concatenate(x) for x in (RU,RC,HU,HC,WU,WC)]
    # breadth: how the other coins did in the last hour, at the same moment
    g=Z['t']//900;u,inv=np.unique(g,return_inverse=True);n=np.bincount(inv);Z['breadth']=np.bincount(inv,Z['r60']>0)/n;Z['alive']=n[inv]*1.;Z['breadth']=Z['breadth'][inv]
    return P,Z
if __name__=='__main__':
    t=time.time();P,Z=build('pick');print('coins loaded',len(P),'moments',len(Z['t']),'coins with moments',len(set(Z['coin'])),'days',len(set(Z['t']//86400)),round(time.time()-t,1),'s')
    fee1=side(Z['mcx']);
    def show(U,Dn,T,tr=0.):
        b=EX.index((U,Dn,T,tr));out=[]
        for R,W in ((Z['RU'],Z['WU']),(Z['RC'],Z['WC'])):
            r=R[:,b];w=W[:,b];ok=w>0;x=net(r[ok],Z['mcx'][ok]);out.append(f"n {ok.sum()} up first {np.mean(w[ok]==1):.0%} won {np.mean(x>0):.0%} avg ${x.mean():+.2f}")
        print(f'+{U:.0%} -{Dn:.0%} {T/12:.0f}h trail {tr:.0%}: usual',out[0],'| careful',out[1])
    for a in ((.5,.2,576),(.25,.2,144),(1.,.3,576),(.15,.3,48)): show(*a)
