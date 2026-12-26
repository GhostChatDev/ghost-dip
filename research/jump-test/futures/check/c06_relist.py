"""coins taken off (>=24 h of zero volume or missing) and listed again in 2025-26 under the same name: the rule never sees them because
their 'first hour in this data' is old. What would they have done if the new start counted as a listing?"""
import numpy as np, pandas as pd
from eng import *
C=load(); rows=[]
for s,d in C.items():
    g=d['g']; z=(np.nan_to_num(g[:,4])==0).astype(int)
    dd=np.diff(np.r_[0,z,0]); a=np.where(dd==1)[0]; b=np.where(dd==-1)[0]
    for i,j in zip(a,b):
        if j-i>=24*5 and j<len(z):
            t=d['t0']+j*H
            if t<ts(2024,11,25): continue
            e=j+720
            if e+1>=len(g): rows.append((s,T(t),j-i,np.nan,np.nan,np.nan,0,'too late')); continue
            v=np.nansum(g[e-23:e+1,4]); rel=g[e,3]/g[j+3,3]-1
            got,fu,x,k,mf,ma=short2(g[:,0],g[:,1],g[:,2],g[:,3],d['fr'],e+1,.05,.2,.5,72,0)
            rows.append((s,T(t),j-i,rel,v,got+fu-COST,k,'taken' if (v>=1e6 and rel<0) else 'no signal'))
x=pd.DataFrame(rows,columns='sym relisted deadhours rel vol net kind status'.split()); print(x.to_string())
print('taken: mean',x[x.status=='taken'].net.mean(),len(x[x.status=='taken']))
