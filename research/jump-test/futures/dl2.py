# the same download, split over 4 processes
import sys,time,os,io,zipfile,numpy as np,pandas as pd,concurrent.futures as cf
from dl import *
def part(a):
    i,LIM,T0=a;S=[s for s in symbols() if s.endswith('USDT') and '_' not in s];todo=[s for s in S if not os.path.exists(f'k/{s}.npz')][i::4];n=[0]
    def fetch(k): return get(B+k)
    ex=cf.ThreadPoolExecutor(22)
    for s in todo:
        if time.time()-T0>LIM: break
        try:
            R=[]
            for b in ex.map(fetch,keys(s)):
                if not b: continue
                z=zipfile.ZipFile(io.BytesIO(b));t=z.read(z.namelist()[0]);h=0 if not t[:1].isdigit() else None
                R.append(pd.read_csv(io.BytesIO(t),header=h,usecols=[0,1,2,3,4,7,8,10]).to_numpy(float));n[0]+=1
            a=np.concatenate(R) if R else np.zeros((0,8));a[:,0]/=1000
            if len(a): a=a[np.argsort(a[:,0],kind='stable')];a=a[np.concatenate([[True],np.diff(a[:,0])>0])]
            np.savez_compressed(f'k/{s}.npz',a=a)
        except Exception as e: print(s,repr(e)[:90],flush=True)
    ex.shutdown(wait=False,cancel_futures=True);return n[0]
if __name__=='__main__':
    T0=time.time();LIM=float(sys.argv[1])
    with cf.ProcessPoolExecutor(4) as ex: n=sum(ex.map(part,[(i,LIM,T0) for i in range(4)]))
    print('files',n,'coins done',len(os.listdir('k')),round(time.time()-T0),'s',flush=True)
