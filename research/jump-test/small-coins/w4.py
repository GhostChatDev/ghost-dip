# Real people who trade small coins: pick wallets blindly from many trades of many coins, leave the robots out, read every trade of the rest for 14 days.
import wallets as w,json,gzip,random,collections,os,time,sys
import concurrent.futures as cf
T0=time.time();LIM=float(sys.argv[1])*60;R=random.Random(17);NCOIN=int(sys.argv[2]);PER=int(sys.argv[3]);NFIT=int(sys.argv[4])
left=lambda:LIM-(time.time()-T0)
# 1. trades of coins that were traded today, the busy and the quiet ones
fJ='data/w/J2.json'
if os.path.exists(fJ): J=json.load(open(fJ))
else:
    last=None
    for l in gzip.open('data/rec.jsonl.gz','rt'): last=l
    c=[x for x in json.loads(last)['rows'] if 2e4<=(x['mc'] or 0)<=2e6 and x.get('gp') and ((x.get('1h') or {}).get('numTraders') or 0)>=15]
    R.shuffle(c);c=c[:NCOIN];J=[]
    with cf.ThreadPoolExecutor(5) as ex: S=list(ex.map(lambda x:(x['gp'],w.rpc('getSignaturesForAddress',[x['gp'],{'limit':1000}])),c))
    for gp,s in S:
        s=[x for x in s or [] if not x['err']];J+=[x['signature'] for x in R.sample(s,min(PER,len(s)))]
    json.dump(J,open(fJ,'w'))
print('coins',NCOIN,'trades to read',len(J),flush=True)
pools={x['pump_swap_pool'] for x in json.load(open('data/all.json'))}
for l in gzip.open('data/rec.jsonl.gz','rt'):
    pools|={x.get('gp') for x in json.loads(l)['rows']}
# 2. who made each trade: the signer whose coins changed, else the other owner (some apps sign for the user)
fO='data/w/own2.jsonl';G=[json.loads(l) for l in open(fO)] if os.path.exists(fO) else [];done={g[0] for g in G};out=open(fO,'a')
def one(sig):
    if left()<0: return
    t=w.rpc('getTransaction',[sig,{'encoding':'json','commitment':'confirmed','maxSupportedTransactionVersion':1}])
    if not t: return
    m=t['meta'];d=collections.defaultdict(float)
    for s,l in ((1,m['postTokenBalances'] or []),(-1,m['preTokenBalances'] or [])):
        for b in l:
            if b['mint'] not in w.USD and b['mint']!=w.SOL: d[(b.get('owner'),b['mint'])]+=s*float(b['uiTokenAmount']['uiAmount'] or 0)
    k=t['transaction']['message']['accountKeys'][0];r=[(o,mi,v) for (o,mi),v in d.items() if abs(v)>0 and o and o not in pools]
    who=k if any(o==k for o,_,_ in r) else (max((abs(v),o) for o,_,v in r)[1] if r else None);g=[sig,who,len(r)];G.append(g);out.write(json.dumps(g)+'\n');out.flush()
with cf.ThreadPoolExecutor(7) as ex: list(ex.map(one,[x for x in J if x not in done]))
W=collections.Counter(g[1] for g in G if g[1]);print('trades read',len(G),'wallets',len(W),round((time.time()-T0)/60,1),'min',flush=True)
# 3. how busy is each
fB='data/w/busy.json';B=json.load(open(fB)) if os.path.exists(fB) else {}
def two(a):
    if left()<0: return
    s=w.rpc('getSignaturesForAddress',[a,{'limit':1000}])
    if s: B[a]=[(x['signature'],x['blockTime']) for x in s if not x['err'] and x['blockTime']>w.NOW-w.DAYS*86400]+[('full',s[-1]['blockTime'])]*(len(s)==1000 and s[-1]['blockTime']>w.NOW-w.DAYS*86400)
with cf.ThreadPoolExecutor(5) as ex: list(ex.map(two,sorted(a for a in W if a not in B)))
json.dump(B,open(fB,'w'));print('wallets looked at',len(B),round((time.time()-T0)/60,1),'min',flush=True)
# 4. every trade of the ones that trade like a person: 20 to 450 good transactions in 14 days
ok=[]
for a,s in sorted(B.items()):
    full=any(x[0]=='full' for x in s);s=[x for x in s if x[0]!='full']
    if not full and 20<=len(s)<=450: ok.append((a,s))
random.Random(8).shuffle(ok);print('trade like a person',len(ok),'of',len(B),flush=True);nr=0
for a,s in ok:
    f=f'data/w/{a}.json'
    if os.path.exists(f): nr+=1;continue
    if left()<60 or nr>=NFIT: break
    def three(x):
        t=w.rpc('getTransaction',[x[0],{'encoding':'json','commitment':'confirmed','maxSupportedTransactionVersion':1}]);return (x[1],*w.read(t,a)) if t else None
    with cf.ThreadPoolExecutor(7) as ex: res=[y for y in ex.map(three,s) if y]
    json.dump({'w':a,'n':len(s),'tx':sorted(res,key=lambda y:y[0])},open(f,'w'));nr+=1
    print(time.strftime('%H:%M:%S'),nr,a[:5],len(s),len(res),flush=True)
print('DONE',nr,round((time.time()-T0)/60,1),'min',flush=True)
