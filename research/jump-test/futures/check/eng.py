"""My own engine, written from the rule text only (author's code not opened yet)."""
import numpy as np, glob, os, datetime as dt, pickle
import numba as nb
D='/tmp/claude-0/s/628747885808/scratchpad/bin/'
H=3600
def ts(y,m,d,h=0): return int(dt.datetime(y,m,d,h,tzinfo=dt.timezone.utc).timestamp())
def T(s): return dt.datetime.fromtimestamp(int(s),dt.timezone.utc).strftime('%Y-%m-%d %H:%M')
CACHE=D+'check1/coins.pkl'
def load():
    """full hourly grid per coin (NaN price where the hour is missing), funding summed into the hour whose START equals the funding time"""
    if os.path.exists(CACHE): return pickle.load(open(CACHE,'rb'))
    out={}
    for p in sorted(glob.glob(D+'k/*.npz')):
        s=os.path.basename(p)[:-4]
        a=np.load(p)['a']; t=a[:,0].astype(np.int64)
        assert (t%H==0).all()
        n=int((t[-1]-t[0])//H)+1
        g=np.full((n,6),np.nan)   # o h l c dollars takerbuy
        i=(t-t[0])//H
        g[i,0:5]=a[:,1:6]; g[i,5]=a[:,7]
        f=np.load(D+'f/'+s+'.npy')
        ft=np.round(f[:,0]/H).astype(np.int64)*H
        fr=np.zeros(n)
        j=(ft-t[0])//H; ok=(j>=0)&(j<n)
        np.add.at(fr,j[ok],f[ok,1])
        fc=np.zeros(n); np.add.at(fc,j[ok],1.0)
        out[s]=dict(t0=int(t[0]),g=g,fr=fr,fc=fc,ft0=int(ft[0]),ft1=int(ft[-1]))
    pickle.dump(out,open(CACHE,'wb'),protocol=4)
    return out

@nb.njit(cache=True)
def short2(o,h,l,c,fr,e,tp1,tp2,sl,hold,mode):
    """Short opened at the open of row e.  half at entry*(1-tp1); then the stop goes to entry; other half at entry*(1-tp2).
    sl = stop above entry before TP1.  hold hours, closed at the close of row e+hold-1.
    stop first inside one hour.  mode bit0: gap-aware stops (fill at the open if the hour opens beyond the stop)
    returns gross (without cost), funding, exit row, exit kind (1 stop,2 tp1+be,3 tp1+tp2,4 time without tp1,5 time after tp1, 6 data end), mfe, mae"""
    E=o[e]; n=len(o)
    st=E*(1+sl); q=1.0; got=0.0; fund=0.0; hit1=False
    last=min(e+hold-1,n-1)
    mfe=0.0; mae=0.0; lastc=E
    for i in range(e,last+1):
        if np.isnan(o[i]): continue
        # funding paid at the start of row i on what is open then; the bet opens at the start of row e, so row e's funding is not counted
        if i>e: fund+=q*fr[i]
        lastc=c[i]
        if h[i]/E-1>mae: mae=h[i]/E-1
        if 1-l[i]/E>mfe: mfe=1-l[i]/E
        stop=E if hit1 else st
        if h[i]>=stop:
            px=stop
            if (mode&1) and o[i]>stop: px=o[i]
            got+=q*(1-px/E)
            return got,fund,i,(2 if hit1 else 1),mfe,mae
        if not hit1:
            if l[i]<=E*(1-tp1):
                got+=0.5*tp1; q=0.5; hit1=True
                if l[i]<=E*(1-tp2):
                    got+=0.5*tp2
                    return got,fund,i,3,mfe,mae
                if c[i]>=E:
                    return got,fund,i,2,mfe,mae
        else:
            if l[i]<=E*(1-tp2):
                got+=0.5*tp2
                return got,fund,i,3,mfe,mae
    got+=q*(1-lastc/E)
    k=5 if hit1 else 4
    if e+hold-1>n-1: k=6
    return got,fund,last,k,mfe,mae
COST=0.001+0.06/61
