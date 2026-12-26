# When was each coin first listed on Hyperliquid (the place the practice reads its prices from), and what did the new-coin bet make there? 4-hour candles.
import json,time,urllib.request,os
U='https://api.hyperliquid.xyz/info'
def ask(b):
    for k in range(8):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(U,json.dumps(b).encode(),{'content-type':'application/json'}),timeout=30))
        except Exception as e: time.sleep(12 if getattr(e,'code',0)==429 else 3)
m,c=ask({'type':'metaAndAssetCtxs'});now=int(time.time()*1000);L=[(u['name'],bool(u.get('isDelisted'))) for u in m['universe']];print('coins',len(L),'taken off',sum(d for _,d in L),flush=True)
F={}
if os.path.exists('hl/first.json'): F=json.load(open('hl/first.json'))
for n,(s,d) in enumerate(L): # weekly candles: the first one tells when it was listed
    if s in F: continue
    r=ask({'type':'candleSnapshot','req':{'coin':s,'interval':'1d','startTime':now-1500*86400000,'endTime':now}});F[s]=[r[0]['t']//1000 if r else None,d,len(r or [])];time.sleep(1.6)
    if n%40==0: print(n,flush=True);json.dump(F,open('hl/first.json','w'))
json.dump(F,open('hl/first.json','w'))
new=[s for s,(t,d,k) in F.items() if t and t>time.time()-830*86400];print('listed in the last 830 days',len(new),flush=True)
for s in new: # the first 36 days in 4-hour candles
    f='hl/'+s.replace('/','_').replace(':','_')+'.json'
    if os.path.exists(f): continue
    a=F[s][0]*1000;r=ask({'type':'candleSnapshot','req':{'coin':s,'interval':'4h','startTime':a-86400000,'endTime':a+37*86400000}});json.dump([[x['t']//1000,float(x['o']),float(x['h']),float(x['l']),float(x['c']),float(x['v'])*float(x['c'])] for x in r or []],open(f,'w'));time.sleep(1.6)
print('DONE',flush=True)
