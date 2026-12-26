# 5-minute prices from birth to now for every listed coin that once reached $77k, in random order (so that a part of it is a fair sample too).
import json,random,time,urllib.request,urllib.error,os,sys
GT='https://api.geckoterminal.com/api/v2/networks/solana/pools/';os.makedirs('data/c5',exist_ok=True)
V=[x for x in json.load(open('data/all.json')) if (x['ath_market_cap'] or 0)>=77e3 and x['pump_swap_pool']]
V.sort(key=lambda x:x['mint']);random.Random(11).shuffle(V);st={'ok':0,'429':0,'calls':0,'none':0};gap=2.0;t0=time.time();last=0
def get(p,before=None):
    global gap,last
    u=GT+p+'/ohlcv/minute?aggregate=5&limit=1000&currency=usd'+(f'&before_timestamp={before}' if before else '')
    for k in range(25):
        time.sleep(max(0,last+gap-time.time()));last=time.time();st['calls']+=1
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'accept':'application/json','user-agent':'research'}),timeout=30))['data']['attributes']['ohlcv_list']
        except urllib.error.HTTPError as e:
            if e.code==429: st["429"]+=1
            elif e.code in(404,422,400): return []
            else: time.sleep(3)
        except Exception: time.sleep(3)
    return None
W=83*3600
for n,x in enumerate(V):
    f=f"data/c5/{x['mint']}.json"
    if os.path.exists(f): continue
    b=x['created_timestamp']/1000;c=[];k=1;bad=False
    while True:
        end=b+k*W;m=get(x['pump_swap_pool'],int(end) if end<time.time() else None)
        if m is None: bad=True;break
        m=[q for q in m if b+(k-1)*W-300<=q[0]<end];c+=m
        # go on only while it is alive: it traded over $20k in the last day of this part
        if end>=time.time() or k>=12 or sum(q[5] for q in m if q[0]>end-86400)<20000: break
        k+=1
    if bad: continue
    json.dump({'mint':x['mint'],'pool':x['pump_swap_pool'],'born':b,'ath':x['ath_market_cap'],'got':time.time(),'parts':k,'c':sorted(c)},open(f,'w'));st['ok']+=1;st['none']+=not c
    if n%20==0: print(round((time.time()-t0)/60,1),'min',n,'/',len(V),st,flush=True)
print('DONE',st,flush=True)
