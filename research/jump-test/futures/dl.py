import urllib.request,urllib.parse,re,json,sys,time,os,io,zipfile,threading,numpy as np
import concurrent.futures as cf
B='https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/'
def get(u,n=6):
    u=urllib.parse.quote(u,safe=':/?&=%.-_~')
    for k in range(n):
        try: return urllib.request.urlopen(u,timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code==404: return None
            time.sleep(1+k)
        except Exception: time.sleep(1+k)
    raise RuntimeError(u)
def symbols():
    if os.path.exists('sym.json'): return json.load(open('sym.json'))
    S=[];m=''
    while True:
        x=get(B+'?delimiter=/&prefix=data/futures/um/monthly/klines/&marker='+m).decode();p=re.findall(r'<Prefix>data/futures/um/monthly/klines/([^/<]+)/</Prefix>',x);S+=p
        n=re.search(r'<NextMarker>([^<]+)</NextMarker>',x)
        if not n: break
        m=n.group(1)
    json.dump(S,open('sym.json','w'));return S
def keys(s,kind='klines',sub='/1h'):
    x=get(B+f'?prefix=data/futures/um/monthly/{kind}/{s}{sub}/&max-keys=1000').decode()
    return [k for k in re.findall(r'<Key>([^<]+)</Key>',x) if k.endswith('.zip')]
def rows(key):
    b=get(B+key)
    if not b: return None
    z=zipfile.ZipFile(io.BytesIO(b));t=z.read(z.namelist()[0]).decode().strip().split('\n')
    if t and not t[0][:1].isdigit(): t=t[1:]
    return [l.split(',') for l in t if l]
if __name__=='__main__':
    T0=time.time();LIM=float(sys.argv[1]);S=[s for s in symbols() if s.endswith('USDT') and '_' not in s];print('coins',len(S),flush=True)
    todo=[s for s in S if not os.path.exists(f'k/{s}.npz')]
    def one(s):
        if time.time()-T0>LIM: return 0
        K=keys(s);R=[]
        for k in K:
            r=rows(k)
            if r: R+=r
        a=np.array([[float(x[0])/1000,float(x[1]),float(x[2]),float(x[3]),float(x[4]),float(x[7]),float(x[8]),float(x[10])] for x in R]) if R else np.zeros((0,8))
        if len(a): a=a[np.argsort(a[:,0],kind='stable')];a=a[np.concatenate([[True],np.diff(a[:,0])>0])]
        np.savez_compressed(f'k/{s}.npz',a=a);return len(K)
    n=0
    with cf.ThreadPoolExecutor(48) as ex:
        for r in ex.map(one,todo): n+=r
    print('files',n,'coins done',len(os.listdir('k')),'of',len(S),round(time.time()-T0),'s',flush=True)
