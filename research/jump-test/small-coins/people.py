# What did each person make on small coins in 14 days? Every trade read from the chain. Coins still held are counted at today's price.
import json,glob,collections,time,urllib.request,os,sys,numpy as np
SOLP=61.0;USD={'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'}
# not "small coins": SOL in a staked form and dollar coins
SKIP={'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So','J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn','jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v','bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1'}
W=[json.load(open(f)) for f in glob.glob('data/w/*.json') if os.path.basename(f) not in('seen.json','busy.json','J.json','J2.json')]
E=[] # one row per wallet and coin
for w in W:
    pos=collections.defaultdict(lambda:dict(inn=0.,out=0.,qi=0.,qo=0.,t0=None,t1=None,nb=0,ns=0))
    for t,sol,usd,tok,fee in w['tx']:
        tok={k:v for k,v in tok.items() if k not in SKIP and k not in USD};val=sol*SOLP+usd
        if len(tok)!=1: # more than one coin in one go (coin to coin): split evenly by nothing known -> each side at the money that moved
            continue
        m,q=next(iter(tok.items()));p=pos[m]
        if q>0 and val<-.3: p['inn']+=-val;p['qi']+=q;p['nb']+=1;p['t0']=p['t0'] or t
        elif q<0 and val>0: p['out']+=val;p['qo']+=-q;p['ns']+=1;p['t1']=t
        elif q>0: p['gift']=p.get('gift',0)+q
        elif q<0: p['sent']=p.get('sent',0)-q
    for m,p in pos.items(): E.append(dict(w=w['w'],m=m,**p))
B=[e for e in E if e['inn']>=1 and not e.get('gift')];ms=sorted({e['m'] for e in B if e['qi']-e['qo']>e['qi']*.02});fn='data/w_now.json';N=json.load(open(fn)) if os.path.exists(fn) else {}
need=[m for m in ms if m not in N]
for i in range(0,len(need),100):
    for k in range(5):
        try:
            for m in need[i:i+100]: N.setdefault(m,0)
            for y in json.load(urllib.request.urlopen(urllib.request.Request('https://api.jup.ag/tokens/v2/search?query='+','.join(need[i:i+100]),headers={'user-agent':'research'}),timeout=25)): N[y['id']]=(y.get('usdPrice') or 0) if (y.get('liquidity') or 0)>500 else 0
            break
        except Exception as e: time.sleep(3)
    time.sleep(1.2)
json.dump(N,open(fn,'w'))
for e in B:
    left=max(e['qi']-e['qo'],0);e['left']=left*N.get(e['m'],0)*.97;e['sold']=e['qo']/e['qi'] if e['qi'] else 0;e['pl']=e['out']+e['left']-e['inn'];e['hold']=((e['t1'] or time.time())-e['t0'])/60
    e['over']=e['qo']>e['qi']*1.05 # sold more than bought in these 14 days: bought before the window, cannot be judged
B=[e for e in B if not e['over']]
by=collections.defaultdict(list)
for e in B: by[e['w']].append(e)
R=[dict(w=w,n=len(l),inn=sum(e['inn'] for e in l),pl=sum(e['pl'] for e in l),win=np.mean([e['pl']>0 for e in l]),hold=np.median([e['hold'] for e in l]),size=np.median([e['inn'] for e in l]),best=max(e['pl'] for e in l)) for w,l in by.items() if len(l)>=3]
R.sort(key=lambda r:-r['pl']);pl=np.array([r['pl'] for r in R]);print('wallets read',len(W),'that bought 3 or more small coins',len(R),'coins bought',len(B))
print(f"ended ahead {np.mean(pl>0):.0%}, middle ${np.median(pl):+.0f}, average ${pl.mean():+.0f}, all together ${pl.sum():+.0f} on ${sum(r['inn'] for r in R):.0f} put in; back per $1: {1+pl.sum()/sum(r['inn'] for r in R):.3f}; top 1 of 10 took {np.sort(pl)[::-1][:max(1,len(pl)//10)].sum():.0f}")
x=np.array([e['pl'] for e in B]);y=np.array([e['pl']/e['inn'] for e in B]);print(f"single coins: won {np.mean(x>0):.0%}, middle {np.median(y):+.0%}, average {y.mean():+.1%}")
print('\nthe best and the worst: $ made, coins, won, middle hold (min), middle size $, best coin $')
for r in R[:10]+R[-5:]: print(f"{r['w'][:4]} {r['pl']:+8.0f} {r['n']:4d} {r['win']:.0%} {r['hold']:7.0f} {r['size']:6.0f} {r['best']:+8.0f}")
h=np.array([r['hold'] for r in R]);wi=np.array([r['win'] for r in R]);n=np.array([r['n'] for r in R])
for nm,a in(('hold',h),('win share',wi),('number of coins',n),('size',np.array([r['size'] for r in R]))):
    if len(R)>=9:
        q=np.array_split(np.argsort(a),3);print(f'{nm}: low/mid/high third made (middle) '+' / '.join(f'${np.median(pl[k]):+.0f}' for k in q),'(cuts',round(a[q[0]].max(),1),round(a[q[1]].max(),1),')')
hh=np.array([e['hold'] for e in B])
for a,b in((0,2),(2,10),(10,60),(60,360),(360,1440),(1440,1e9)):
    k=(hh>=a)&(hh<b)
    if k.sum()>=5: print(f'held {a}-{b} min: {k.sum()} coins, won {np.mean(x[k]>0):.0%}, middle {np.median(y[k]):+.0%}, average {y[k].mean():+.0%}, $ {x[k].sum():+.0f}')
# did winning last? first half of their coins against the second half
a=[];c=[]
for w,l in by.items():
    if len(l)>=8:
        l=sorted(l,key=lambda e:e['t0']);k=len(l)//2;f=lambda q:sum(e['pl'] for e in q)/sum(e['inn'] for e in q);a.append(f(l[:k]));c.append(f(l[k:]))
if len(a)>=6:
    a,c=np.array(a),np.array(c);print(f'{len(a)} people with 8+ coins: those ahead in their first half ({(a>0).sum()}): second half {np.median(c[a>0]) if (a>0).any() else float("nan"):+.0%} (middle), ahead again {np.mean(c[a>0]>0) if (a>0).any() else float("nan"):.0%}; those behind: {np.median(c[a<=0]):+.0%}, ahead {np.mean(c[a<=0]>0):.0%}')
