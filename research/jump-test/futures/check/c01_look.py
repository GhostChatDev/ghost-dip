import numpy as np, glob, os, datetime as dt
D='/tmp/claude-0/s/628747885808/scratchpad/bin/'
T=lambda s: dt.datetime.utcfromtimestamp(int(s)).strftime('%Y-%m-%d %H:%M')
fs=sorted(glob.glob(D+'k/*.npz'))
rows=[]
for p in fs:
    s=os.path.basename(p)[:-4]
    a=np.load(p)['a']
    t=a[:,0]
    d=np.diff(t)
    rows.append((s,len(a),t[0],t[-1],(d!=3600).sum(), (d<=0).sum(), (d[d>3600].sum()/3600-(d>3600).sum()) if (d>3600).any() else 0, np.isnan(a).any(), (a[:,1:5]<=0).any(), (a[:,5]==0).sum(), (a[:,2]<np.maximum(a[:,1],a[:,4])-1e-12).sum(), (a[:,3]>np.minimum(a[:,1],a[:,4])+1e-12).sum()))
import pandas as pd
df=pd.DataFrame(rows,columns='sym n t0 t1 ngap nback miss nan nonpos zerovol badhi badlo'.split())
df['first']=[T(x) for x in df.t0]; df['last']=[T(x) for x in df.t1]
df.to_pickle(D+'check1/meta.pkl')
print(len(df)); print(df[['n','ngap','nback','miss','nan','nonpos','zerovol','badhi','badlo']].describe().T)
print(df[['sym','n','first','last','ngap','miss','zerovol']].head(20).to_string())
print('first hour-of-day distribution'); print(pd.Series([dt.datetime.utcfromtimestamp(x).hour for x in df.t0]).value_counts().sort_index().to_string())
m=[dt.datetime.utcfromtimestamp(x) for x in df.t0]
print('first at 00:00 of 1st of month:', sum(1 for x in m if x.day==1 and x.hour==0))
print('first at 00:00 any day:', sum(1 for x in m if x.hour==0))
print('dtype',a.dtype, a[:3])
