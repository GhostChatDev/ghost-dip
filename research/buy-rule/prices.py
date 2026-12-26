#!/usr/bin/env python3
"""1-minute prices from birth until now of the coins that floor-test/record.py wrote down. Use: python3 prices.py DIR"""
import json,os,sys,time,uuid,urllib.request,urllib.parse,urllib.error
D=sys.argv[1];os.makedirs(D+'/p',exist_ok=True);KEY=os.environ.get('GMGN_API_KEY','gmgn_solbscbaseethmonadtron');C=json.load(open(D+'/coins.json'))
def ask(m,lo,to):
    for k in range(8):
        q=urllib.parse.urlencode({'chain':'sol','address':m,'resolution':'1m','from':lo,'to':to,'timestamp':int(time.time()),'client_id':uuid.uuid4()})
        try:
            with urllib.request.urlopen(urllib.request.Request('https://openapi.gmgn.ai/v1/market/token_kline?'+q,headers={'X-APIKEY':KEY,'User-Agent':'research-client'}),timeout=30) as r:return (json.load(r).get('data') or {}).get('list') or []
        except urllib.error.HTTPError as e:time.sleep(15 if e.code==429 else 4)
        except Exception:time.sleep(4)
    sys.exit('no answer for '+m)
for i,(m,c) in enumerate(C.items()):
    f=f'{D}/p/{m}.json'
    if os.path.exists(f) or time.time()-c['born']<3600:continue
    lo=(c['born']-60)*1000;to=int(time.time())*1000;b={}
    while to>lo:
        l=ask(m,lo,to);n=len(b)
        for x in l:b[x['time']//1000]=[x['time']//1000]+[float(x[k]) for k in ('open','high','low','close','volume')]
        time.sleep(1)
        if len(l)<100 or len(b)==n:break
        to=l[0]['time']-1
    json.dump([b[t] for t in sorted(b)],open(f,'w'))
print('done',len(os.listdir(D+'/p')),flush=True)
