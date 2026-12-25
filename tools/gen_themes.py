#!/usr/bin/env python3
"""Writes the plug-in hybrid cluster themes, apps/phev_cluster/hud/layouts/<name>.json (python3 tools/gen_themes.py).

Every theme is a function that draws its faces, one per kind of driving ("toggle": "drv=electric" / hybrid / sport, shared/ev.js);

Sport and Electric faces of their own are s_<theme> and e_<theme> further down; the charging faces are Theme.charge. Pieces: shared/pieces.js. Colours: shared/phev_themes.js. Text positions are baselines.
Keep clear: above the hood line, y 660 down is the strip (clock, outside), BMW's gear letter x 1380-1460 stays free.
"""
import json, math, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'phev_cluster', 'hud')
_f = {}
def font(n):
    if n not in _f: _f[n] = json.load(open(os.path.join(ROOT, 'fonts', n + '.json')))
    return _f[n]
KINDS = ('electric', 'hybrid', 'sport')
AC = {'electric': 'acE', 'hybrid': 'acH', 'sport': 'acS', 'charge': 'acC'}
# font sets: big number, middle number, value, label, title
SETS = {'e': ('e_hero', 'e_mid', 'e_val', 'e_lab', 'e_title'), 'k': ('k_hero', 'k_big', 'k_sm', 'k_lab', 'e_title'),
        'o': ('o_hero', 'o_mid', 'o_val', 'o_lab', 'o_title'), 'h': ('h_hero', 'h_mid', 'h_val', 'o_lab', 'o_title'),
        'g': ('g_hero', 'g_mid', 'e_val', 'e_lab', 'e_title')}

