# First look at the picking part: the plain odds, and which single number helps. One coin-day counts once.
import sys,numpy as np
from build import *
P,Z=build('pick');day=(Z['t']//86400).astype(int);cd=Z['coin']*100000+day%100000;u,g=np.unique(cd,return_inverse=True);cnt=np.bincount(g)
print('coins',len(P),'with moments',len(set(Z['coin'])),'coin-days',len(u),'moments',len(g),'days',len(set(day)))
def val(b,careful=False):
    R,W=(Z['RC'],Z['WC']) if careful else (Z['RU'],Z['WU']);x=net(R[:,b],Z['mcx']);x[W[:,b]==0]=np.nan;return x
def cdmean(x,m=None): # average over coin-days, and how sure (by day)
    ok=~np.isnan(x)&(True if m is None else m);n=np.bincount(g[ok],minlength=len(u));s=np.bincount(g[ok],x[ok],minlength=len(u));k=n>0;v=s[k]/n[k];d=(u[k]%100000)
    dm=np.array([v[d==q].mean() for q in set(d)]);return v.mean(),k.sum(),dm.std(ddof=1)/len(dm)**.5 if len(dm)>1 else np.nan
if __name__=='__main__':
    print('\nplain odds, buying at any allowed moment, 1 SOL, costs off:')
    for e in ((.5,.2,576,0.),(.5,.2,144,0.),(.25,.2,144,0.),(.15,.1,48,0.),(.15,.3,48,0.),(1.,.3,576,0.),(2.,.5,576,0.),(1.,.5,576,0.),(0.,.2,288,0.),(0.,.4,576,.4),(0.,.4,576,.25),(0.,.2,144,.15)):
        b=EX.index(e);x=val(b);y=val(b,True);w=cdmean(np.where(np.isnan(x),np.nan,x>0));a=cdmean(x);c=cdmean(y);print(f"+{e[0]:.0%} -{e[1]:.0%} {e[2]/12:.0f}h trail {e[3]:.0%}: wins {w[0]:.0%}, ${a[0]:+.2f} a trade (+-{2*a[2]:.2f}), careful ${c[0]:+.2f}, coin-days {a[1]}")
    b=EX.index((.5,.2,576,0.));x=val(b);y=val(b,True)
    print('\n+50/-20/48h by single number (lowest fifth ... highest fifth), $ a trade:')
    for f in FE+['breadth','alive']:
        q=np.quantile(Z[f],[.2,.4,.6,.8]);k=np.searchsorted(q,Z[f],'right');o=[cdmean(x,k==j)[0] for j in range(5)];n=[cdmean(x,k==j)[1] for j in range(5)];print(f'{f:10s}',' '.join(f'{a:+6.2f}' for a in o),'  cuts',np.round(q,3),'n',n)
