# Coins of the last 45 days by name search, sorted by birth only (so dead coins are in it), with their highest value.
import json,time,urllib.request,urllib.parse,urllib.error,concurrent.futures as cf,threading,sys
B='https://frontend-api-v3.pump.fun/coins/search-v2?'
T='''dog cat the ai pepe trump elon sol coin inu moon baby meme king god man money world official first white black gold red blue green fish bear bull frog bird monkey ape rat duck cow pig lion tiger wolf fox shark whale dragon ghost devil angel jesus christmas santa pump rug bonk doge shib grok gpt claude agent bot robot computer internet game play love hate happy sad crazy mad stupid retard dumb smart rich poor cash bank usd bitcoin eth nft punk girl boy mom dad wife bro guy little big fat tiny long short old new last next one two million billion year day night sun star space mars rocket car house food pizza burger coffee beer milk egg cheese water fire ice snow winter summer home war army gun police president america china japan russia india mexico brazil africa israel iran korea chinese french german street wall market trade trader whale chart green candle tiktok twitter youtube streamer live stream news viral justice save free charity hope real fake secret magic power super hyper ultra mega mini micro hub labs protocol network chain token swap pay card club gang boss lord queen prince wizard ninja samurai pirate zombie skull bone hand eye face head ass poop fart dick sex kiss smile laugh cry sleep dream'''.split()
T=list(dict.fromkeys(T));since=(time.time()-45*86400)*1000
C={};lock=threading.Lock();st={'calls':0,'err':0}
def q(term,off):
    u=B+urllib.parse.urlencode({'searchTerm':term,'offset':off,'limit':50,'sort':'created_timestamp','order':'DESC','complete':'true'})
    for k in range(5):
        try:
            st['calls']+=1;return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'user-agent':'Mozilla/5.0','accept':'application/json'}),timeout=20))
        except Exception: st['err']+=1;time.sleep(2+2*k)
    return []
def term(w):
    n=0
    for off in range(0,1000,50):
        d=q(w,off)
        if not d: break
        with lock:
            for x in d:
                if str(x.get('chain_id','')).startswith('solana') and x.get('protocol')=='pump' and x['mint'] not in C and (x.get('created_timestamp') or 0)>=since: C[x['mint']]={k:x.get(k) for k in('mint','symbol','name','created_timestamp','ath_market_cap','ath_market_cap_timestamp','market_cap_usd','pump_swap_pool','volume_24h_usd','creator','last_trade_timestamp','twitter','quote_mint','is_cashback_enabled')};n+=1
        if min((x.get('created_timestamp') or 0) for x in d)<since: break
        time.sleep(.15)
    return w,n
t0=time.time()
with cf.ThreadPoolExecutor(4) as ex:
    for w,n in ex.map(term,T[int(sys.argv[1]):int(sys.argv[2])]): pass
json.dump(list(C.values()),open(f'data/enum_{sys.argv[1]}.json','w'))
v=list(C.values());print(st,'coins',len(v),'ath>40k',sum((x['ath_market_cap'] or 0)>4e4 for x in v),'>77k',sum((x['ath_market_cap'] or 0)>77e3 for x in v),round(time.time()-t0),'s')
