# real funding of every futures coin, monthly files
import sys,time,os,io,zipfile,numpy as np,pandas as pd,concurrent.futures as cf
from dl import *
os.makedirs('f',exist_ok=True)
def part(a):
    i,LIM,T0=a;S=[s for s in symbols() if s.endswith('USDT') and '_' not in s];todo=[s for s in S if not os.path.exists(f'f/{s}.npy')][i::4];n=[0]
    ex=cf.ThreadPoolExecutor(22)
    for s in todo:
        if time.time()-T0>LIM: break
        try:
            R=[]
            for b in ex.map(lambda k:get(B+k),keys(s,'fundingRate','')):
                if not b: continue
                z=zipfile.ZipFile(io.BytesIO(b));t=z.read(z.namelist()[0]).decode().strip().split('\n');t=t if t[0][:1].isdigit() else t[1:]
                R+=[(float(x.split(',')[0])/1000,float(x.split(',')[-1])) for x in t if x];n[0]+=1
            np.save(f'f/{s}.npy',np.array(sorted(R)) if R else np.zeros((0,2)))
        except Exception as e: print(s,repr(e)[:90],flush=True)
    ex.shutdown(wait=False,cancel_futures=True);return n[0]
if __name__=='__main__':
    T0=time.time();LIM=float(sys.argv[1])
    with cf.ProcessPoolExecutor(4) as ex: n=sum(ex.map(part,[(i,LIM,T0) for i in range(4)]))
    print('files',n,'coins done',len(os.listdir('f')),round(time.time()-T0),'s',flush=True)
