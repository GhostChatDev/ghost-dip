# Real wallets that trade small coins today: what did each make on every coin it bought in the last 14 days?
import json,gzip,time,random,threading,urllib.request,urllib.error,os,sys,collections
import concurrent.futures as cf
RPC='https://api.mainnet-beta.solana.com';SOL='So11111111111111111111111111111111111111112'
USD={'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'}
os.makedirs('data/w',exist_ok=True);R=random.Random(5);NOW=time.time();DAYS=14
class Pace:
    def __init__(s,gap): s.g=gap;s.n=0;s.l=threading.Lock()
    def wait(s):
        with s.l: w=max(0,s.n-time.time());s.n=max(s.n,time.time())+s.g
        time.sleep(w)
P={'getTransaction':Pace(.262),'getSignaturesForAddress':Pace(.262)}
def rpc(m,p):
    for k in range(9):
        P[m].wait()
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(RPC,json.dumps({'jsonrpc':'2.0','id':1,'method':m,'params':p}).encode(),{'content-type':'application/json'}),timeout=25))
            if 'error' in d: raise RuntimeError(str(d['error'])[:80])
            return d['result']
        except Exception as e: time.sleep(1+1.5*k)
    return None
def step1(npools=36): # wallets seen trading $50 or more in small coins now
    if os.path.exists('data/w/seen.json'): return json.load(open('data/w/seen.json'))
    last=None
    for l in gzip.open('data/rec.jsonl.gz','rt'): last=l
    c=[x for x in json.loads(last)['rows'] if 3e4<=(x['mc'] or 0)<=1.2e6 and x.get('gp') and ((x.get('1h') or {}).get('numTraders') or 0)>=40]
    R.shuffle(c);W=collections.defaultdict(lambda:[0,0.]);n=0
    for x in c[:npools]:
        for k in range(8):
            try:
                d=json.load(urllib.request.urlopen(urllib.request.Request(f"https://api.geckoterminal.com/api/v2/networks/solana/pools/{x['gp']}/trades?trade_volume_in_usd_greater_than=50",headers={'accept':'application/json','user-agent':'research'}),timeout=25))['data'];break
            except Exception as e: d=[];time.sleep(7+3*k)
        n+=len(d)
        for q in d:
            a=q['attributes'];w=W[a['tx_from_address']];w[0]+=1;w[1]+=float(a['volume_in_usd'])
        time.sleep(4)
    W={k:v for k,v in W.items()};json.dump(W,open('data/w/seen.json','w'));print('coins looked at',min(npools,len(c)),'trades',n,'wallets',len(W),flush=True);return W
def step2(W,m): # how busy each is; robots with over 100 transactions a day are left out
    f='data/w/busy.json';B=json.load(open(f)) if os.path.exists(f) else {}
    L=sorted(W);random.Random(6).shuffle(L);L=[w for w in L if w not in B][:max(0,m-len(B))]
    def one(w): return w,rpc('getSignaturesForAddress',[w,{'limit':1000}])
    with cf.ThreadPoolExecutor(5) as ex:
        for w,s in ex.map(one,L):
            if s: B[w]=[(x['signature'],x['blockTime']) for x in s if not x['err'] and x['blockTime']>NOW-DAYS*86400]+[('full',s[-1]['blockTime'])]*(len(s)==1000)
    json.dump(B,open(f,'w'));return B
def read(tx,w):
    m=tx['meta'];k=tx['transaction']['message']['accountKeys'];lo=m.get('loadedAddresses') or {}
    k=k+(lo.get('writable') or [])+(lo.get('readonly') or []);d=collections.defaultdict(float)
    if w in k: i=k.index(w);d[SOL]+=(m['postBalances'][i]-m['preBalances'][i]+(m['fee'] if i==0 else 0))/1e9
    for s,l in ((1,m['postTokenBalances'] or []),(-1,m['preTokenBalances'] or [])):
        for b in l:
            if b.get('owner')==w: d[b['mint']]+=s*float(b['uiTokenAmount']['uiAmount'] or 0)
    sol=d.pop(SOL,0);usd=sum(d.pop(u,0) for u in list(d) if u in USD)
    return round(sol,6),round(usd,3),{a:b for a,b in d.items() if abs(b)>0},m['fee']/1e9
def step3(B,n):
    ok=[]
    for w,s in B.items():
        full=any(x[0]=='full' for x in s);s=[x for x in s if x[0]!='full']
        if not full and 30<=len(s)<=500: ok.append((w,s))
    random.Random(8).shuffle(ok);print('wallets checked',len(B),'fit (30-500 transactions in 14 days)',len(ok),flush=True)
    for w,s in ok[:n]:
        f=f'data/w/{w}.json'
        if os.path.exists(f): continue
        def one(x):
            t=rpc('getTransaction',[x[0],{'encoding':'json','commitment':'confirmed','maxSupportedTransactionVersion':1}]);return (x[1],*read(t,w)) if t else None
        with cf.ThreadPoolExecutor(7) as ex: out=[y for y in ex.map(one,s) if y]
        json.dump({'w':w,'n':len(s),'tx':sorted(out)},open(f,'w'))
        print(time.strftime('%H:%M:%S'),w[:5],len(s),len(out),flush=True)
if __name__=='__main__':
    W=step1();B=step2(W,int(sys.argv[1]));step3(B,int(sys.argv[2]));print('DONE',flush=True)
