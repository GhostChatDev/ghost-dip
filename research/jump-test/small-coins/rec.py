# Every 5 minutes: Jupiter's popular-coin lists with all their counts (buyers, holders, real traders), and the same numbers for every small coin seen before.
import json,time,urllib.request,gzip,sys
B='https://api.jup.ag/tokens/v2/';L=['toptraded/5m','toptraded/1h','toptrending/5m','toptrending/1h','toporganicscore/5m']
end=time.time()+float(sys.argv[1])*3600;seen={}
import os
if os.path.exists('data/rec.jsonl.gz'): # old lines: go on with the same coins
    for l in gzip.open('data/rec.jsonl.gz','rt'):
        for x in json.loads(l)['rows']: seen[x['id']]=1
def get(u):
    for k in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(B+u,headers={'user-agent':'research'}),timeout=30))
        except Exception: time.sleep(3+3*k)
    return []
def slim(x):
    a=x.get('audit') or {}
    r={'id':x['id'],'mc':x.get('mcap'),'p':x.get('usdPrice'),'l':x.get('liquidity'),'h':x.get('holderCount'),'o':x.get('organicScore'),'g':x.get('graduatedAt'),'gp':x.get('graduatedPool'),'b':(x.get('firstPool') or {}).get('createdAt'),'pad':x.get('launchpad'),'top':a.get('topHoldersPercentage'),'dev':a.get('devBalancePercentage'),'dm':a.get('devMigrations'),'dn':a.get('devMints'),'ma':a.get('mintAuthorityDisabled'),'fa':a.get('freezeAuthorityDisabled'),'v':x.get('isVerified'),'sus':a.get('isSus'),'tw':bool(x.get('twitter')),'ct':x.get('ctLikes'),'sm':x.get('smartCtLikes')}
    for k in('5m','1h','6h','24h'): r[k]=x.get('stats'+k)
    return r
while time.time()<end:
    t0=time.time();rows={};on={}
    for l in L:
        for i,x in enumerate(get(l+'?limit=100')):
            rows[x['id']]=x;on.setdefault(x['id'],{})[l]=i
        time.sleep(1.5)
    for i,x in rows.items():
        if 6000<=(x.get('mcap') or 0)<=1500000: seen[i]=time.time()
    old=[m for m in seen if m not in rows][-600:]
    for i in range(0,len(old),100):
        for x in get('search?query='+','.join(old[i:i+100])): rows[x['id']]=x
        time.sleep(1.5)
    with gzip.open('data/rec.jsonl.gz','at') as f:
        f.write(json.dumps({'t':t0,'rows':[{**slim(x),'on':on.get(i)} for i,x in rows.items() if i in seen]})+'\n')
    print(time.strftime('%H:%M:%S'),'coins',len(seen),'rows',len(rows),flush=True)
    time.sleep(max(1,300-(time.time()-t0)))
