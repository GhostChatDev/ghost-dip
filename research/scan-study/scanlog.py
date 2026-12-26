#!/usr/bin/env python3
"""Saves GMGN's numbers of young pump.fun coins once a minute, one JSON line a coin. Use: python3 scanlog.py OUTDIR MINUTES. GMGN_API_KEY = your key, else GMGN's public test key."""
import json,os,sys,time,uuid,urllib.request
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True);END=time.time()+60*float(sys.argv[2]);KEY=os.environ.get('GMGN_API_KEY','gmgn_solbscbaseethmonadtron');n=bad=0;seen=set()
KEEP='usd_market_cap market_cap price liquidity holder_count buys_24h sells_24h swaps_24h volume_24h net_buy_24h top_10_holder_rate bundler_trader_amount_rate rat_trader_amount_rate suspected_insider_hold_rate top70_sniper_hold_rate fresh_wallet_rate bot_degen_rate smart_degen_count renowned_count callout_count creator_balance_rate creator_created_count creator_token_status rug_ratio visiting_count progress created_timestamp launchpad_status dev_team_hold_rate private_vault_hold_rate entrapment_ratio'.split()
def ask(lo,hi):
    sec={'filters':['offchain','onchain'],'launchpad_platform':['Pump.fun'],'quote_address_type':[4,5,3,1,13,0],'launchpad_platform_v2':True,'limit':80,'min_created':lo,'max_created':hi,'min_swaps_24h':60,'min_marketcap':4000}
    r=urllib.request.Request(f'https://openapi.gmgn.ai/v1/trenches?chain=sol&timestamp={int(time.time())}&client_id={uuid.uuid4()}',data=json.dumps({'version':'v2','new_creation':sec,'near_completion':sec,'completed':sec}).encode(),headers={'X-APIKEY':KEY,'Content-Type':'application/json','User-Agent':'research-client'})
    with urllib.request.urlopen(r,timeout=30) as x:return json.load(x)['data']
with open(OUT+'/scan.jsonl','a') as f:
    while time.time()<END:
        t=time.time()
        for lo,hi in (('1m','30m'),('30m','180m')):
            try:
                once=set()
                for l in ask(lo,hi).values():
                    for x in l if isinstance(l,list) else []:
                        m=x.get('address')
                        if isinstance(m,str) and m.isalnum() and 32<=len(m)<=44 and m not in once:once.add(m);seen.add(m);n+=1;f.write(json.dumps({'t':round(time.time(),1),'m':m,**{k:x.get(k) for k in KEEP}})+'\n')
                f.flush()
            except Exception as e:bad+=1;print('no answer',getattr(e,'code',type(e).__name__),flush=True);time.sleep(15)
            time.sleep(3)
        if int(t/60)%10==0:print(time.strftime('%H:%M',time.gmtime()),'coins',len(seen),'lines',n,'no answer',bad,flush=True)
        time.sleep(max(0,60-(time.time()-t)))
print('done',len(seen),n,flush=True)
