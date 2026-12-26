import numpy as np, glob, os, datetime as dt, collections
D='/tmp/claude-0/s/628747885808/scratchpad/bin/'
T=lambda s: dt.datetime.utcfromtimestamp(int(s)).strftime('%Y-%m-%d %H:%M:%S')
fs=sorted(glob.glob(D+'f/*.npy'))
emp=[];off=collections.Counter();step=collections.Counter();late=[]
allr=[]
for p in fs:
    s=os.path.basename(p)[:-4]
    f=np.load(p)
    if f.size==0: emp.append(s); continue
    t=f[:,0]
    off.update((t%3600).astype(int).tolist())
    step.update(np.round(np.diff(t)/3600).astype(int).tolist())
    allr.append(f[:,1])
    k=np.load(D+'k/'+s+'.npz')['a'][:,0]
    late.append((s,(t[0]-k[0])/3600,(k[-1]-t[-1])/3600,(np.diff(t)<=0).sum()))
print('files',len(fs),'empty',len(emp),emp[:20])
print('offset within hour',off.most_common(10))
print('step hours',step.most_common(20))
r=np.concatenate(allr)
print('rate: n',len(r),'mean',r.mean(),'pos share',(r>0).mean(),'min',r.min(),'max',r.max(),'q',np.quantile(r,[.001,.01,.05,.5,.95,.99,.999]))
import pandas as pd
l=pd.DataFrame(late,columns='s lag endlag back'.split())
print(l.describe())
print('funding starts > 24 h after prices'); print(l[l.lag>24].to_string()[:3000])
print('funding ends > 24 h before prices'); print(l[l.endlag>24].to_string()[:3000])
print('sample'); print([ (T(x[0]),x[1]) for x in np.load(D+'f/0GUSDT.npy')[:8]])
