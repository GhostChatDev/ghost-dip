#!/usr/bin/env python3
"""Get 1-minute prices for the saved pools from GeckoTerminal (public, no key). Slow on purpose.
Use: python3 fetch.py OUTDIR      Stopping it is fine: run it again and it goes on where it was."""
import json,os,sys,time,urllib.request,urllib.error
HERE=os.path.dirname(os.path.abspath(__file__));API='https://api.geckoterminal.com/api/v2/networks/solana'
W=json.load(open(HERE+'/pools.json'));OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
FROM=W['t0']-129600          # 36 hours before the window: the rules look back up to 24 hours
gap=6.0;last=0.0
def get(path):
    global gap,last
    for n in range(8):
        time.sleep(max(0,last+gap-time.time()));last=time.time()
        try:
            req=urllib.request.Request(API+path,headers={'Accept':'application/json','User-Agent':'research-client'})
            with urllib.request.urlopen(req,timeout=25) as r:
                gap=max(5.0,gap*0.98);return json.load(r)['data']['attributes']['ohlcv_list']
        except urllib.error.HTTPError as e:
            if e.code==404:return []
            if e.code!=429:time.sleep(10);continue
            gap=min(20.0,gap*1.3);time.sleep(30)
        except Exception:time.sleep(10)
    return None
if time.time()<W['t1']:sys.exit('The window is not over yet (ends '+time.strftime('%F %T',time.gmtime(W['t1']))+' UTC).')
for i,p in enumerate(W['pools']):
    f=f"{OUT}/{p['pool']}.json"
    if os.path.exists(f):continue
    bars={};before=W['t1'];ok=True
    for page in range(12):
        l=get(f"/pools/{p['pool']}/ohlcv/minute?aggregate=1&limit=1000&currency=usd&token=base&before_timestamp={before}")
        if l is None:ok=False;break
        for x in l:bars[x[0]]=x
        if len(l)<1000 or min(x[0] for x in l)<=FROM:break
        before=min(x[0] for x in l)
    if ok:
        json.dump([bars[t] for t in sorted(bars) if t>=FROM-86400],open(f+'.part','w'));os.replace(f+'.part',f)
    if i%20==0:print(i,'of',len(W['pools']),flush=True)
print('done:',sum(os.path.exists(f"{OUT}/{p['pool']}.json") for p in W['pools']),'of',len(W['pools']),'pools have a file')
