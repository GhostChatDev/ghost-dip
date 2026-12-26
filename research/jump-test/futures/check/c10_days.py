import numpy as np, pandas as pd
from c09_grid import *
P=np.array([(.05,.2,.5,72.)])
rows=[]
for low in (1,0):
    for day in list(range(3,91)):
        r=[low,day]
        for w,(a,b) in WIN.items():
            en,ends,tt,ks,rel=signals(day,low,a,b)
            x=grid(O,Hi,L,Cl,FR,en,ends,tt,P,COST,5)[0]; x=x[~np.isnan(x)]
            r+= [len(x),x.mean()*100,x.mean()/x.std()*np.sqrt(len(x)),(x>0).mean()*100]
        rows.append(r)
X=pd.DataFrame(rows,columns='low day n_pre avg_pre t_pre won_pre n_test avg_test t_test won_test'.split())
X.to_pickle(D+'check1/days.pkl')
for low in (1,):
    y=X[X.low==low]
    print('low condition',low); print(y.round(2).to_string(index=False))
    print('mean over days 10-60: pre %.2f test %.2f; correlation of pre and test day profiles (10-60): %.2f'%(y[(y.day>=10)&(y.day<=60)].avg_pre.mean(),y[(y.day>=10)&(y.day<=60)].avg_test.mean(),np.corrcoef(y[(y.day>=10)&(y.day<=60)].avg_pre,y[(y.day>=10)&(y.day<=60)].avg_test)[0,1]))
y=X[X.low==0]; print('no condition: mean over days 10-60: pre %.2f test %.2f corr %.2f'%(y[(y.day>=10)&(y.day<=60)].avg_pre.mean(),y[(y.day>=10)&(y.day<=60)].avg_test.mean(),np.corrcoef(y[(y.day>=10)&(y.day<=60)].avg_pre,y[(y.day>=10)&(y.day<=60)].avg_test)[0,1]))