class Theme:
    def __init__(self, name, title, theme, fonts, slots=None):
        self.name, self.title, self.theme = name, title, theme
        self.hero, self.mid, self.val, self.lab, self.ttl = SETS[fonts]
        self.w, self.kind, self.slots, self.rows, self.n = [], None, slots or [], {}, 0

    @property
    def ac(self): return AC[self.kind]
    def add(self, id, **k):
        self.n += 1
        w = {'id': (self.kind[:2] + '_' if self.kind else '') + id + ('' if id in ('bg',) else '_%d' % self.n)}
        w.update(k)
        if self.kind: w['toggle'] = 'drv=' + self.kind
        # connections: the backdrop's 0, then by where it sits, left / middle / right
        if 'conn' not in w: w['conn'] = 1 + min(2, int((w['x'] + w['w'] / 2) // 640))
        self.w.append(w)
        return w
    def fx(self, id, type, x, y, w, h, z=2, **k):
        return self.add(id, type=type, **{'class': 'content'}, z=z, x=round(x), y=round(y), w=round(w), h=round(h), **k)
    def text(self, x, base, w, s, f=None, color='fg', align='center', z=5, **k):
        f = f or self.lab
        F = font(f)
        x0 = x if align == 'left' else x - w if align == 'right' else x - w / 2
        return self.add('t', type='text', z=z, x=round(x0), y=round(base - F['baseline']), w=round(w), h=F['cellHeight'], text=s, font=f, color=color, align=align, **k)

    # ---- faces
    def face(self, kind, hole=None, r=16, nomap=None, **more):
        self.flush()
        self.kind = kind
        k = dict(hole=list(hole), holeInset=0, holeRadius=r, holeWhen='mapUp', **more) if hole else {}
        self.add('bg', type='fill', **{'class': 'content'}, z=0, x=0, y=0, w=1920, h=660, color='bg', conn=0, **k)
        if hole and hole[2] > 300 and nomap is not False: self.nomap(*(nomap or hole))
    def nomap(self, x, y, w, h):
        """What the map's window shows while there is no map: where the power goes."""
        k = min(1.3, w / 560, (h - 70) / 130)
        cx, cy = x + w / 2, y + h / 2
        up = 26 if h > 200 else 10
        self.fx('flow', 'p_flow', cx - 235 * k, cy - up - 60 * k - 4, 470 * k, 120 * k, scale=round(k, 3), color=self.ac if self.kind != 'sport' else 'ev', showWhen='!mapUp')
        base = cy - up + 60 * k + 36
        self.text(cx - 180 * k, base, 190 * k, '{{ev:soc}}', color='dim', showWhen='!mapUp')
        self.text(cx, base, 170 * k, '{{ev:totalU}}', showWhen='!mapUp')
        self.text(cx + 180 * k, base, 190 * k, '{{ev:flow}}', color='dim', showWhen='!mapUp')
    def bar(self, x, w, y, color, bar=12, seg=None, h=None, **sig):
        """Bars on one line share a layer (flush)."""
        self.rows.setdefault((round(y), bar, tuple(seg) if seg else None, h), []).append(dict(x=round(x), w=round(w), color=color, **sig))
    def flush(self):
        for (y, bar, seg, h), bars in self.rows.items():
            H = h or bar + 12
            while bars:
                b, bars = bars[:4], bars[4:]
                x0, x1 = min(q['x'] for q in b) - 4, max(q['x'] + q['w'] for q in b) + 4
                k = {'seg': list(seg)} if seg else {}
                self.fx('bars', 'p_bars', x0, y - H / 2, x1 - x0, H, bar=bar, bars=b, **k)
        self.rows = {}
    def num(self, cx, base, value, unit=None, f=None, color='fg', w=400, gap=48, uc='dim', **k):
        self.text(cx, base, w, value, f or self.hero, color, **k)
        if unit: self.text(cx, base + gap, w, unit, color=uc, **k)
    def row(self, x, base, w, label, value, color, signal, lo=0, hi=100, vc='fg', bar=12):
        self.text(x, base, w * .55, label, color='dim', align='left')
        self.text(x + w, base, w * .52, value, self.val, vc, 'right', **({'boostColor': 'eboost'} if 'motorB' in value else {}))
        self.bar(x, w, base + 24, color, bar, signal=signal, min=lo, max=hi)
    ROW = {'soc': ('{{L:battery}}', '{{ev:soc}}', 'evSoc', 0, 100, 0), 'evr': ('{{L:electric}}', '{{ev:range}}', 'evSoc', 0, 100, 0),
           'fuel': ('{{L:petrol}}', '{{ev:fuelRange}}', 'fuel', 0, 1, 'fg'), 'motor': ('{{L:electric}}', '{{ev:motor}}', 'evKwPct', 0, 100, 'ev'),
           'engine': ('{{L:petrol}}', '{{ev:engine}}', 'iceKwPct', 0, 100, 'gas'), 'kw': ('{{L:epower}}', '{{ev:kwU}}', 'evKw', -40, 80, 0),
           'motorS': ('{{L:electric}}', '{{ev:motorB}}', 'evKwPct', 0, 100, 'ev'), 'engineS': ('{{L:petrol}}', '{{ev:engineS}}', 'iceKwPct', 0, 100, 'gas'),
           'oil': ('{{L:oil}}', '{{ev:oil}}', 'oil', 40, 150, 0), 'water': ('{{L:coolantW}}', '{{ev:coolant}}', 'coolant', 40, 130, 0),
           'boost': ('{{L:boostW}}', '{{ev:boost}}', 'boost', 0, 1.6, 0), 'total': ('{{L:combined}}', '{{ev:totalU}}', 'totKwPct', 0, 100, 0)}
    def rowsat(self, x, base, w, step, *keys):
        for i, k in enumerate(keys):
            l, v, s, lo, hi, c = self.ROW[k]
            self.row(x, base + i * step, w, l, v, c or self.ac, s, lo, hi)
    def figs(self, items, base, w=190):
        """Small figures: (x, value, label[, colour])."""
        for x, v, l, *c in items:
            self.text(x, base, w, v, self.val, c[0] if c else 'fg')
            self.text(x, base + 34, w + 30, l, color='dim')
    def song(self, x, y, w, h, tile=True):
        """The note tile, title, artist and progress line; "tile" False: text only."""
        if tile: self.fx('song', 'evsong', x, y, w, h, color=self.ac)
        o = h + 24 if tile else 0
        t, l = font(self.ttl), font(self.lab)
        gap = min(38, max(30, h * .36))
        top = y + (h - 14 - t['size'] - gap) / 2 + t['size'] * .8
        self.text(x + o, top, w - o, '{{mediaTitle}}', self.ttl, 'fg', 'left', ellipsis=True, showWhen='media')
        self.text(x + o, top + gap, w - o, '{{mediaArtist}}', self.lab, 'dim', 'left', ellipsis=True, showWhen='media')
    def lights(self, cx, y, w=436, h=20, count=8): self.fx('lights', 'lights', cx - w / 2, y, w, h, count=count, round=False)
    def dial(self, cx, cy, r, start, sweep, signal, hi, lo=0, pad=6, id='dial', **k):
        return self.fx(id, 'p_dial', cx - r - pad, cy - r - pad, 2 * (r + pad), 2 * (r + pad), center=[cx, cy], r=r, start=start, sweep=sweep, signal=signal, min=lo, max=hi, **k)
    def gauge(self, cx, cy, r, hub, signal, hi, lo=0, start=-120, sweep=240, **k):
        R = r * 1.27
        return self.fx('gauge', 'p_gauge', cx - R, cy - R, 2 * R, 2 * R, center=[cx, cy], r=r, hub=hub, start=start, sweep=sweep, signal=signal, min=lo, max=hi, **k)
    def classic(self, cx, cy, r, signal, hi, lo=0, start=-128, sweep=256, major=8, minor=2, **k):
        R = r * 1.2
        x0, y0, x1, y1 = max(0, cx - R), max(0, cy - R), min(1920, cx + R), min(660, cy + R)      # its shadow stops at the panel's edges
        return self.fx('dial', 'p_classic', x0, y0, x1 - x0, y1 - y0, center=[cx, cy], r=r, start=start, sweep=sweep, signal=signal, min=lo, max=hi, major=major, minor=minor, **k)
    def around(self, cx, cy, r, start, sweep, labels, f=None, color='dim', last=None):
        F = font(f or self.lab)
        for i, s in enumerate(labels):
            a = math.radians(start + sweep * i / (len(labels) - 1))
            self.text(cx + r * math.sin(a), cy - r * math.cos(a) + F['size'] * .35, 66, s, f, last if last and i == len(labels) - 1 else color)

    CHARGE = (('{{ev:left}}', '{{L:fullIn}}', 'fg'), ('{{ev:chargeKw}}', '{{L:chargeKw}}', 'fg'), ('{{ev:range}}', '{{L:evRange}}', 'fg'), ('{{ev:added}}', '{{L:added}}', 'charge'))
    def charge(self):
        """Plugged in: the theme's own gauge shows the battery, with the same four figures in a row, two by two, or on both sides."""
        self.face('charge')
        n, c = self.name, 'charge'
        pct = 'e_mid' if self.mid[0] == 'g' else self.mid
        soc = dict(signal='evSoc', max=100, color=c)
        row, two, both = [(x, 540) for x in (480, 800, 1120, 1440)], [(1060, 330), (1470, 330), (1060, 500), (1470, 500)], [(290, 300), (290, 480), (1630, 300), (1630, 480)]
        title, at, mid = (960, 152), row, (960, 358)
        if n == 'twin':
            # an old petrol gauge, for the battery
            self.fx('dial', 'p_classic', 470, 66, 980, 406, center=[960, 560], r=480, start=-54, sweep=108, major=4, minor=5, cap=.05, needleColor='needle', arc=[-54, 54, 7], arcSignal='evSoc', **soc)
            self.around(960, 560, 352, -54, 108, ['0', '¼', '½', '¾', '1'], 'e_title', 'fg')
            title, mid = (960, 536), None; at = [(x, 598) for x in (330, 660, 1260, 1590)]
            self.text(960, 600, 230, '{{ev:soc}}', 'e_big', 'charge')
        elif n == 'music':
            self.fx('wave', 'p_wave', 126, 206, 1668, 268, count=110, **soc)
            title, mid = (620, 180), None; at = [(x, 548) for x in (330, 750, 1170, 1590)]
            self.text(130, 180, 400, '{{ev:soc}}', 'o_mid', align='left')
        elif n == 'flow':
            self.fx('tank', 'p_tank', 0, 80, 1810, 346, box=[1000, 96, 760, 310], band=[190, 170, 60, 130], color=c)
            title, mid = (250, 370), (1380, 300); at = [(x, 540) for x in (330, 750, 1170, 1590)]
        elif n == 'bigmap':
            self.fx('shade', 'p_shade', 0, 0, 1920, 592, z=1, glow=[470, 352, 230, 300], color=c)
            self.gauge(470, 352, 232, 142, 'evSoc', 100, scales=[[-120, 120, 10, 2]], color=c)
            self.around(470, 352, 166, -120, 240, [str(i * 10) for i in range(11)])
            title, at, mid = (1265, 200), two, None
            self.text(470, 390, 260, '{{ev:soc}}', 'k_big')
        elif n == 'calm':
            self.dial(470, 380, 220, 0, 360, 'evSoc', 100, band=8, color=c); title, at, mid = (1265, 200), two, (470, 420)
        elif n == 'vinyl':
            self.fx('disc', 'p_vinyl', 268, 178, 404, 404, center=[470, 380], r=200, label=118, note=0, disc='disc', color=c)
            self.dial(470, 380, 230, 0, 360, 'evSoc', 100, band=16, color=c); title, at, mid = (1265, 200), two, None
            self.text(470, 398, 210, '{{ev:soc}}', 'e_big', 'ink')
        elif n == 'mycar':
            self.fx('car', 'p_car', 338, 118, 264, 520, scale=2.05, color=c); title, at, mid = (1265, 200), two, (760, 420)
        elif n == 'eclipse':
            self.fx('glow', 'p_glow', 480, 0, 960, 660, z=1, center=[960, 380], r=240, reach=260, color=c)
            self.dial(960, 380, 236, 0, 360, 'evSoc', 100, band=16, color=c); title, at, mid = (960, 290), both, (960, 420)
        elif n == 'blades':
            for i, x, sd in (('bl', 520, 'left'), ('br', 1240, 'right')): self.fx(i, 'p_blade', x, 120, 160, 500, side=sd, bulge=52, thick=92, **soc)
            title, at, mid = (960, 260), both, (960, 420)
        elif n == 'road':
            self.fx('road', 'p_road', 540, 230, 840, 424, apex=[960, 236], base=[640, 400], colorL='track', colorR=c, signal='evSoc', max=100)
            title, at, mid = (960, 116), both, (960, 226)
        elif n == 'shift':
            self.fx('arc', 'p_dial', 170, 112, 1580, 214, center=[960, 1900], r=1779, start=-25.5, sweep=51, band=60, seg=48, **soc)
            title, mid = (960, 262), (960, 400)
        elif n == 'horizon':
            self.fx('glow', 'p_glow', 480, 100, 960, 330, z=1, center=[960, 430], r=226, reach=100, color=c)
            self.fx('sun', 'p_dial', 720, 194, 480, 236, center=[960, 430], r=230, start=-90, sweep=180, band=14, **soc)
            self.bar(200, 1520, 436, c, 6, None, 18, signal='evSoc', max=100); title, mid = (960, 306), (960, 412); at = [(x, 556) for x, _ in row]
        elif n == 'circuit':
            self.bar(180, 1560, 420, c, 72, (78, 10), 84, signal='evSoc', max=100); mid = (960, 330)
        elif n == 'night':
            self.bar(620, 680, 420, c, 8, None, 22, signal='evSoc', max=100)
        elif n == 'eighties':
            self.fx('curve', 'p_curve', 170, 150, 1580, 300, count=60, low=.12, **soc); title, mid = (400, 170), (400, 312)
        elif n == 'tape':
            self.fx('tape', 'p_tape', 180, 240, 1560, 190, signal='evSoc', step=10, sub=10, px=260, max=100, font='e_big', color='tapeE', markColor='chargeFill')
            title, mid = (700, 184), (1200, 212)
        else:
            self.fx('batt', 'evbatt', 374, 190, 1172, 240)
        self.text(*title, 500, '{{L:charging}}', self.ttl, 'charge')
        if mid: self.text(*mid, 460, '{{ev:soc}}', pct)
        for (x, y), (v, l, q) in zip(at, self.CHARGE):
            self.text(x, y, 300, v, 'e_big', q); self.text(x, y + 42, 318, l, color='dim')
    def save(self):
        self.charge(); self.flush()
        self.kind = None
        for i, x, w in (('l', 0, 1380), ('r', 1460, 460)):
            self.w.append({'id': 'strip_cover_' + i, 'type': 'fill', 'class': 'content', 'z': 0, 'x': x, 'y': 660, 'w': w, 'h': 60, 'color': 'bg', 'stripRow': i})
        self.text(130, 703, 120, '{{time}}', color='dim', align='left', stripRow='l')
        self.text(1790, 703, 130, '{{ev:outside}}', color='dim', align='right', stripRow='r')
        out = {'schemaVersion': 2, 'name': self.title, 'packWaste': 8, 'theme': self.theme, 'mapLive': True}
        if self.slots: out['slots'] = self.slots
        out['_about'] = 'Written by tools/gen_themes.py; edit the generator, not this file.'
        out['widgets'] = self.w
        with open(os.path.join(ROOT, 'layouts', self.name + '.json'), 'w') as f: f.write(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
        print('%-10s %3d widgets' % (self.name, len(self.w)))

THEMES = []
def theme(*a, **k):
    def deco(fn):
        t = Theme(*a, **k)
        t.draw = fn
        THEMES.append(t)
        return fn
    return deco
NAME = {'electric': 'Elétrico', 'hybrid': 'Híbrido', 'sport': 'Sport'}
def slots(sets):
    """Readout slots per kind: { kind: [sensor, ...] }; ids e1.., h1.., s1.."""
    return [{'id': k[0] + str(i + 1), 'where': '%s, bloco %d' % (NAME[k], i + 1), 'default': s} for k in KINDS for i, s in enumerate(sets[k])]
def E(k): return k == 'electric'
def S(k): return k == 'sport'

# ---------------------------------------------------------------- tiles
def topbar(t, k):
    if E(k): t.bar(220, 1472, 138, t.ac, 24, (32, 7), 38, signal='evKw', min=-40, max=80)
    else: t.bar(220, 1472, 138, t.ac, 24, (32, 7), 38, signal='rpm', max='rpm', limit='redline')
def frames(t, rects, extra=()):
    b = [dict(id='b%d' % i, x=x, y=y, w=w, h=h, head=0, border=2, radius=14) for i, (x, y, w, h) in enumerate(list(rects) + list(extra))]
    x0, y0 = min(q['x'] for q in b), min(q['y'] for q in b)
    t.fx('frames', 'boxes', x0, y0, max(q['x'] + q['w'] for q in b) - x0, max(q['y'] + q['h'] for q in b) - y0, z=1, boxes=b, color=[0, 0, 0, 0], fill='tile', head=[0, 0, 0, 0])
def tile(t, x, y, w, h, slot, style):
    big = style == 'big'
    vf, vb = {'big': ('k_num', 116), 'mid': ('k_val', 94), 'tall': ('k_big', 146)}[style]
    t.text(x + 16, y + 40, 34, '{{slotIcon:%s}}' % slot, 't_icon', t.ac, 'left')
    t.text(x + 56, y + 38, w - 66, '{{slotName:%s}}' % slot, color='dim', align='left')
    vw = {'big': 168, 'mid': 150, 'tall': 250}[style]
    t.text(x + 16, y + vb, vw, '{{slot:%s}}' % slot, vf, 'fg', 'left', slot=slot, fit=['k_val', 'k_sm'])
    t.text(x + w - 16, y + vb, 88, '{{slotUnitLc:%s}}' % slot, color='dim', align='right')
    if big: t.text(x + w - 16, y + vb - 42, 100, '{{slotState:%s}}' % slot, color='dim', align='right')
    t.bar(x + 16, w - 32, y + h - 20, t.ac, 8, None, 18, slot=slot)
def sides(t, k):
    t.num(260, 340, '{{speed}}', '{{u:speedLc}}', w=340)
    t.num(1660, 340, '{{gear}}', '{{ev:mode}}', w=340, uc=t.ac)
    t.rowsat(90, 460, 340, 100, 'kw', 'fuel')
    t.rowsat(1490, 460, 340, 100, 'soc', 'evr')
def grid(t, rects, ids, style='big'):
    for r, i in zip(rects, ids): tile(t, *r, i, style)
T3 = [480, 808, 1136]
def sparks(t, rects, ids):
    ys = sorted({r[1] for r in rects})
    for n, y in enumerate(ys):
        c = [dict(x=r[0] + 16, w=r[2] - 32, slot=i) for r, i in zip(rects, ids) if r[1] == y]
        t.fx('spark', 'p_spark', c[0]['x'], y + 138, c[-1]['x'] + c[-1]['w'] - c[0]['x'], 44, cells=c, color=t.ac, tex='spark%d' % n)

SIX = {'electric': ['evMotor', 'oil', 'coolant'], 'hybrid': ['oil', 'coolant', 'boost', 'evMotor', 'evEngine', 'evTotal'], 'sport': ['boost', 'torque', 'oil', 'coolant']}
@theme('tiles', 'Blocos', 'tiles', 'k', slots=slots(SIX))
def tiles(t, k):
    t.face(k); topbar(t, k); sides(t, k)
    r = [(x, y, 304, 218) for y in (186, 424) for x in T3]
    ids = [k[0] + str(i + 1) for i in range(6)]
    frames(t, r); grid(t, r, ids); sparks(t, r, ids)

@theme('tiles_map', 'Blocos com mapa', 'tiles', 'k', slots=slots({'electric': ['evKw', 'oil'], 'hybrid': ['oil', 'evTotal'], 'sport': ['evTotal', 'boost', 'oil', 'coolant']}))
def tiles_map(t, k):
    t.face(k, (480, 176, 960, 304)); topbar(t, k); sides(t, k)
    r = [(x, 500, 304, 146) for x in T3]
    frames(t, r); t.text(496, 560, 272, '{{mediaTitle}}', 'e_title', 'fg', 'left', ellipsis=True, showWhen='media')
    t.text(496, 598, 272, '{{mediaArtist}}', None, 'dim', 'left', ellipsis=True, showWhen='media')
    t.text(496, 580, 272, '{{L:nosong}}', None, 'dim', 'left', showWhen='!media')
    t.bar(496, 272, 626, t.ac, 8, None, 18, signal='mediaPct', max=100)
    grid(t, r[1:], [k[0] + '1', k[0] + '2'], 'mid')

FULL = {'electric': ['speed', 'hvSoc', 'evRange', 'evMotor', 'oil', 'coolant', 'range', 'fuel', 'ambient', 'evKw', 'evTotal'],
        'hybrid': ['speed', 'rpm', 'hvSoc', 'oil', 'coolant', 'boost', 'evRange', 'range', 'torque', 'evTotal', 'evKw'],
        'sport': ['rpm', 'oil', 'coolant', 'evTotal', 'boost', 'torque']}
@theme('tiles_full', 'Blocos completo', 'tiles', 'k', slots=slots(FULL))
def tiles_full(t, k):
    t.face(k); topbar(t, k)
    r = [(200 + n * 380, y, 356, 142) for y in (182, 338, 494) for n in range(3)]
    tall = [(1340, 182, 380, 142), (1340, 338, 380, 142), (1340, 494, 380, 142)]
    frames(t, r + tall)
    ids = [k[0] + str(i + 1) for i in range(11)]
    grid(t, r, ids[:9], 'mid')
    # the gear, then the two power readings
    x, y, w, h = tall[0]
    t.text(x + 16, y + 38, 200, '{{L:gear}}', color='dim', align='left')
    t.text(x + w - 16, y + 38, 160, '{{ev:mode}}', color=t.ac, align='right')
    t.text(x + w / 2, y + 126, 300, '{{gear}}', 'k_big')
    grid(t, tall[1:], ids[9:], 'mid')

@theme('tiles_song', 'Blocos com música', 'tiles', 'k', slots=slots({'electric': ['evKw', 'hvSoc', 'evRange', 'oil'], 'hybrid': ['oil', 'coolant', 'evTotal', 'boost'], 'sport': ['boost', 'oil', 'coolant']}))
def tiles_song(t, k):
    t.face(k); topbar(t, k); sides(t, k)
    r = [(1136, 186, 304, 218)] + [(x, 424, 304, 218) for x in T3]
    ids = [k[0] + str(i + 1) for i in range(4)]
    frames(t, r, [(480, 186, 632, 218)]); grid(t, r, ids); sparks(t, r[:1], ids[:1]); sparks(t, r[1:], ids[1:])
    t.fx('song', 'evsong', 502, 208, 588, 174, color=t.ac)
    t.text(704, 262, 386, '{{mediaTitle}}', 'k_title', 'fg', 'left', ellipsis=True, showWhen='media')
    t.text(704, 306, 386, '{{mediaArtist}}', None, 'dim', 'left', ellipsis=True, showWhen='media')
    t.text(704, 262, 386, '{{L:nosong}}', None, 'dim', 'left', showWhen='!media')

# ---------------------------------------------------------------- dials, lines and numbers
def speeddial(t, cx, cy, r, lab=9, needle=True):
    t.dial(cx, cy, r, -120, 240, 'speed', 'speed', face='tile', rim=t.ac, major=8, minor=3, needle=r * .5 if needle else 0, needleColor=t.ac)
    t.around(cx, cy, r - 66, -120, 240, ['{{dial:%d}}' % i for i in range(9)])
def powerdial(t, k, cx, cy, r):
    if E(k):
        t.dial(cx, cy, r, -120, 240, 'evKw', 80, -40, face='tile', rim=t.ac, major=6, minor=4, needle=r * .5, needleColor=t.ac)
        t.around(cx, cy, r - 66, -120, 240, ['-40', '-20', '0', '20', '40', '60', '80'])
    else:
        t.dial(cx, cy, r, -120, 240, 'rpm', 'rpm', face='tile', rim=t.ac, major=7, minor=4, needle=r * .5, needleColor=t.ac, red=True)
        t.around(cx, cy, r - 66, -120, 240, list('01234567'), last='hot')

@theme('twin', 'Dois mostradores', 'twin', 'e')
def twin(t, k):
    t.face(k, (560, 30, 800, 350), nomap=False)
    # 250: the right one ends short of BMW's brake tile (x 1820)
    L, Q, r, y = 358, 1562, 250, 332
    t.classic(L, y, r, 'speed', 'speed', major=8, minor=3, needleColor='needle', inset=dict(signal='fuel', max=1), insetColor=t.ac)
    t.around(L, y, 170, -128, 256, ['{{dial:%d}}' % i for i in range(9)], 'e_title', 'fg')
    foot = dict(inset=dict(signal='evSoc', max=100), insetColor=t.ac, needleColor='needle')
    if E(k):
        t.classic(Q, y, r, 'evKw', 80, -40, major=6, minor=4, arc=[-128, -42.7, 4], **foot)
        t.around(Q, y, 168, -128, 256, ['-40', '-20', '0', '20', '40', '60', '80'], 'e_title', 'fg')
    else:
        t.classic(Q, y, r, 'rpm', 'rpm', major=7, minor=4, red=True, **foot)
        t.around(Q, y, 174, -128, 256, list('01234567'), 'e_val', 'fg', 'hot')
    for x, top, name in ((L, '{{u:speedLc}}', '{{L:petrol}}'), (Q, 'kW' if E(k) else 'x 1000 rpm', '{{L:battery}}')):
        t.text(x, 262, 170, top, color='dim'); t.text(x, 425, 150, name, color='dim')
        t.text(x - 108, 506, 40, '0'); t.text(x + 108, 506, 40, '1')
    # battery, wheel, engine: under the map, or large in its place
    t.fx('flow', 'p_flow', 762, 394, 396, 100, scale=.84, color=t.ac, showWhen='mapUp')
    t.text(752, 458, 110, '{{ev:soc}}', 'e_title', align='right', showWhen='mapUp'); t.text(1178, 458, 130, '{{ev:fuelRange}}', 'e_title', align='left', showWhen='mapUp')
    t.fx('flow', 'p_flow', 677, 136, 566, 148, scale=1.2, color=t.ac, showWhen='!mapUp')
    for x, v, l in ((744, '{{ev:soc}}', '{{L:battery}}'), (960, '{{ev:totalU}}', '{{L:power}}'), (1176, '{{ev:fuelRange}}', '{{L:petrol}}')):
        t.text(x, 334, 200, v, 'e_val', showWhen='!mapUp'); t.text(x, 368, 200, l, color='dim', showWhen='!mapUp')
    t.text(624, 590, 180, '{{speed}}', 'e_num', t.ac); t.text(624, 626, 130, '{{u:speedLc}}', color='dim')
    t.text(1296, 590, 180, '{{gear}}', 'e_num', t.ac); t.text(1296, 626, 210, '{{ev:mode}}', color='dim')
    t.song(720, 524, 480, 96)


@theme('shift', 'Luzes de troca', 'shift', 'k')
def shift(t, k):
    t.face(k, (640, 250, 640, 300))
    R, cy, a = 1779, 1900, 25.5
    box = dict(x=170, y=112, w=1580, h=214)
    if E(k):
        t.fx('arc', 'p_dial', **box, center=[960, cy], r=R, start=-a, sweep=2 * a, signal='evKw', min=-40, max=80, band=44, seg=48, color=t.ac)
        lab = ['-40', '-20', '0', '20', '40', '60', '80']
    else:
        t.fx('arc', 'revarc', **box, center=[960 - box['x'], cy - box['y']], r=R, band=44, start=360 - a, sweep=2 * a, segments=48)
        lab = list('01234567')
    t.around(960, cy, R - 74, -a * .985, 2 * a * .985, lab, last=None if E(k) else 'hot')
    t.num(410, 480, '{{speed}}', w=380); t.text(410, 524, 200, '{{u:speedLc}}', color='dim')
    t.num(1510, 480, '{{ev:kw}}' if E(k) else '{{gear}}', w=380)
    t.text(1510, 524, 260, 'kW' if E(k) else '{{ev:mode}}', color='dim' if E(k) else t.ac)
    t.rowsat(220, 596, 380, 0, 'soc'); t.rowsat(1320, 596, 380, 0, 'evr' if E(k) else 'fuel')
    t.song(706, 562, 508, 88)

@theme('horizon', 'Horizonte', 'horizon', 'o')
def horizon(t, k):
    t.face(k, (560, 112, 800, 360))
    t.num(360, 380, '{{speed}}', '{{u:speedLc}}', w=400)
    t.num(1560, 380, '{{ev:kw}}' if E(k) else '{{gear}}', 'kW' if E(k) else '{{ev:mode}}', w=380, uc='dim' if E(k) else t.ac)
    if E(k):
        t.bar(200, 1520, 500, t.ac, 8, None, 26, signal='evKw', min=-80, max=80)
        t.text(200, 484, 200, '{{L:charge}}', color='dim', align='left'); t.text(1720, 484, 200, '{{L:power}}', color='dim', align='right')
    else: t.bar(200, 1520, 500, t.ac, 8, None, 26, signal='rpm', max='rpm', limit='redline')
    L = [(290, '{{ev:soc}}', '{{L:battery}}'), (500, '{{ev:range}}', '{{L:electric}}')]
    R = [(1420, '{{ev:fuelRange}}', '{{L:petrol}}'), (1630, '{{ev:oil}}', '{{L:oil}}')]
    t.figs(L + R, 580)
    t.song(720, 534, 500, 110)

@theme('trip', 'Viagem', 'trip', 'o')
def trip(t, k):
    t.face(k, (610, 118, 700, 400))
    t.num(340, 360, '{{speed}}', '{{u:speedLc}}')
    t.text(340, 540, 300, '{{ev:kwU}}' if E(k) else '{{gear}}', 'o_val' if E(k) else 'o_mid', t.ac)
    t.rowsat(1400, 270, 390, 110, *({'electric': ('soc', 'evr', 'kw'), 'hybrid': ('soc', 'evr', 'fuel')}[k]))
    t.song(706, 540, 508, 104)

@theme('circuit', 'Pista', 'circuit', 'k')
def circuit(t, k):
    t.face(k)
    if E(k): t.bar(600, 720, 128, t.ac, 40, (60, 8), 52, signal='evKw', min=-40, max=80)
    else: t.lights(960, 106, 720, 44, 12)
    t.num(330, 400, '{{speed}}', '{{u:speedLc}}')
    t.text(960, 420, 520, '{{ev:kw}}' if E(k) else '{{gear}}', 'e_hero', **({'hotWhen': 'now'} if not E(k) else {}))
    t.text(960, 476, 400, '{{L:kwElectric}}' if E(k) else '{{ev:rpm}}', color=t.ac)
    t.rowsat(1400, 250, 390, 110, *(('soc', 'evr', 'oil') if E(k) else ('boost', 'oil', 'water')))
    t.figs([(700, '{{ev:soc}}', '{{L:battery}}'), (960, '{{ev:range}}', '{{L:electric}}'), (1220, '{{ev:fuelRange}}', '{{L:petrol}}')], 580)
    t.song(130, 540, 460, 96)

@theme('flow', 'Fluxo', 'flow', 'o')
def flow(t, k):
    """Each motor's power is a band as wide as it is strong; both run into the total."""
    t.face(k)
    t.num(228, 300, '{{speed}}', '{{u:speedLc}}', gap=56, w=380)
    t.figs([(228, '{{ev:range}}', '{{L:evRange}}')], 470, 270)
    t.fx('stream', 'p_stream', 575, 96, 800, 384, geo=[635, 700, 1372, 180, 410, 285], icon=1, color='ev')
    t.text(560, 178, 210, '{{ev:battery}}', 'o_val', 'ev', 'right', backColor='charge'); t.text(560, 214, 150, '{{ev:soc}}', color='dim', align='right')
    t.text(560, 394, 210, '{{ev:engine}}', 'o_val', 'gas', 'right'); t.text(560, 430, 190, '{{ev:eng1}}', color='dim', align='right'); t.text(560, 464, 190, '{{ev:eng2}}', color='dim', align='right')
    t.text(1482, 325, 230, '{{ev:streamN}}', 'o_mid', backColor='charge', backAll=True); t.text(1482, 372, 260, '{{ev:streamL}}', color='dim')
    t.text(1730, 325, 220, '{{gear}}', 'o_mid'); t.text(1730, 372, 240, '{{ev:mode}}', color=t.ac)
    t.song(680, 540, 560, 96)

@theme('music', 'Música', 'music', 'o')
def music(t, k):
    t.face(k)
    # the speed as a sound wave
    t.text(118, 266, 420, '{{speed}}', 'o_hero', align='left'); t.text(592, 262, 100, '{{u:speedLc}}', color='dim', align='right')
    t.fx('wave', 'p_wave', 110, 290, 486, 218, count=36, signal='speed', max='speed', color=t.ac)
    for i in range(5): t.text(118 + i * 118, 546, 70, '{{dial:%d}}' % (i * 2), color='dim')
    t.fx('cover', 'evsong', 700, 110, 330, 330, color=t.ac)
    t.text(1066, 190, 320, '{{mediaTitle}}', 'o_title', 'fg', 'left', ellipsis=True, showWhen='media')
    t.text(1066, 238, 320, '{{mediaArtist}}', None, 'dim', 'left', ellipsis=True, showWhen='media')
    t.text(1066, 214, 320, '{{L:nosong}}', None, 'dim', 'left', showWhen='!media')
    t.bar(1066, 290, 294, t.ac, 8, None, 20, signal='mediaPct', max=100)
    t.text(1066, 432, 280, '{{gear}}', 'o_mid', t.ac, 'left')
    t.rowsat(1440, 220, 360, 110, 'soc', 'evr', 'fuel')
    if E(k): t.bar(700, 660, 517, t.ac, 14, None, 28, signal='evKw', min=-40, max=80)
    else: t.bar(700, 660, 517, t.ac, 14, None, 28, signal='rpm', max='rpm', limit='redline')
    t.text(700, 562, 240, '{{L:charge}}' if E(k) else '0 rpm', color='dim', align='left'); t.text(1360, 562, 260, '{{L:power}}' if E(k) else '{{ev:rpm}}', color='dim', align='right')
    if E(k): t.text(1030, 562, 160, '{{ev:kwU}}', color=t.ac)

@theme('night', 'Noite', 'night', 'e')
def night(t, k):
    t.face(k)
    t.num(960, 380, '{{speed}}', '{{u:speedLc}}', w=460, color=t.ac)
    t.rowsat(150, 260, 380, 110, *({'electric': ('soc', 'evr', 'fuel'), 'hybrid': ('soc', 'evr', 'fuel')}[k]))
    t.num(1580, 380, '{{ev:kw}}' if E(k) else '{{gear}}', 'kW' if E(k) else '{{ev:flow}}', w=400, color=t.ac)
    if E(k): t.bar(620, 680, 500, t.ac, 8, None, 22, signal='evKw', min=-40, max=80)
    else: t.bar(620, 680, 500, t.ac, 8, None, 22, signal='rpm', max='rpm', limit='redline')
    t.text(960, 576, 640, '{{mediaTitle}}', 'e_title', 'fg', ellipsis=True, showWhen='media'); t.text(960, 616, 640, '{{mediaArtist}}', None, 'dim', ellipsis=True, showWhen='media')

@theme('calm', 'Calma', 'calm', 'o')
def calm(t, k):
    if E(k):
        t.face(k)
        t.num(960, 370, '{{speed}}', '{{u:speedLc}}', w=520)
        t.bar(710, 500, 500, t.ac, 6, None, 18, signal='evSoc', max=100)
        t.text(710, 550, 200, '{{ev:soc}}', align='left'); t.text(1210, 550, 200, '{{ev:range}}', align='right')
        t.text(960, 606, 700, '{{mediaTitle}}', None, 'fg', ellipsis=True, showWhen='media'); t.text(960, 642, 700, '{{mediaArtist}}', None, 'dim', ellipsis=True, showWhen='media')
    elif S(k):
        t.face(k)
        t.num(560, 370, '{{speed}}', '{{u:speedLc}}', w=460); t.num(1360, 370, '{{gear}}', '{{ev:rpm}}', w=460, color=t.ac, hotWhen='now')
        t.bar(310, 1300, 510, t.ac, 10, None, 26, signal='rpm', max='rpm', limit='redline')
        t.text(310, 566, 260, '{{ev:totalU}}', align='left'); t.text(960, 566, 640, '{{mediaTitle}}', None, 'fg', ellipsis=True, showWhen='media'); t.text(960, 604, 640, '{{mediaArtist}}', None, 'dim', ellipsis=True, showWhen='media'); t.text(1610, 566, 200, '{{ev:soc}}', align='right')
    else:
        t.face(k, (790, 130, 880, 380))
        t.num(440, 360, '{{speed}}', '{{u:speedLc}}'); t.text(440, 540, 320, '{{gear}}', 'o_mid', t.ac); t.text(440, 584, 260, '{{ev:flow}}', color='dim')
        t.song(790, 540, 480, 90, tile=False)
        t.text(1670, 572, 300, '{{ev:socRange}}', align='right'); t.bar(1330, 340, 602, t.ac, 6, None, 18, signal='evSoc', max=100)

# ---------------------------------------------------------------- themes with a drawing of their own
@theme('eighties', 'Anos 80', 'eighties', 'g')
def eighties(t, k):
    hole = {'electric': (690, 330, 540, 190), 'hybrid': (690, 330, 540, 190), 'sport': (1230, 330, 500, 180)}[k]
    t.face(k, hole, 6)
    sig = dict(signal='evKw', min=-40, max=80) if E(k) else dict(signal='rpm', max='rpm', red=True)
    t.fx('curve', 'p_curve', 170, 128, 1580, 128, count=60, **sig, color=t.ac)
    lab = ['-40', '-20', '0', '20', '40', '60', '80'] if E(k) else list('01234567')
    for i, s in enumerate(lab): t.text(170 + 1580 * i / (len(lab) - 1), 292, 70, s, color='hot' if not E(k) and i == 7 else 'dim')
    t.text(630, 506, 450, '888', 'g_hero', 'ghost', 'right', z=3); t.text(630, 506, 450, '{{speed}}', 'g_hero', t.ac, 'right')
    t.text(630, 556, 150, '{{u:speedLc}}', color='dim', align='right'); t.text(180, 556, 300, '{{ev:mode}}', color='amber', align='left')
    if E(k):
        t.text(1720, 506, 450, '888', 'g_hero', 'ghost', 'right', z=3); t.text(1720, 506, 450, '{{hvSoc}}', 'g_hero', t.ac, 'right')
        t.text(1300, 556, 200, '{{L:battery}} %', color='dim', align='left'); t.text(1720, 556, 200, '{{ev:range}}', 'e_val', t.ac, 'right')
        t.text(1300, 612, 240, '{{L:recovered}}', color='dim', align='left'); t.text(1720, 612, 220, '{{ev:regen}}', 'e_val', 'charge', 'right')
        t.song(690, 540, 540, 100)
    elif S(k):
        t.lights(930, 330, 420, 18)
        t.text(930, 540, 200, '8', 'g_hero', 'ghost', z=3); t.text(930, 540, 200, '{{gearnum}}', 'g_hero', 'amber', hotWhen='now', fit=['e_mid'])
        t.text(930, 600, 360, '{{ev:totalU}}', 'e_val', t.ac)
        t.rowsat(1230, 570, 240, 0, 'motor'); t.rowsat(1500, 570, 240, 0, 'engine')
    else:
        t.text(1330, 480, 160, '8', 'g_mid', 'ghost', z=3); t.text(1330, 480, 160, '{{gearnum}}', 'g_mid', 'amber', fit=['e_big']); t.text(1330, 556, 160, '{{L:gear}}', color='dim')
        t.rowsat(1430, 372, 300, 88, 'soc', 'evr', 'fuel')
        t.song(690, 540, 540, 100)

@theme('blades', 'Lâminas', 'blades', 'e')
def blades(t, k):
    sp = S(k)
    t.face(k, None if sp else (640, 144, 640, 350))
    y0, H = 110, 520
    t.fx('bl', 'p_blade', 440, y0, 160, H, side='left', bulge=52, thick=92, signal='evKw', min=-40, max=80, color='ev')
    if E(k): t.fx('br', 'p_blade', 1320, y0, 160, H, side='right', bulge=52, thick=92, signal='evSoc', max=100, color='ev')
    else: t.fx('br', 'p_blade', 1320, y0, 160, H, side='right', bulge=52, thick=92, signal='rpm', max='rpm', red=True, color=t.ac)
    def marks(x, labs, out):
        for i, s in enumerate(labs):
            u = i / (len(labs) - 1); b = 4 * u * (1 - u)
            t.text(x + out * (-36 + 138 * b), y0 + H - 14 - u * (H - 28) + 10, 90, s, color='dim' if not (s == '7') else 'hot')
    marks(526, ['-40', '-20', '0', '20', '40', '60', '80'], -1)
    marks(1394, ['0%', '25%', '50%', '75%', '100%'] if E(k) else list('01234567'), 1)
    t.num(240, 330, '{{speed}}', '{{u:speedLc}}', w=330)
    if E(k):
        t.num(1680, 330, '{{ev:soc}}', '{{L:battery}}', f='e_mid', w=330)
        t.figs([(230, '{{ev:regen}}', '{{L:recovered}}', 'charge'), (1690, '{{ev:range}}', '{{L:electric}}')], 540)
        t.song(700, 524, 520, 104)
    elif sp:
        t.lights(960, 134, 580, 22)
        t.text(960, 380, 500, '{{gear}}', 'e_hero', hotWhen='now')
        t.num(1680, 330, '{{ev:total}}', '{{ev:unit}}', f='e_mid', w=330)
        t.figs([(230, '{{ev:motor}}', '{{L:electric}}', 'ev'), (1690, '{{ev:engine}}', '{{L:petrol}}', t.ac)], 540)
        t.song(720, 500, 480, 104)
    else:
        t.num(1680, 330, '{{gear}}', '{{ev:flow}}', f='e_mid', w=330, uc=t.ac)
        t.rowsat(90, 500, 300, 90, 'soc', 'evr'); t.rowsat(1540, 500, 290, 90, 'fuel', 'oil')
        t.song(700, 524, 520, 104)

@theme('vinyl', 'Vinil', 'vinyl', 'h')
def vinyl(t, k):
    hole = {'electric': (1240, 180, 500, 270), 'hybrid': (1290, 180, 470, 260), 'sport': (1300, 180, 450, 220)}[k]
    t.face(k, hole)
    cx, cy, r = {'electric': (420, 370, 196), 'hybrid': (960, 372, 226), 'sport': (960, 368, 218)}[k]
    t.fx('disc', 'p_vinyl', cx - r - 2, cy - r - 2, 2 * r + 4, 2 * r + 4, center=[cx, cy], r=r, label=88 if E(k) else 92 if not S(k) else 104, note=0 if S(k) else 1.35, disc='disc', color=t.ac)
    if E(k): t.dial(cx, cy, r + 26, -140, 280, 'evKw', 80, -40, band=13, color=t.ac)
    else: t.dial(cx, cy, r + 26, -140, 280, 'rpm', 'rpm', band=13, color=t.ac, red=True)
    if E(k):
        t.num(910, 370, '{{speed}}', '{{u:speedLc}}', w=460)
        t.figs([(780, '{{ev:soc}}', '{{L:battery}}'), (1040, '{{ev:range}}', '{{L:electric}}')], 540)
        t.text(420, 630, 300, '{{ev:kwU}}', 'h_val', t.ac)
        t.song(1240, 480, 500, 110)
    elif S(k):
        t.around(cx, cy, r - 40, -140, 280, list('01234567'), 'o_lab', 'fg', 'hot')
        t.text(cx, cy + 40, 200, '{{gear}}', 'h_mid', 'ink')
        t.num(380, 340, '{{speed}}', '{{u:speedLc}}'); t.rowsat(200, 480, 360, 90, 'motor', 'engine')
        t.lights(960, 630, 400, 16); t.song(1300, 424, 450, 96); t.rowsat(1300, 590, 450, 0, 'total')
    else:
        t.num(330, 330, '{{speed}}', '{{u:speedLc}}'); t.text(596, 330, 170, '{{gear}}', 'h_mid', t.ac)
        t.rowsat(190, 440, 360, 82, 'soc', 'evr', 'fuel')
        t.song(1290, 480, 470, 110)

@theme('road', 'Estrada', 'road', 'h')
def road(t, k):
    hole = {'electric': (1330, 170, 440, 280), 'hybrid': (1350, 180, 430, 260), 'sport': (1400, 330, 370, 180)}[k]
    t.face(k, hole)
    sig = dict(signal='evSoc', max=100) if E(k) else dict(signal='rpm', max='rpm')
    t.fx('road', 'p_road', 540, 230, 840, 424, apex=[960, 236], base=[640, 400], **sig, colorL='ev', colorR='ev' if E(k) else 'gas' if not S(k) else t.ac)
    t.num(290, 330, '{{speed}}', '{{u:speedLc}}', w=380)
    if E(k):
        t.text(960, 206, 400, '{{ev:kwU}}', 'e_big', t.ac)
        t.rowsat(130, 500, 340, 90, 'soc', 'evr'); t.song(1400, 490, 390, 110)
    elif S(k):
        t.lights(960, 112, 330, 12)
        t.text(960, 230, 400, '{{gear}}', 'h_mid', hotWhen='now')
        t.num(1590, 250, '{{rpm}}', 'rpm', f='h_mid', w=420, gap=40)
        t.num(290, 540, '{{ev:total}}', '{{ev:unit}} {{L:total}}', f='h_mid', color=t.ac, w=340, gap=42)
        t.song(1400, 530, 390, 100)
    else:
        t.text(960, 210, 400, '{{gear}}', 'h_mid')
        t.figs([(655, '{{ev:motor}}', '{{L:electric}}', 'ev'), (1240, '{{ev:engine}}', '{{L:petrol}}', 'gas')], 330, 150)
        t.rowsat(130, 470, 340, 80, 'soc', 'evr', 'fuel'); t.song(1400, 490, 390, 110)

@theme('tape', 'Fita', 'tape', 'h')
def tape(t, k):
    hole = {'electric': (620, 300, 560, 190), 'hybrid': (650, 310, 620, 200), 'sport': (1280, 330, 480, 160)}[k]
    t.face(k, hole)
    if S(k):
        t.fx('tape', 'p_tape', 180, 128, 1560, 162, signal='rpm', step=1000, label=1, sub=10, px=260, max=8000, font='e_big', color='tapeS')
        t.text(180, 330, 300, '{{L:revs}}', color='dim', align='left'); t.lights(960, 310, 440, 18)
        t.num(400, 520, '{{speed}}', '{{u:speedLc}}'); t.text(960, 530, 440, '{{gear}}', 'h_hero', hotWhen='now')
        t.rowsat(1280, 540, 245, 0, 'motor'); t.rowsat(1550, 540, 245, 0, 'engine')
        t.text(1280, 614, 480, '{{mediaTitle}}', None, 'fg', 'left', ellipsis=True, showWhen='media'); t.text(1280, 648, 480, '{{mediaArtist}}', None, 'dim', 'left', ellipsis=True, showWhen='media')
        return
    t.fx('tape', 'p_tape', 180, 128, 1560, 140, signal='speed', step=10, sub=5, px=130, max=280, font='e_big', color='tape')
    if E(k):
        t.num(330, 400, '{{ev:range}}', '{{L:evRange}}', f='e_big', w=340, gap=44)
        t.fx('tape2', 'p_tape', 180, 520, 1560, 116, signal='evSoc', step=10, sub=5, px=130, max=100, font='e_big', color='tapeE', markColor='chargeFill')
        t.text(330, 502, 260, '{{L:battery}} %', color='dim')
        t.song(1240, 320, 500, 104); t.text(1240, 480, 240, '{{L:recovered}}', color='dim', align='left'); t.text(1740, 480, 220, '{{ev:regen}}', 'h_val', 'charge', 'right')
    else:
        t.fx('tape2', 'p_tape', 200, 320, 390, 112, signal='rpm', step=1000, label=1, sub=5, px=110, max=8000, font='e_big', color='tape')
        t.text(395, 474, 300, '{{L:revs}}', color='dim')
        t.text(200, 606, 260, '{{gear}}', 'h_mid', align='left'); t.text(590, 600, 200, '{{ev:mode}}', 'h_val', t.ac, 'right')
        t.rowsat(1340, 370, 380, 100, 'soc', 'evr', 'fuel'); t.song(690, 536, 540, 104)

@theme('eclipse', 'Eclipse', 'eclipse', 'o')
def eclipse(t, k):
    r = 212
    t.face(k, (1520, 210, 260, 260) if S(k) else (960 - r, 380 - r, 2 * r, 2 * r), 130 if S(k) else r)
    t.fx('glow', 'p_glow', 480, 0, 960, 660, z=1, center=[960, 380], r=r + 28, reach=260, color=t.ac)
    if E(k): t.dial(960, 380, r + 24, -150, 300, 'evKw', 80, -40, band=14, color=t.ac)
    elif S(k): t.dial(960, 380, r + 24, -150, 300, 'rpm', 'rpm', band=18, color=t.ac, red=True)
    else:
        t.dial(960, 380, r + 24, -172, 165, 'evKwPct', 100, band=14, color='ev', id='ringL')
        t.dial(960, 380, r + 24, 172, -165, 'iceKwPct', 100, band=14, color='gas', id='ringR')
    t.num(340, 380, '{{speed}}', '{{u:speedLc}}')
    if S(k):
        t.around(960, 380, r - 30, -150, 300, list('01234567'), None, 'fg', 'hot')
        t.text(960, 426, 330, '{{gear}}', 'o_mid', hotWhen='now'); t.lights(960, 480, 210, 12)
        t.figs([(340, '{{ev:totalU}}', '{{L:combined}}', t.ac)], 550, 270); t.song(1420, 520, 380, 100)
        t.text(1650, 350, 360, '{{rpm}}', 'o_mid', showWhen='!mapUp'); t.text(1650, 394, 200, 'rpm', color='dim', showWhen='!mapUp')
        return
    t.num(1580, 380, '{{ev:soc}}' if E(k) else '{{gear}}', '{{L:battery}}' if E(k) else '{{ev:flow}}', w=440, uc='dim' if E(k) else t.ac, **({'f': 'o_mid'} if E(k) else {}))
    if E(k): t.figs([(340, '{{ev:range}}', '{{L:evRange}}')], 550, 270)
    else: t.figs([(180, '{{ev:soc}}', '{{L:battery}}'), (340, '{{ev:range}}', '{{L:electric}}'), (510, '{{ev:fuelRange}}', '{{L:petrol}}')], 550, 136)
    t.song(1400, 510, 400, 110)

@theme('mycar', 'Meu carro', 'mycar', 'h')
def mycar(t, k):
    hole = (1350, 180, 440, 260)
    t.face(k, hole)
    t.fx('car', 'p_car', 828, 118, 264, 520, scale=2.05, color=t.ac)
    for x, y, c, a in ((800, 254, 'FL', 'right'), (1120, 254, 'FR', 'left'), (800, 516, 'RL', 'right'), (1120, 516, 'RR', 'left')):
        t.text(x, y, 160, '{{tyreP:%s}} {{u:pressure}}' % c, 'h_val', align=a)
    t.num(320, 340, '{{speed}}', '{{u:speedLc}}')
    if not E(k): t.text(660, 416, 180, '{{gear}}', 'h_mid', t.ac)
    t.rowsat(140, 460, 360, 82, *(('soc', 'evr') if E(k) else ('soc', 'evr', 'fuel')))
    t.song(1350, 484, 440, 110)

# ---------------------------------------------------------------- Sport: every theme has a face of its own, round the gear
HOT = dict(hotWhen='now')
def tile_frame_label(t, x, y, w, l, r=None):
    t.text(x + 16, y + 38, w - 120, l, color='dim', align='left')
    if r: t.text(x + w - 16, y + 38, 160, r, color=t.ac, align='right')
def s_top(t): t.bar(90, 1740, 132, t.ac, 44, (58, 8), 58, signal='rpm', max='rpm', limit='redline')
def s_tiles(t):
    t.face('sport'); s_top(t)
    r = [(480, 186, 304, 218), (480, 424, 304, 218), (1136, 186, 304, 218), (1136, 424, 304, 218)]
    ids = ['s1', 's2', 's3', 's4']
    frames(t, r, [(808, 186, 304, 456)]); grid(t, r, ids)
    sparks(t, [r[0], r[2]], ['s1', 's3']); sparks(t, [r[1], r[3]], ['s2', 's4'])
    tile_frame_label(t, 808, 186, 304, '{{L:gear}}', '{{ev:mode}}')
    t.text(960, 530, 300, '{{gear}}', 'y_gear', **HOT); t.text(960, 606, 280, '{{ev:rpm}}', 'k_sm', t.ac)
    t.num(260, 340, '{{speed}}', '{{u:speedLc}}', w=340); t.num(1660, 340, '{{ev:total}}', '{{ev:unit}} {{L:total}}', w=340, uc=t.ac)
    t.rowsat(90, 460, 340, 100, 'soc', 'fuel'); t.rowsat(1490, 460, 340, 100, 'motor', 'engine')
def s_tiles_map(t):
    t.face('sport', (900, 186, 930, 290)); s_top(t)
    t.num(270, 380, '{{speed}}', '{{u:speedLc}}', w=360); t.text(660, 432, 400, '{{gear}}', 'y_gear', **HOT)
    r = [(90 + n * 352, 500, 332, 146) for n in range(5)]
    frames(t, r); grid(t, r[1:], ['s1', 's2', 's3', 's4'], 'mid')
    t.text(106, 560, 300, '{{mediaTitle}}', 'e_title', 'fg', 'left', ellipsis=True, showWhen='media'); t.text(106, 598, 300, '{{mediaArtist}}', None, 'dim', 'left', ellipsis=True, showWhen='media')
    t.text(106, 580, 300, '{{L:nosong}}', None, 'dim', 'left', showWhen='!media'); t.bar(106, 300, 626, t.ac, 8, None, 18, signal='mediaPct', max=100)
def s_tiles_full(t):
    t.face('sport'); s_top(t)
    sm = [(200, 182, 356, 142), (580, 494, 356, 142), (960, 494, 356, 142), (1340, 182, 380, 142), (1340, 338, 380, 142), (1340, 494, 380, 142)]
    frames(t, sm, [(200, 338, 356, 298), (580, 182, 356, 298), (960, 182, 356, 298)]); grid(t, sm, ['s%d' % (i + 1) for i in range(6)], 'mid')
    tile_frame_label(t, 200, 338, 356, '{{L:gforce}}'); t.fx('g', 'gmeter', 262, 390, 232, 232)
    tile_frame_label(t, 580, 182, 356, '{{u:speedLc}}'); t.text(758, 400, 340, '{{speed}}', 'k_hero')
    tile_frame_label(t, 960, 182, 356, '{{L:gear}}', '{{ev:mode}}'); t.text(1138, 456, 330, '{{gear}}', 'y_gear', **HOT)
def s_tiles_song(t):
    t.face('sport'); s_top(t)
    r = [(1464, y, 366, 142) for y in (186, 342, 498)]
    frames(t, r, [(480, 186, 468, 300), (972, 186, 468, 300), (480, 510, 960, 130)]); grid(t, r, ['s1', 's2', 's3'], 'mid')
    t.num(260, 340, '{{speed}}', '{{u:speedLc}}', w=340); t.rowsat(90, 460, 340, 100, 'soc', 'fuel')
    tile_frame_label(t, 480, 186, 468, '{{L:combined}}', '{{ev:unit}}'); t.text(714, 374, 440, '{{ev:total}}', 'k_hero')
    t.rowsat(502, 436, 200, 0, 'motor'); t.rowsat(726, 436, 200, 0, 'engine')
    tile_frame_label(t, 972, 186, 468, '{{L:gear}}', '{{ev:mode}}'); t.text(1206, 456, 440, '{{gear}}', 'y_gear', **HOT)
    t.song(500, 528, 920, 94)
def s_twin(t):
    """A cream rev counter in the middle, over the speed and turbo dials."""
    t.face('sport')
    t.fx('glow', 'p_glow', 200, 0, 1520, 660, z=1, center=[960, 322], r=300, reach=520, color='rust')
    t.classic(520, 300, 222, 'speed', 'speed', start=-150, sweep=180, major=8, minor=3, needleColor=t.ac)
    t.around(520, 300, 150, -150, 180, ['{{dial:%d}}' % i for i in range(9)], color='fg'); t.text(520, 420, 150, '{{u:speedLc}}', color='dim')
    t.classic(1400, 300, 222, 'boost', 2, start=-30, sweep=180, major=4, minor=4, needleColor=t.ac)
    t.around(1400, 300, 146, -30, 180, ['{{ev:bar%d}}' % i for i in range(5)], color='fg'); t.text(1376, 420, 140, '{{ev:barU}}', color='dim')
    t.fx('dialm', 'p_classic', 586, 0, 748, 660, z=3, center=[960, 322], r=312, start=-128, sweep=256, signal='rpm', max='rpm', major=7, minor=5, red=True, face='cream', ink='creamInk', needleColor='dialRed')
    t.around(960, 322, 214, -128, 256, list('01234567'), 'e_sub', 'creamInk', 'dialRed'); t.text(960, 210, 180, 'x 1000 rpm', color='creamDim')
    t.fx('box', 'boxes', 850, 412, 220, 152, z=4, boxes=[dict(id='b', x=850, y=412, w=220, h=152, head=0, border=0, radius=14)], color=[0, 0, 0, 0], fill='creamInk', head=[0, 0, 0, 0])
    t.fx('lights', 'lights', 866, 426, 188, 16, z=5, count=8, round=False); t.text(960, 542, 210, '{{gear}}', 'e_num', t.ac)
    t.text(165, 250, 230, '{{speed}}', 'e_num'); t.text(165, 290, 150, '{{u:speedLc}}', color='dim')
    t.text(1755, 250, 230, '{{ev:total}}', 'e_num'); t.text(1755, 290, 180, '{{ev:unit}} {{L:total}}', color='dim')
    for x, y, v, l, c in ((165, 370, '{{ev:soc}}', '{{L:battery}}', 'fg'), (165, 464, '{{ev:fuelRange}}', '{{L:petrol}}', 'fg'), (1755, 370, '{{ev:motor}}', '{{L:electric}}', 'ev'), (1755, 464, '{{ev:engine}}', '{{L:petrol}}', 'gas')):
        t.text(x, y, 200, v, 'e_val', c); t.text(x, y + 33, 200, l, color='dim')
    t.song(90, 548, 500, 92)
def s_shift(t):
    t.face('sport')
    t.fx('arc', 'p_dial', 170, 112, 1580, 250, center=[960, 1900], r=1779, start=-25.5, sweep=51, signal='rpm', max='rpm', red=True, band=88, seg=48, color=t.ac)
    t.around(960, 1900, 1661, -25, 50, list('01234567'), last='hot')
    t.text(960, 512, 500, '{{gear}}', 'y_gear', **HOT)
    t.num(420, 500, '{{speed}}', w=380); t.text(420, 544, 200, '{{u:speedLc}}', color='dim')
    t.num(1500, 500, '{{ev:total}}', w=380); t.text(1500, 544, 260, '{{ev:unit}} {{L:total}}', color=t.ac)
    t.rowsat(230, 604, 380, 0, 'motor'); t.rowsat(1310, 604, 380, 0, 'engine'); t.song(720, 562, 480, 86)
def s_horizon(t):
    """The sun on the horizon: engine speed round it, the two motors along the line."""
    t.face('sport')
    t.fx('glow', 'p_glow', 534, 48, 852, 426, z=1, center=[960, 474], r=276, reach=150, color=t.ac)
    t.fx('sun', 'p_dial', 676, 190, 568, 284, center=[960, 474], r=280, start=-90, sweep=180, band=18, signal='rpm', max='rpm', red=True, color=t.ac)
    t.text(960, 462, 440, '{{gear}}', 'o_max', **HOT)
    t.num(340, 380, '{{speed}}', '{{u:speedLc}}', w=400); t.num(1580, 380, '{{ev:total}}', '{{ev:unit}} {{L:total}}', w=400, uc=t.ac)
    t.bar(130, 520, 480, 'ev', 8, None, 22, signal='evKwPct', max=100); t.bar(1270, 520, 480, 'gas', 8, None, 22, signal='iceKwPct', max=100)
    t.figs([(240, '{{ev:motor}}', '{{L:electric}}'), (500, '{{ev:oil}}', '{{L:oil}}'), (1420, '{{ev:boost}}', '{{L:boostW}}'), (1680, '{{ev:engine}}', '{{L:petrol}}')], 564)
    t.song(720, 530, 480, 104)
def s_trip(t):
    t.face('sport', (1040, 118, 750, 350))
    t.num(330, 300, '{{speed}}', '{{u:speedLc}}'); t.text(330, 570, 440, '{{gear}}', 'o_max', t.ac)
    t.fx('g', 'gmeter', 600, 130, 350, 350); t.text(775, 524, 300, '{{L:gforce}}', color='dim'); t.text(775, 578, 260, '{{gBest}} G', 'o_val')
    t.bar(1040, 750, 510, t.ac, 14, None, 28, signal='rpm', max='rpm', limit='redline')
    t.song(1040, 542, 430, 96); t.rowsat(1510, 574, 280, 0, 'oil')
def s_circuit(t):
    """A race dash: the lights across, the gear, the 0-100 timer, and the temperatures in a line."""
    t.face('sport'); t.lights(960, 100, 1640, 56, 16)
    t.num(340, 380, '{{speed}}', '{{u:speedLc}}'); t.text(960, 420, 520, '{{gear}}', 'y_gear', **HOT); t.text(960, 474, 300, '{{ev:rpm}}', 'k_sm', t.ac)
    t.text(1580, 236, 400, '{{runLabel}}', color='dim'); t.text(1580, 352, 400, '{{run}}', 'k_big'); t.text(1580, 404, 400, '{{L:best}} {{runBest}} s', color=t.ac)
    for i, q in enumerate(('boost', 'oil', 'water', 'motor', 'engine')): t.rowsat(140 + i * 336, 536, 296, 0, q)
    t.song(720, 584, 480, 72, tile=False)
def s_flow(t):
    """Both motors' power runs in from the sides and meets in the middle."""
    t.face('sport')
    for i, x, st, sg, c in (('l', 150, -30, 'evKwPct', 'ev'), ('r', 1020, 30, 'iceKwPct', 'gas')):
        t.fx('arc' + i, 'p_dial', x, 120, 750, 300, center=[960, 1690], r=1560, start=st, sweep=-st * 26 / 30, signal=sg, max=100, band=66, color=c)
    t.text(960, 400, 460, '{{ev:total}}', 'o_max'); t.text(960, 448, 360, '{{ev:unit}} {{L:total}}', color=t.ac)
    t.figs([(610, '{{ev:motor}}', '{{L:electric}}', 'ev'), (1310, '{{ev:engine}}', '{{L:petrol}}', 'gas')], 366)
    t.num(330, 578, '{{speed}}', '{{u:speedLc}}'); t.num(1590, 578, '{{gear}}', '{{ev:rpm}}', uc=t.ac, **HOT)
    t.bar(620, 680, 494, t.ac, 14, None, 28, signal='rpm', max='rpm', limit='redline'); t.song(706, 534, 508, 104)
def s_music(t):
    """The engine as an equalizer."""
    t.face('sport')
    t.fx('eq', 'p_curve', 610, 118, 700, 300, count=22, low=.1, signal='rpm', max='rpm', red=True, color=t.ac)
    t.num(340, 330, '{{speed}}', '{{u:speedLc}}'); t.rowsat(150, 480, 380, 100, 'motor', 'engine')
    t.text(1590, 356, 440, '{{gear}}', 'o_max', **HOT); t.text(1590, 408, 300, '{{ev:rpm}}', 'o_val', t.ac); t.rowsat(1400, 530, 380, 0, 'total')
    t.song(610, 460, 700, 150)
def s_night(t):
    t.face('sport')
    t.dial(960, 366, 256, -120, 240, 'rpm', 'rpm', band=12, color=t.ac, red=True)
    t.text(960, 444, 400, '{{gear}}', 'e_max', **HOT); t.text(960, 526, 300, '{{ev:rpm}}', 'e_val', t.ac)
    t.num(340, 420, '{{speed}}', '{{u:speedLc}}', w=460, color=t.ac); t.rowsat(1400, 310, 380, 110, 'total', 'oil')
    t.text(960, 598, 640, '{{mediaTitle}}', 'e_title', 'fg', ellipsis=True, showWhen='media'); t.text(960, 638, 640, '{{mediaArtist}}', None, 'dim', ellipsis=True, showWhen='media')
def s_mycar(t):
    t.face('sport')
    t.fx('car', 'p_car', 218, 118, 264, 520, scale=2.05, color=t.ac)
    for x, y, c, a in ((190, 254, 'FL', 'right'), (510, 254, 'FR', 'left'), (190, 516, 'RL', 'right'), (510, 516, 'RR', 'left')): t.text(x, y, 110, '{{tyreT:%s}}°' % c, 'h_val', align=a)
    t.bar(660, 1130, 140, t.ac, 40, (56, 8), 54, signal='rpm', max='rpm', limit='redline')
    t.num(830, 380, '{{speed}}', '{{u:speedLc}}'); t.text(1262, 400, 440, '{{gear}}', 'h_max', **HOT); t.num(1650, 380, '{{ev:total}}', '{{ev:unit}} {{L:total}}', f='h_mid', w=340, uc=t.ac)
    t.rowsat(660, 500, 340, 0, 'motor'); t.rowsat(1055, 500, 340, 0, 'engine'); t.rowsat(1450, 500, 340, 0, 'oil'); t.song(660, 556, 540, 92)
# ---- the large map: it fills the panel, with the gauges over it (the RS5 and hybrid clusters of 2020)
def edge(t, y=628):
    """Battery and petrol under the map, the song between them."""
    for x, l, v, s, hi, c in ((90, '{{L:battery}}', '{{ev:socRange}}', 'evSoc', 100, 'acE'), (1490, '{{L:petrol}}', '{{ev:fuelRange}}', 'fuel', 1, 'fg')):
        t.text(x, y, 150, l, color='dim', align='left'); t.text(x + 340, y, 230, v, 'e_val', align='right')
        t.bar(x, 340, y + 20, c, 9, (28.6, 5), 14, signal=s, max=hi)
def speedo(t, cx, cy, r, hub):
    t.gauge(cx, cy, r, hub, 'speed', 'speed', scales=[[-120, 120, 8, 3]], color='dim')
    t.around(cx, cy, r - 69, -120, 240, ['{{dial:%d}}' % i for i in range(9)], color='fg')
    t.text(cx, cy + 32, 240, '{{speed}}', 'e_num'); t.text(cx, cy + 74, 150, '{{u:speedLc}}', color='dim')
@theme('bigmap', 'Mapa grande', 'bigmap', 'e')
def bigmap(t, k):
    # 1632 wide: BMW's gear, belt and brake tiles stay on black at the ends; the phone draws the map at just this size
    t.face(k, (144, 0, 1632, 590), 0, nomap=(560, 100, 800, 400), mapFocus=960, mapLayout=dict(name='wide', safe=[560, 120, 800, 420]))
    t.fx('shade', 'p_shade', 0, 0, 1920, 592, z=1, top=150, bottom=130, dark=[720, 20, 500, 84], left=[146, 330], side=[1590, 1774])
    cx, cy, r = 322, 346, 226
    # recharging, 0 to 100 % of the car's own full power, eBOOST past it (ev.js angle)
    t.gauge(cx, cy, r, 130, 'powAngle', 124, -120, sweep=244, zero=-80, scales=[[-120, -80, 1, 4, 'ev'], [-80, 90, 5, 4]], color=t.ac, boostZone=[94, 124, 32],
            zones=[[-120, -82, 'chargeZ', 1], [-78, 'ev', 'evZ', 1], ['ev', 90, 'powZ', 0]])
    for i in range(6):
        q = math.radians(-80 + 34 * i); t.text(cx + (r - 69) * math.sin(q), cy - (r - 69) * math.cos(q) + 10, 70, '{{ev:mark%d}}' % i)
    t.text(cx, cy + 176, 160, '{{ev:chargeZone}}', color='charge')
    t.text(cx, cy - 58, 230, '{{ev:modeB}}', color='dim', boostColor='eboost')
    t.text(cx, cy + 38, 240, '{{ev:rangeN}}' if E(k) else '{{gear}}', 'e_num'); t.text(cx, cy + 82, 220, '{{ev:totalS}}', 'e_val', t.ac, boostColor='eboost')
    speedo(t, 1598, cy, r, 130); edge(t); t.song(710, 14, 520, 92)
def s_bigmap(t):
    t.face('sport', (0, 0, 900, 590), 0, nomap=(70, 90, 560, 420), mapFocus=350, mapLayout=dict(name='left', safe=[60, 120, 580, 420]))
    t.fx('shade', 'p_shade', 0, 0, 1920, 592, z=1, top=150, bottom=130, dark=[80, 20, 500, 84], side=[520, 860], glow=[960, 362, 250, 330], color=t.ac)
    cx, cy, r = 960, 362, 262
    t.gauge(cx, cy, r, 158, 'rpm', 'rpm', start=-124, sweep=224, scales=[[-124, 100, 'rpm', 4]], color=t.ac, needleColor=t.ac, shift=True, boostZone=[106, 146, 34])
    t.around(cx, cy, r - 78, -124, 224, list('01234567'), 'e_val', 'fg', 'hot')
    t.text(cx, cy - 66, 200, '{{gear}}', 'e_sub', t.ac); t.text(cx, cy + 50, 300, '{{speed}}', 'e_mid'); t.text(cx, cy + 90, 150, '{{u:speedLc}}', color='dim'); t.text(cx, cy + 128, 200, '{{ev:mode}}', color=t.ac)
    t.text(1360, 196, 300, '{{L:combined}}', color='dim', align='left'); t.text(1790, 196, 220, '{{ev:totalS}}', 'e_val', align='right', boostColor='eboost'); t.bar(1360, 430, 220, 'fg', signal='totKwPct', max=100)
    t.rowsat(1360, 284, 430, 88, 'motorS', 'engineS', 'boost'); t.song(70, 14, 520, 92); edge(t)
SPORT = {n[2:]: f for n, f in list(globals().items()) if n.startswith('s_') and n != 's_top'}

# ---------------------------------------------------------------- Electric: battery and range first, where it looked like Hybrid
def e_tiles(t):
    t.face('electric'); topbar(t, 'electric')
    r = [(x, 424, 304, 218) for x in T3]
    frames(t, r, [(480, 186, 960, 218)]); grid(t, r, ['e1', 'e2', 'e3']); sparks(t, r, ['e1', 'e2', 'e3'])
    t.text(504, 236, 300, '{{L:battery}}', color='dim', align='left'); t.text(1416, 288, 360, '{{ev:soc}}', 'k_big', align='right')
    t.bar(504, 912, 344, t.ac, 72, (76, 8), 84, signal='evSoc', max=100)
    t.num(260, 340, '{{speed}}', '{{u:speedLc}}', w=340); t.num(1660, 340, '{{ev:rangeN}}', '{{L:evRange}}', w=340, uc=t.ac)
    t.rowsat(90, 460, 340, 100, 'kw', 'fuel'); t.rowsat(1490, 460, 340, 0, 'soc')
    t.text(1490, 560, 170, '{{L:recovered}}', color='dim', align='left'); t.text(1830, 560, 170, '{{ev:regen}}', t.val, 'charge', 'right')
def e_trip(t):
    t.face('electric', (640, 118, 670, 390))
    t.dial(350, 340, 224, -140, 280, 'evSoc', 100, band=14, color=t.ac)
    t.text(350, 388, 380, '{{speed}}', 'o_hero'); t.text(350, 436, 200, '{{u:speedLc}}', color='dim'); t.text(350, 536, 240, '{{ev:soc}}', 'o_val', t.ac)
    t.num(1590, 300, '{{ev:rangeN}}', '{{L:evRange}}', color=t.ac); t.rowsat(1400, 450, 390, 100, 'kw', 'fuel'); t.song(706, 540, 508, 104)
def e_night(t):
    t.face('electric')
    t.num(960, 380, '{{speed}}', '{{u:speedLc}}', w=460, color=t.ac); t.bar(620, 680, 500, t.ac, 8, None, 22, signal='evSoc', max=100)
    t.text(620, 550, 200, '{{ev:soc}}', align='left'); t.text(1300, 550, 200, '{{ev:range}}', align='right')
    t.text(960, 576, 420, '{{mediaTitle}}', 'e_title', 'fg', ellipsis=True, showWhen='media'); t.text(960, 616, 420, '{{mediaArtist}}', None, 'dim', ellipsis=True, showWhen='media')
def e_circuit(t):
    t.face('electric'); t.bar(180, 1560, 128, t.ac, 40, (60, 8), 52, signal='evKw', min=-40, max=80)
    t.num(330, 400, '{{speed}}', '{{u:speedLc}}'); t.text(960, 420, 520, '{{ev:rangeN}}', 'e_hero', t.ac); t.text(960, 476, 400, '{{L:evRange}}', color='dim')
    t.rowsat(1400, 250, 390, 110, 'soc', 'kw', 'fuel')
    t.figs([(760, '{{ev:regen}}', '{{L:recovered}}', 'charge'), (960, '{{ev:oil}}', '{{L:oil}}'), (1160, '{{ev:coolant}}', '{{L:coolantW}}')], 580); t.song(130, 540, 460, 96)
ELECTRIC = {n[2:]: f for n, f in list(globals().items()) if n.startswith('e_')}

if __name__ == '__main__':
    for t in THEMES:
        for kind in KINDS:
            own = {'sport': SPORT, 'electric': ELECTRIC}.get(kind, {}).get(t.name)
            own(t) if own else t.draw(t, kind)
        t.save()
    print(len(THEMES), 'themes')
