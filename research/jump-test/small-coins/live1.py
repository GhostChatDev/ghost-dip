# Coins recorded on 25 Dec with live counts of buyers and holders: where are they now, and which count told it beforehand?
import json,time,urllib.request,collections,numpy as np,os
rows=collections.defaultdict(list)
for f in('r1','r2'):
    for l in open(f'../band/{f}.jsonl'):
        x=json.loads(l)
        if x['k']=='c' and x.get('c') and x.get('p'): rows[x['m']].append(x)
fn='data/now.json'
if not os.path.exists(fn):
    N={};M=list(rows)
    for i in range(0,len(M),100):
        for k in range(5):
            try:
                for y in json.load(urllib.request.urlopen(urllib.request.Request('https://api.jup.ag/tokens/v2/search?query='+','.join(M[i:i+100]),headers={'user-agent':'research'}),timeout=30)): N[y['id']]={'p':y.get('usdPrice'),'mc':y.get('mcap'),'v':((y.get('stats24h') or {}).get('buyVolume') or 0),'l':y.get('liquidity')}
                break
            except Exception as e: time.sleep(4)
        time.sleep(2)
    json.dump({'t':time.time(),'n':N},open(fn,'w'))
d=json.load(open(fn));N=d['n'];print('coins recorded',len(rows),'answers now',len(N))
S=[]
for m,l in rows.items():
    l.sort(key=lambda x:x['t']);last=-1e18
    for x in l:
        if x['t']-last<3600e3 or not 6e4<=x['c']<=6e5: continue
        last=x['t'];n=N.get(m) or {};r=(n.get('p') or 0)/x['p'];S.append((x,min(r,20)))
print('moments ($60k-600k, one an hour)',len(S),'coins',len({x['m'] for x,_ in S}))
r=np.array([b for _,b in S]);print('about',round((d['t']-np.median([x['t'] for x,_ in S])/1000)/3600,1),'h later: middle',f'{np.median(r)-1:+.0%}','average',f'{r.mean()-1:+.0%}','up',f'{(r>1).mean():.0%}','up 50%+',f'{(r>1.5).mean():.0%}','down 50%+',f'{(r<.5).mean():.0%}','down 90%+',f'{(r<.1).mean():.0%}')
def rank(a): return np.argsort(np.argsort(a))/len(a)
Fs={'traders 5m':'tr','net buyers 5m':'nb','holders':'h','top holders %':'top','money in pool':'l','5m change':'pc','1h change':'pc1','market cap':'c','1h traders':'tr1','organic buyers':'ob','volume change':'vc'}
for n,k in Fs.items():
    a=np.array([(x.get(k) if x.get(k) is not None else np.nan) for x,_ in S],float);ok=~np.isnan(a)
    if ok.sum()<40: continue
    o=np.argsort(a[ok]);q=np.array_split(r[ok][o],3);print(f'{n:16s} n {ok.sum():3d} link {np.corrcoef(rank(a[ok]),rank(r[ok]))[0,1]:+.2f}  low/mid/high third: middle',' '.join(f'{np.median(z)-1:+.0%}' for z in q),' average',' '.join(f'{z.mean()-1:+.0%}' for z in q))
age=np.array([(x['t']-x['born'])/36e5 if x.get('born') else np.nan for x,_ in S]);
for lo,hi in((0,1),(1,6),(6,24),(24,168),(168,1e9)):
    k=(age>=lo)&(age<hi)
    if k.sum()>=5: print(f'age {lo}-{hi} h: n {k.sum()} middle {np.median(r[k])-1:+.0%} average {r[k].mean()-1:+.0%} up {np.mean(r[k]>1):.0%}')
