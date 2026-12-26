#!/usr/bin/env python3
"""Lists new pump.fun coins while they are young. Use: python3 record.py OUTDIR MINUTES. GMGN_API_KEY = your key; without it GMGN's public test key."""
import json,os,sys,time,uuid,urllib.request
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True);END=time.time()+60*float(sys.argv[2]);KEY=os.environ.get('GMGN_API_KEY','gmgn_solbscbaseethmonadtron')
F=OUT+'/coins.json';C=json.load(open(F)) if os.path.exists(F) else {};asks=full=bad=0
def ask(lo,hi):
    sec={'filters':['offchain','onchain'],'launchpad_platform':['Pump.fun'],'quote_address_type':[4,5,3,1,13,0],'launchpad_platform_v2':True,'limit':80,'min_created':lo,'max_created':hi,'min_swaps_24h':60}
    r=urllib.request.Request(f'https://openapi.gmgn.ai/v1/trenches?chain=sol&timestamp={int(time.time())}&client_id={uuid.uuid4()}',data=json.dumps({'version':'v2','new_creation':sec,'near_completion':sec,'completed':sec}).encode(),headers={'X-APIKEY':KEY,'Content-Type':'application/json','User-Agent':'research-client'})
    with urllib.request.urlopen(r,timeout=30) as x:return json.load(x)['data']
while time.time()<END:
    t=time.time()
    for lo,hi in (('1m','6m'),('6m','20m')):
        try:
            d=ask(lo,hi);asks+=1
            for k,l in d.items():
                if not isinstance(l,list):continue
                full+=len(l)>=60
                for x in l:
                    m,b=x.get('address'),x.get('created_timestamp') or 0
                    if isinstance(m,str) and m.isalnum() and 32<=len(m)<=44 and m not in C and 0<time.time()-b<1500:C[m]={'born':b,'seen':int(time.time()),'supply':float(x.get('total_supply') or 1e9)}
        except Exception as e:bad+=1;print('no answer',getattr(e,'code',type(e).__name__),flush=True);time.sleep(20)
        time.sleep(3)
    json.dump(C,open(F+'.new','w'));os.replace(F+'.new',F)
    if asks%20<2:print(time.strftime('%H:%M',time.gmtime()),'coins',len(C),'asks',asks,'full pages',full,'no answer',bad,flush=True)
    time.sleep(max(0,60-(time.time()-t)))
print('done',len(C),flush=True)
