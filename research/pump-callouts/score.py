# Test 66: what following pump.fun callouts made, from the public Karma dataset (github.com/Kombucho/karma, data CC BY 4.0). Use: python3 score.py KARMADIR
# path_1m = the price at the end of each minute from 10 minutes before the callout to 60 after, as a share of the price at the callout.
import json, glob, sys, collections, math
import numpy as np
AT = 10                                                # the place of the callout's own minute in path_1m
def load(d):
    out = []; seen = set()
    for f in glob.glob(d + '/validation/*.json'):
        x = json.load(open(f))
        for t in x.get('tokens') or []:
            p = t.get('path_1m'); k = (x['wallet'], t['mint'], t['entry_time'])
            if not p or k in seen: continue
            seen.add(k); v = np.array([np.nan if a is None else a for a in p], float)
            for i in range(1, len(v)):                 # a minute without a trade keeps the last price
                if not v[i] > 0: v[i] = v[i - 1]
            out.append(dict(who=x['wallet'], mint=t['mint'], at=t['entry_time'], p=v, usd=(t.get('market_price_at_entry') or t.get('entry_price') or 0) * 1e9, before=(t.get('caller_exit') or {}).get('first_buy_s'), dumped=t.get('dumped'), day=t.get('price_24h')))
    return sorted(out, key=lambda a: a['at'])
def cost(c): return .053 if c['usd'] <= 6e4 else .03   # 5.3% there and back as in test 50, 3% for the largest; prices here are mostly in SOL, so nearly all count as small
def trade(c, late, how):                               # bought at the end of the minute `late` minutes after the callout's own
    p = c['p']; i = AT + late; e = p[i]
    if not e > 0: return np.nan
    if how[0] == 'hold': return p[min(i + how[1], len(p) - 1)] / e - 1 - cost(c)
    take, stop, mins = how[1:]
    for k in range(i + 1, min(i + mins, len(p) - 1) + 1):
        r = p[k] / e - 1
        if r >= take: return take - cost(c)            # minute closes: a touch in between is not seen
        if r <= -stop: return r - cost(c)
    return p[min(i + mins, len(p) - 1)] / e - 1 - cost(c)
SALES = {'5 minutes': ('hold', 5), '15 minutes': ('hold', 15), '49 minutes': ('hold', 49), '+8/-8%, 5 min': ('tp', .08, .08, 5), '+30/-15%, 30 min': ('tp', .3, .15, 30), '+100/-30%, 49 min': ('tp', 1., .3, 49)}
def line(name, r, coin):
    r = np.array(r); k = np.isfinite(r); r = r[k]; coin = np.array(coin)[k]
    if len(r) < 20: return print(f'{name:46} {len(r)} trades: too few')
    g = collections.defaultdict(float)
    for a, b in zip(r - r.mean(), coin): g[b] += a
    se = math.sqrt(sum(a * a for a in g.values())) / len(r); cut = np.sort(r)[:-max(1, math.ceil(len(r) * .01))]
    print(f'{name:46} {len(r):6} trades {r.mean():+7.1%} (+-{1.96 * se:.1%})  middle {np.median(r):+7.1%}  won {np.mean(r > 0):4.0%}  without the best 1% {cut.mean():+7.1%}')
if __name__ == '__main__':
    C = load(sys.argv[1]); print(len(C), 'callouts of', len({c['who'] for c in C}), 'callers,', len({c['mint'] for c in C}), 'coins')
    first = {}
    for c in C: first.setdefault(c['mint'], c)
    F = list(first.values())
    for late in (0, 1, 3):
        print(f'-- the first callout of each coin, bought at the end of minute {late}')
        for s, how in SALES.items(): line(s, [trade(c, late, how) for c in F], [c['mint'] for c in F])
    print('-- by size in SOL (price x 1 billion coins; prices in this dataset are mostly in SOL), sold after 5 minutes; 2.5% cost from 1,000 SOL on')
    for a, b in ((0, 100), (100, 400), (400, 1000), (1000, 4000), (4000, 16000), (16000, 1e12)):
        for late in (0, 1):
            G = [c for c in F if a <= c['usd'] * c['p'][AT] < b]; line(f'{a} to {b:g} SOL, minute {late}', [trade(c, late, SALES['5 minutes']) + cost(c) - (.053 if a < 1000 else .025) for c in G], [c['mint'] for c in G])
