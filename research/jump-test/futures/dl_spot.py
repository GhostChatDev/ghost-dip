# The normal (spot) hourly prices of every coin that also has a future, for B7. Same public store. Run after sym.json exists: python3 dl_spot.py 3600
import sys,time,os,io,re,json,zipfile,numpy as np,pandas as pd,concurrent.futures as cf
from dl import B,get,symbols
def spot_symbols():
    if os.path.exists('spot_sym.json'): return json.load(open('spot_sym.json'))
    S=[];m=''
    while True:
        x=get(B+'?delimiter=/&prefix=data/spot/monthly/klines/&marker='+m).decode();S+=re.findall(r'<Prefix>data/spot/monthly/klines/([^/<]+)/</Prefix>',x)
        n=re.search(r'<NextMarker>([^<]+)</NextMarker>',x)
        if not n: break
        m=n.group(1)
    json.dump(S,open('spot_sym.json','w'));return S
def pairs():
    # future -> (normal market, how many coins one unit of the future is). The same name first, else without the 1000 in front.
    spot=set(spot_symbols());out={}
    for s in symbols():
        if not s.endswith('USDT') or '_' in s: continue
        if s in spot: out[s]=(s,1);continue
        for pre,n in (('1000000',1000000),('1000',1000),('1M',1000000)):
            if s.startswith(pre) and s[len(pre):] in spot: out[s]=(s[len(pre):],n);break
    json.dump(out,open('spotmap.json','w'));return out
def keys(s):
    x=get(B+f'?prefix=data/spot/monthly/klines/{s}/1h/&max-keys=1000').decode()
    return [k for k in re.findall(r'<Key>([^<]+)</Key>',x) if k.endswith('.zip')]
def part(a):
    i,LIM,T0,todo=a;n=0
    ex=cf.ThreadPoolExecutor(22)
    for s in todo[i::4]:
        if time.time()-T0>LIM: break
        try:
            R=[]
            for b in ex.map(lambda k:get(B+k),keys(s)):
                if not b: continue
                z=zipfile.ZipFile(io.BytesIO(b));t=z.read(z.namelist()[0]);h=0 if not t[:1].isdigit() else None
                R.append(pd.read_csv(io.BytesIO(t),header=h,usecols=[0,1,2,3,4,7]).to_numpy(float));n+=1
            a=np.concatenate(R) if R else np.zeros((0,6))
            if len(a):
                t=a[:,0];a[:,0]=np.where(t>1e14,t/1e6,np.where(t>1e11,t/1e3,t)) # from 2025 the store writes spot times in microseconds
                a=a[np.argsort(a[:,0],kind='stable')];a=a[np.concatenate([[True],np.diff(a[:,0])>0])]
            np.savez_compressed(f's/{s}.npz',a=a)
        except Exception as e: print(s,repr(e)[:90],flush=True)
    ex.shutdown(wait=False,cancel_futures=True);return n
if __name__=='__main__':
    T0=time.time();LIM=float(sys.argv[1]);os.makedirs('s',exist_ok=True)
    P=pairs();todo=sorted({v[0] for v in P.values() if not os.path.exists(f's/{v[0]}.npz')});print('futures with a normal market',len(P),'to get',len(todo),flush=True)
    with cf.ProcessPoolExecutor(4) as ex: n=sum(ex.map(part,[(i,LIM,T0,todo) for i in range(4)]))
    print('files',n,'coins done',len(os.listdir('s')),round(time.time()-T0),'s',flush=True)
