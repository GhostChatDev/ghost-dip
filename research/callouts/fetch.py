#!/usr/bin/env python3
"""Callouts of about the last day (GMGN) and the 1-minute prices of those coins (GMGN too). Use: python3 fetch.py OUTDIR
GMGN_API_KEY = your key; without it the public key GMGN gives for testing. Stopping is fine: run it again and it goes on."""
import json,os,sys,time,uuid,random,urllib.request,urllib.error,urllib.parse
OUT=sys.argv[1];os.makedirs(OUT+'/p',exist_ok=True);KEY=os.environ.get('GMGN_API_KEY','gmgn_solbscbaseethmonadtron');PAGES=90
ok=lambda a:isinstance(a,str) and 32<=len(a)<=44 and a.isalnum()
def ask(req):
    for n in range(6):
        try:
            with urllib.request.urlopen(req() ,timeout=30) as r:return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code==404:return None
            time.sleep(30 if e.code==429 else 8)
        except Exception:time.sleep(8)
    return None
f=OUT+'/calls.json'
if not os.path.exists(f):
    rows=[];tok=None
    for p in range(PAGES):
        body=json.dumps({'chains':['sol'],'limit':50,**({'page_token':tok} if tok else {})}).encode()
        d=ask(lambda:urllib.request.Request(f'https://openapi.gmgn.ai/v1/callout/global?timestamp={int(time.time())}&client_id={uuid.uuid4()}',data=body,headers={'X-APIKEY':KEY,'Content-Type':'application/json','User-Agent':'research-client'}))
        if not d:break
        d=d['data'];rows+=[{'u':r['ulid'],'t':int(r['create_time']),'m':r['call_token'],'w':r['call_wallet'],'cap':float(r.get('call_mc') or 0),'price':float(r.get('call_price') or 0)} for r in d.get('list') or [] if ok(r.get('call_token')) and ok(r.get('call_wallet'))]
        tok=d.get('next_page_token')
        if not tok:break
        time.sleep(4)
    json.dump(rows,open(f,'w'));print('callouts',len(rows),'hours',round((max(r['t'] for r in rows)-min(r['t'] for r in rows))/36e5,1),flush=True)
rows=json.load(open(f));coins=sorted({r['m'] for r in rows if 8e3<=r['cap']<=1e6 and not r['m'].startswith('9Dmmq')});random.Random(7).shuffle(coins);coins=coins[:300];json.dump(coins,open(OUT+'/coins.json','w'))
small=sorted({r['m'] for r in rows if 5e3<=r['cap']<8e3 and not r['m'].startswith('9Dmmq')}-set(coins));random.Random(8).shuffle(small);coins+=small[:150]
PACE=float(os.environ.get('PACE','.6'));asked=0
lo,hi=min(r['t'] for r in rows),max(r['t'] for r in rows)+900000
for i,m in enumerate(coins):
    g=f'{OUT}/p/{m}.json'
    if os.path.exists(g):continue
    bars={}
    to=hi # an answer holds at most the last 100 minutes that had a trade: go back page by page
    while to>lo:
        q=urllib.parse.urlencode({'chain':'sol','address':m,'resolution':'1m','from':lo,'to':to})
        d=ask(lambda:urllib.request.Request(f'https://openapi.gmgn.ai/v1/market/token_kline?{q}&timestamp={int(time.time())}&client_id={uuid.uuid4()}',headers={'X-APIKEY':KEY,'User-Agent':'research-client'}))
        if d is None:sys.exit('no answer for '+m+': run it again') # never save half a coin
        l=(d.get('data') or {}).get('list') or [];n=len(bars)
        for x in l:bars[x['time']//1000]=[x['time']//1000]+[float(x[k]) for k in ('open','high','low','close','volume')]
        asked+=1;time.sleep(PACE)
        if len(l)<100 or len(bars)==n:break
        to=l[0]['time']-1
    json.dump([bars[t] for t in sorted(bars)],open(g,'w'))
    if i%25==0:print(i,'of',len(coins),'rows',len(bars),'asked',asked,flush=True)
print('done',flush=True)
