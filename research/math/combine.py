# Test 64: buy a jump only when the formula of test 63 (jumps.py) and the AI Trader both say BUY. Pass mark: JOURNAL.md, written before any answer.
# Use: python3 combine.py RECDIR jumps JUMPS.json                then ask the AI:  node ../model-test/ask.mjs JUMPS.json ANSWERS.json
#      python3 combine.py RECDIR score JUMPS.json ANSWERS.json                      moonshotai/kimi-k3.2-flash@low,google/gemini-decision-2@decide
import json, sys, math, bisect
import numpy as np
RECDIR, what, JF = sys.argv[1], sys.argv[2], sys.argv[3]
AF = sys.argv[4] if len(sys.argv) > 4 else None             # read before jumps.py is given its own arguments
sys.argv = ['jumps', RECDIR]
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import jumps as J

def asked(s, i):                                       # what the AI sees: the numbers of test 51, without the callout counts
    x = s[i]; now = x['t']; t = [y['t'] for y in s[:i + 1]]; p = x['p']
    def at(sec): return s[max(bisect.bisect_right(t, now - sec * 1000) - 1, 0)]['p']
    lo = bisect.bisect_left(t, now - 120000)
    return {'capUsd': round(x['c']), 'upPctLast2Minutes': round(100 * (p / min(y['p'] for y in s[lo:i]) - 1)), 'changePct5min': round(100 * (p / at(300) - 1)),
            'volumeUsd5min': round((x.get('bv') or 0) + (x.get('sv') or 0)), 'ageMinutes': round((now - (x.get('born') or now)) / 60000),
            'belowHighestPct': round(100 * (1 - p / max(y['p'] for y in s[:i + 1]))), 'closesLast10MinutesPctOfNow': [round(100 * at(60 * k) / p) for k in range(9, -1, -1)]}

def noise(pct, coin, mask):                            # the standard error of the mean of the chosen jumps, counting all jumps of one coin as one
    v = pct[mask]; m = v.mean(); groups = {}
    for x, c in zip(v - m, coin[mask]): groups[c] = groups.get(c, 0) + x
    g = len(groups)
    return math.sqrt(sum(a * a for a in groups.values()) * g / max(g - 1, 1)) / len(v)

if what == 'jumps':
    w, base, out, _ = J.learn(); line = np.quantile(out, 1 - J.SHARE); todo = []
    for name in ('r2', 'r3'):
        for m, s in J.load(name).items():
            seen = -1e18
            for i in J.jumps(s):
                if s[i]['t'] - seen < 60000: continue
                seen = s[i]['t']
                todo.append({'coin': m, 'q': asked(s, i), 'pct': J.end(s, i), 'math': bool(J.design([J.feats(s, i)], base)[0] @ w > line)})
    json.dump(todo, open(JF, 'w'))
    print(len(todo), 'jumps of', len({j['coin'] for j in todo}), 'coins; the formula says BUY on', sum(j['math'] for j in todo))
else:
    todo = json.load(open(JF)); A = json.load(open(AF)); pct = np.array([j['pct'] for j in todo]); coin = np.array([j['coin'] for j in todo])
    says = {m.split('/')[1].split('-')[0]: np.array([a['a'] == 'BUY' for a in l]) for m, l in A.items()}
    trader = says['kimi']; advisor = says.get('gemini'); math_ = np.array([j['math'] for j in todo])
    print(f'every jump: {len(pct)}, average {pct.mean():+.2f}%')
    def line(name, m):
        if m.sum() < 2: return print(f'{name:34} buys {m.sum()}: too few')
        v = pct[m]; wo = np.sort(v)[:-3].mean() if len(v) > 3 else float('nan')
        print(f'{name:34} buys {m.sum():3} of {len(set(coin[m]))} coins  average {v.mean():+.2f}% (noise {noise(pct, coin, m):.2f})  up {100 * np.mean(v > 0):.0f}%  without best 3 {wo:+.2f}%')
    both = math_ & trader
    line('formula and Trader (the rule)', both); line('formula alone', math_); line('Trader alone', trader); line('either of them', math_ | trader)
    if advisor is not None: line('Advisor alone', advisor); line('formula and Advisor', math_ & advisor)
    ok = both.sum() >= 20 and len(set(coin[both])) >= 10
    print('NOT JUDGED (too few buys)' if not ok else 'PASS' if pct[both].mean() > 0 and np.sort(pct[both])[:-3].mean() > 0 else 'FAIL')
