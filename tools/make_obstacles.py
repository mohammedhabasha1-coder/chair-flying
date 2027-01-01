#!/usr/bin/env python3
"""
Makes gps-obst.js: the obstacles and power lines the GPS shows (GNX 375 guide 190-02488-01 Rev. C, p. 263 and 264).

    python3 tools/make_obstacles.py DOF.CSV [out folder]

DOF.CSV is the FAA's Digital Obstacle File: https://aeronav.faa.gov/Obst_Data/DAILY_DOF_CSV.ZIP (free to use, updated daily).
Kept: everything 200 feet or taller within 120 miles of McKinney. Power lines: the FAA lists many of their towers
(T-L TWR); towers in a row less than 0.35 miles apart are joined, which is what Garmin calls HOT lines.
"""
import csv, sys, math, collections
LAT, LON, KX, FAR, TALL, GAP = 33.177065, -96.588766, math.cos(math.radians(33.177065)), 120, 200, 0.35
src, out = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '.'
obs, tl, days = [], [], []
for r in csv.DictReader(open(src, encoding='latin1')):
    if r['ACTION'].strip() == 'D': continue
    la, lo = float(r['LATDEC']), float(r['LONDEC']); x, y = (lo - LON) * 60 * KX, (la - LAT) * 60
    days.append(r['JDATE'].strip())
    if math.hypot(x, y) > FAR: continue
    agl, msl, t = int(r['AGL']), int(r['AMSL']), r['TYPE'].strip()
    if t in ('T-L TWR', 'CATENARY'): tl.append((x, y, la, lo, msl))
    if agl >= TALL: obs.append((la, lo, agl, msl, (r['LIGHTING'].strip() in 'RDHMSFLWCFO' and r['LIGHTING'].strip() != '') | (t == 'WINDMILL') << 1 | (int(r['QUANTITY'] or 1) > 1) << 2, t))
def num(v):
    v = ~(v << 1) if v < 0 else v << 1; s = ''
    while v >= 32: s += chr((32 | v & 31) + 63); v >>= 5
    return s + chr(v + 63)
def ob(l):                                     # near ones next to each other: the steps between them stay small
    l = sorted(l, key=lambda o: (round(o[0] * 4), o[1] if round(o[0] * 4) % 2 else -o[1])); a = b = m = 0; s = ''
    for la, lo, agl, msl, f, t in l:
        p, q = round(la * 1e4), round(lo * 1e4); s += num(p - a) + num(q - b) + num(agl) + num(msl - m) + num(f); a, b, m = p, q, msl
    return s, len(l)
# the lines: the shortest tree over towers close to each other, then cut into runs
seen = {}
for t in tl: seen.setdefault((round(t[2], 5), round(t[3], 5)), t)
tl = list(seen.values()); grid = collections.defaultdict(list)
for i, t in enumerate(tl): grid[int(t[0] // GAP), int(t[1] // GAP)].append(i)
E = []
for i, t in enumerate(tl):
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for j in grid.get((int(t[0] // GAP) + dx, int(t[1] // GAP) + dy), ()):
                if j > i:
                    d = math.hypot(t[0] - tl[j][0], t[1] - tl[j][1])
                    if 0.02 < d < GAP: E.append((d, i, j))
E.sort(); up = list(range(len(tl))); near = collections.defaultdict(list)
def root(i):
    while up[i] != i: up[i] = up[up[i]]; i = up[i]
    return i
for d, i, j in E:
    if root(i) != root(j) and len(near[i]) < 2 and len(near[j]) < 2: up[root(i)] = root(j); near[i].append(j); near[j].append(i)
runs, done = [], set()
for i in range(len(tl)):
    if len(near[i]) == 1 and i not in done:
        run, k, prev = [i], near[i][0], i; done.add(i)
        while True:
            run.append(k); done.add(k); n = [q for q in near[k] if q != prev]
            if not n: break
            prev, k = k, n[0]
        runs.append(run)
def ln(run):
    a = b = m = 0; s = ''
    for i in run: t = tl[i]; p, q = round(t[2] * 1e4), round(t[3] * 1e4); s += num(p - a) + num(q - b) + num(t[4] - m); a, b, m = p, q, t[4]
    return s
s, n = ob(obs); esc = lambda t: t.replace('\\', '\\\\').replace('"', '\\"')
js = '/* Obstacles and power lines for the GPS. Made by tools/make_obstacles.py from the FAA Digital Obstacle File (latest change in it: %s). %d obstacles, %d lines. Not for navigation. */\n' % (max(days), n, len(runs))
js += 'window.ChairFlyingGPSData.obst = "%s";\nwindow.ChairFlyingGPSData.wire = [%s];\n' % (esc(s), ','.join('"%s"' % esc(ln(r)) for r in runs))
open(out + '/gps-obst.js', 'w').write(js); print(n, 'obstacles', len(runs), 'lines', len(tl), 'line towers', len(js), 'bytes', collections.Counter(o[5] for o in obs).most_common(8), max(days))
