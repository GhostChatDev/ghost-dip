# Test 65, the simulator: what a bet on pump.fun's launch curve would have made, trade by trade. See CURVE-PASS-MARKS.md
import json, math, sys
import numpy as np
from numba import njit
K = 30 * 1.073e9                                       # SOL x tokens in the curve stays this (virtual reserves at launch)
FEE = .0125; SEND = .002; FULL = 115.; ROBOT = 'BwWK17cbHxwWBKZkUYvzxLcNQ1YVyaFezduWbtm2de6s'                  # fee each way; SOL for sending both orders; SOL in the curve when the coin leaves

class Coin: __slots__ = ('mint', 't', 'v', 'buy', 'sol', 'who', 'maker', 'born', 'end')
def order(l):                                          # trades of one second can arrive in the wrong order: each must start where the one before ended
    l = list(l); out = []; s = 30.; now = 0; loose = 0
    while l:
        for q, x in enumerate(l[:40]):
            if abs(x[6] - (x[4] if x[3] else -x[4]) - s) < 2e-6: break
        else: q = 0; loose += 1                        # one was missed
        x = l.pop(q); now = max(now, x[1]); x = x[:]; x[1] = now; out.append(x); s = x[6]
    return out, loose
def load(path):                                        # only coins whose launch was seen: the first trade starts from an untouched curve
    # Mayhem Mode: in two of three new coins pump.fun's own robot trades a free extra billion of them without fees, and shifts the curve. Marked at launch: left out.
    robot = set(); raw = {}; made = {}; last = 0; gaps = []; other = 0
    for l in open(path):
        try: x = json.loads(l)
        except ValueError: continue
        last = x[1]
        if x[0] == 't':
            if x[7] == ROBOT: robot.add(x[2])
            b = x[6] - (x[4] if x[3] else -x[4]); fit = x[5] > 0 and b > 0 and abs(x[4] / x[5] * K / (x[6] * b) - 1) < .003
            if fit: raw.setdefault(x[2], []).append(x)     # the classic SOL curve: price paid = SOL before x SOL after / K
            else: other += 1
        elif x[0] == 'n': made[x[2]] = x[3]
        else: gaps.append((x[1] - x[2] * 1000, x[1]))
    out = []; odd = 0; missed = 0; total = 0
    for m, l in raw.items():
        if m in robot: continue
        l, loose = order(l); first = l[0]; before = first[6] - first[4] if first[3] else first[6] + first[4]
        if abs(before - 30) > .05: odd += 1; continue
        c = Coin(); c.mint = m; c.t = np.array([x[1] for x in l], np.int64); c.v = np.array([x[6] for x in l]); c.buy = np.array([x[3] == 1 for x in l]); c.sol = np.array([x[4] for x in l])
        ids = {}; c.who = np.array([ids.setdefault(x[7], len(ids)) for x in l], np.int64); c.maker = ids.get(made.get(m, l[0][7]), 0); c.born = int(c.t[0]); c.end = last
        out.append(c); missed += loose; total += len(l)
    return out, dict(robot_coins=len(robot), other_curves=other, trades=total, missed=missed, coins=len(raw), launch_seen=len(out), not_from_start=odd, minutes=(last - min(x[0][1] for x in raw.values())) / 6e4, gaps=len(gaps), gap_seconds=sum(b - a for a, b in gaps) / 1e3)

@njit(cache=True)
def worth(v0, v, S):                                   # SOL back per SOL paid: bought with S SOL at v0, sold when the others' trades brought the curve to v
    x = S / (1 + FEE); T = K / v0 - K / (v0 + x); w = v + x
    return (w - K / (K / w + T)) * (1 - FEE) / S - SEND / S

@njit(cache=True)
def bet(t, v, i, late, S, take, stop, trail, hold, near, end):
    # the sign is trade i; bought at the state `late` ms after it. take/stop/trail in shares of the money; near = sell when the curve holds this much
    n = len(t); j = i
    while j + 1 < n and t[j + 1] <= t[i] + late: j += 1
    if v[j] >= FULL - 1: return np.nan, 0., 0
    v0 = v[j]; t0 = t[i] + late; top = worth(v0, v0, S); q = j; why = 3
    while True:
        if q + 1 >= n or t[q + 1] > t0 + hold: out = t0 + hold; why = 3; break
        q += 1; w = worth(v0, v[q], S); top = max(top, w)
        if v[q] >= near: out = t[q] + late; why = 4; break
        if w >= 1 + take: out = t[q] + late; why = 1; break
        if w <= 1 - stop: out = t[q] + late; why = 2; break
        if trail > 0 and top > 1.02 and w <= top * (1 - trail): out = t[q] + late; why = 5; break
    if out > end: return np.nan, 0., 0                 # the recording ends first: not counted
    while q + 1 < n and t[q + 1] <= out: q += 1
    return worth(v0, v[q], S) - 1, (out - t0) / 1e3, why
