#!/usr/bin/env python3
"""Writes the HUDs of the plug-in hybrid cluster themes, apps/phev_cluster/windshield/layouts/<name>.json (python3 tools/gen_themes_hud.py).

Each has its cluster theme's gauge, small, on the right (x 385-670, y 104-310), two readings top left (BMW's turn picture takes
their place while a route runs) and the song under the gauge. Inside the visible window x 120-680, y 100-380, clear of BMW's own
speed and signs (x 120-350, y 235-380). Faces: electric, hybrid, sport, charge (shared/ev.js); pieces: shared/pieces.js.
"""
import json, math, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'phev_cluster', 'windshield')
_f = {}
def font(n):
    if n not in _f: _f[n] = json.load(open(os.path.join(ROOT, 'fonts', n + '.json')))
    return _f[n]
AC = {'electric': 'acE', 'hybrid': 'acH', 'sport': 'acS', 'charge': 'acC'}
CX = 525

class Hud:
    def __init__(self, name, title, f):
        self.name, self.title, self.f, self.w, self.kind, self.n = name, title, f, [], None, 0
        self.val = {'e': 'e_val', 'g': 'e_val', 'k': 'k_val', 'o': 'o_val', 'h': 'h_val'}[f]
    @property
    def ac(self): return AC[self.kind]
    @property
    def sig(self):
        """The main gauge: electric power, engine speed, or the battery while charging."""
        if self.kind == 'electric': return dict(signal='evKw', min=-40, max=80, color=self.ac)
        if self.kind == 'charge': return dict(signal='evSoc', max=100, color=self.ac)
        return dict(signal='rpm', max='rpm', red=True, color=self.ac)
    def add(self, id, **k):
        self.n += 1
        w = dict(id=(self.kind[:2] + '_' if self.kind else '') + id + '_%d' % self.n, **k)
        if self.kind: w['toggle'] = 'drv=' + self.kind
        self.w.append(w)
    def fx(self, id, type, x, y, w, h, **k): self.add(id, type=type, **{'class': 'content'}, z=2, x=round(x), y=round(y), w=round(w), h=round(h), **k)
    def text(self, x, base, w, s, f, color='fg', align='center', **k):
        F = font(f); x0 = x if align == 'left' else x - w if align == 'right' else x - w / 2
        self.add('t', type='text', z=5, x=round(x0), y=round(base - F['baseline']), w=w, h=F['cellHeight'], text=s, font=f, color=color, align=align, **k)
    def rows(self):
        if self.kind == 'sport':         # engine speed, large, and the power of both motors together
            self.text(233, 178, 214, '{{rpm}}', self.f + '_mid' if self.f != 'g' else 'e_mid', self.ac, navHide=True)
            S = self.name == 'bigmap'
            self.text(130, 214, 120, '{{L:power}}' if S else '{{ev:unit}} {{L:total}}', 'e_lab', 'dim', 'left', navHide=True); self.text(340, 214, 110 if S else 100, '{{ev:totalS}}' if S else '{{ev:total}}', self.val, 'fg', 'right', navHide=True, **({'boostColor': 'eboost'} if S else {}))
            return
        L = {'electric': (('{{L:battery}}', '{{ev:soc}}', 'evSoc', self.ac), ('{{L:electric}}', '{{ev:range}}', 'evSoc', self.ac)),
             'hybrid': (('{{L:electric}}', '{{ev:motor}}', 'evKwPct', 'ev'), ('{{L:petrol}}', '{{ev:engine}}', 'iceKwPct', 'gas')),
             'sport': (('{{L:electric}}', '{{ev:motor}}', 'evKwPct', 'ev'), ('{{L:petrol}}', '{{ev:engine}}', 'iceKwPct', 'gas')),
             'charge': (('{{L:battery}}', '{{ev:soc}}', 'evSoc', self.ac), ('{{L:left}}', '{{ev:left}}', None, None))}[self.kind]
        for base, (l, v, s, c) in zip((142, 200), L):
            if self.name == 'bigmap': v = v.replace('motor}', 'motorB}').replace('engine}', 'engineS}')
            self.text(130, base, 106, l, 'e_lab', 'dim', 'left', navHide=True); self.text(340, base, 120, v, self.val, 'fg', 'right', navHide=True, **({'boostColor': 'eboost'} if 'motorB' in v else {}))
            if s: self.fx('bar', 'p_bars', 126, base + 5, 218, 20, bar=9, bars=[dict(x=130, w=210, signal=s, min=0, max=100, color=c)], navHide=True)
    def num(self, base, x=CX, w=180, color='fg', f=None, unit=True):
        kw = self.kind in ('electric', 'charge')
        f = f or self.f + '_mid'
        gear = '{{gearnum}}' if f == 'g_mid' else '{{gear}}'
        self.text(x, base, w, '{{ev:kw}}' if kw else gear, f, color, **({'hotWhen': 'now'} if self.kind == 'sport' and color == 'fg' else {}), **({'fit': ['e_mid']} if f == 'g_mid' else {}))
        if kw and unit: self.text(x, base + 30, 80, 'kW', 'e_lab', 'dim')
    def seg(self, y, bar, seg, x=390, w=270):
        s = dict(self.sig); s.pop('red', None)
        if self.kind in ('hybrid', 'sport'): s['limit'] = 'redline'
        k = {'seg': list(seg)} if seg else {}
        self.fx('bars', 'p_bars', x - 4, y - bar / 2 - 6, w + 8, bar + 12, bar=bar, bars=[dict(x=x, w=w, **s)], **k)
    def dial(self, cy, r, start=-120, sweep=240, id='dial', sig=None, **k): self.fx(id, 'p_dial', CX - r - 4, cy - r - 4, 2 * r + 8, 2 * r + 8, center=[CX, cy], r=r, start=start, sweep=sweep, **(sig or self.sig), **k)
    def gauge(self, cy, r, hub, signal, hi, lo=-120, id='gauge', **k):
        R = r + 3
        self.fx(id, 'p_gauge', CX - R, cy - R, 2 * R, 2 * R, plate=False, center=[CX, cy], r=r, hub=hub, signal=signal, min=lo, max=hi, color=self.ac, **dict(dict(start=-120, sweep=240), **k))
    def save(self, draw):
        for self.kind in AC:
            self.rows()
            own = SPORT.get(self.name) if self.kind == 'sport' else None
            own(self) if own else draw(self, self.kind)
        self.kind = None
        self.text(CX, 340, 310, '{{mediaTitle}}', 'e_title', 'fg', ellipsis=True, showWhen='media')
        self.text(CX, 368, 310, '{{mediaArtist}}', 'e_lab', 'dim', ellipsis=True, showWhen='media')
        self.w.append({'id': 'nav', 'type': 'nav', 'x': 135, 'y': 128, 'w': 200, 'h': 76, 'toggle': '!navDirections=off', 'class': 'overlay', 'z': 20})
        out = {'schemaVersion': 2, 'name': self.title, 'theme': self.name, '_about': 'Written by tools/gen_themes_hud.py; edit the generator, not this file.', 'widgets': self.w}
        with open(os.path.join(ROOT, 'layouts', self.name + '.json'), 'w') as f: f.write(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
        print('%-10s %d widgets' % (self.name, len(self.w)))

def hud(*a):
    def deco(fn): Hud(*a).save(fn); return fn
    return deco
rev = lambda k: k in ('hybrid', 'sport')

# ---- Sport: the gear as large as the window allows, with the theme's gauge round, over or under it
def big(t, base, x=CX, w=280, color='fg'):
    t.text(x, base, w, '{{gearnum}}' if t.f == 'g' else '{{gear}}', t.f + '_max', color, **({'hotWhen': 'now'} if color != 'ink' else {}), **({'fit': ['e_mid']} if t.f == 'g' else {}))
def s_tiles(t): t.seg(130, 40, (45, 7)); big(t, 296)
def s_twin(t): t.dial(256, 146, -90, 180, major=7, minor=2, needle=112, needleColor=t.ac, tick=t.ac); big(t, 300)
def s_shift(t): t.fx('arc', 'p_dial', 382, 104, 286, 92, center=[CX, 416], r=308, start=-26, sweep=52, band=40, seg=18, **t.sig); big(t, 302)
def s_horizon(t):
    t.fx('glow', 'p_glow', 375, 122, 300, 152, center=[CX, 274], r=128, reach=22, color=t.ac); t.dial(274, 126, -90, 180, band=12); big(t, 268)
def s_trip(t): t.fx('g', 'gmeter', 386, 112, 126, 126); big(t, 218, x=594, w=150, color=t.ac); t.seg(276, 14, None)
def s_circuit(t):
    t.fx('lights', 'lights', 390, 108, 270, 46, count=9, round=False); big(t, 296, x=456, w=180)
    t.text(655, 204, 130, '{{runLabel}}', 'e_lab', 'dim', 'right'); t.text(655, 252, 110, '{{run}}', 'k_val', t.ac, 'right')
def s_flow(t):
    for i, x, a, sg, c in (('l', 385, -26, 'evKwPct', 'ev'), ('r', 530, 26, 'iceKwPct', 'gas')): t.fx('arc' + i, 'p_dial', x, 104, 135, 80, center=[CX, 416], r=308, start=a, sweep=-a * 25 / 26, signal=sg, max=100, band=34, color=c)
    big(t, 268); t.seg(292, 10, None)
def s_music(t): t.fx('eq', 'p_curve', 390, 106, 270, 88, count=12, low=.1, **t.sig); big(t, 298)
def s_night(t): big(t, 246, color=t.ac); t.seg(280, 10, None)
def s_calm(t): big(t, 232); t.seg(272, 10, None)
def s_eighties(t): t.fx('curve', 'p_curve', 390, 104, 270, 60, count=27, **t.sig); big(t, 298, color='amber')
def s_blades(t):
    for i, x, sd, q in (('bl', 385, 'left', dict(signal='evKw', min=-40, max=80, color='ev')), ('br', 601, 'right', t.sig)): t.fx(i, 'p_blade', x, 104, 64, 208, side=sd, bulge=20, thick=40, slats=20, **q)
    big(t, 262, w=190)
def s_vinyl(t):
    t.fx('disc', 'p_vinyl', CX - 92, 115, 184, 184, center=[CX, 207], r=90, label=88, disc='line', color=t.ac); t.dial(207, 103, -140, 280, band=10); big(t, 246, w=176, color='ink')
def s_road(t):
    t.fx('road', 'p_road', 382, 200, 286, 112, apex=[CX, 206], base=[302, 126], car=False, edge=12, colorL='ev', colorR=t.ac, signal='rpm', max='rpm'); big(t, 192)
def s_tape(t):
    t.fx('tape', 'p_tape', 390, 104, 270, 104, font='e_mid', color='track', ink='fg', markColor=t.ac, signal='rpm', step=1000, label=1, sub=5, px=116, max=8000); big(t, 300)
def s_eclipse(t):
    t.fx('glow', 'p_glow', CX - 122, 100, 244, 214, center=[CX, 207], r=95, reach=27, color=t.ac); t.dial(207, 94, -150, 300, band=8); big(t, 247, w=172)
def s_mycar(t): t.fx('car', 'p_car', 390, 106, 92, 180, scale=.71, color=t.ac, body='line'); big(t, 222, x=580, w=190); t.seg(268, 20, (24, 5), 494, 166)
def s_bigmap(t):
    t.gauge(214, 110, 66, 'rpm', 'rpm', 0, start=-124, sweep=224, scales=[[-124, 100, 'rpm', 2]], needleColor=t.ac, shift=True, zoneW=11, boostZone=[106, 138, 22, 5]); t.text(CX, 244, 150, '{{gear}}', 'e_mid', hotWhen='now')
    t.text(CX, 304, 130, '{{ev:eboost}}', 'e_val', 'eboost')
SPORT = {n[2:]: f for n, f in list(globals().items()) if n.startswith('s_')}

@hud('tiles', 'Blocos', 'k')
def tiles(t, k): t.seg(134, 22, (27, 6)); t.num(256)
@hud('bigmap', 'Mapa grande', 'e')
def bigmap(t, k):
    if k == 'charge': t.gauge(210, 104, 62, 'evSoc', 100, 0, scales=[[-120, 120, 5, 2]])
    else: t.gauge(210, 104, 62, 'powAngle', 124, sweep=244, zero=-80, scales=[[-120, -80, 1, 2, 'ev'], [-80, 90, 5, 2]], zoneW=5, boostZone=[95, 124, 24, 5], zones=[[-120, -83, 'charge', 1], [-77, 'ev', 'ev', 1], ['ev', 90, 'dim', 0]]); t.text(CX, 304, 130, '{{ev:eboost}}', 'e_val', 'eboost')
    t.num(238, w=124)
@hud('twin', 'Dois mostradores', 'e')
def twin(t, k): t.dial(204, 98, major=7 if rev(k) else 6 if k == 'electric' else 5, minor=2, needle=6, needleColor=t.ac, tick=t.ac); t.num(298, unit=False)
@hud('shift', 'Luzes de troca', 'k')
def shift(t, k): t.fx('arc', 'p_dial', 382, 108, 286, 72, center=[CX, 416], r=300, start=-26, sweep=52, band=24, seg=18, **t.sig); t.num(252)
@hud('horizon', 'Horizonte', 'o')
def horizon(t, k): t.num(196, unit=False); t.seg(238, 8, None); t.text(CX, 280, 260, 'kW' if not rev(k) else '{{ev:rpm}}', 'e_lab', 'dim')
@hud('trip', 'Viagem', 'o')
def trip(t, k): t.dial(232, 112, -90, 180, band=11); t.num(228)
@hud('circuit', 'Pista', 'k')
def circuit(t, k):
    if rev(k): t.fx('lights', 'lights', 390, 112, 270, 30, count=9, round=False)
    else: t.seg(127, 28, (30, 6))
    t.num(252)
    if rev(k): t.seg(280, 8, None, 430, 190)
@hud('flow', 'Fluxo', 'o')
def flow(t, k): t.fx('stream', 'p_stream', 385, 102, 280, 112, geo=[410, 436, 655, 126, 186, 156], k=.42, icon=.36, color='ev'); t.num(276, unit=False); t.seg(288, 8, None, 430, 190)
@hud('music', 'Música', 'o')
def music(t, k): t.fx('song', 'evsong', 404, 116, 120, 120, color=t.ac); t.num(200, x=600, w=136); t.fx('wave', 'p_wave', 390, 246, 270, 62, count=30, cursor=1.5, **t.sig)
@hud('night', 'Noite', 'e')
def night(t, k): t.num(208, unit=False, color=t.ac); t.seg(250, 6, None, 430, 190)
@hud('calm', 'Calma', 'o')
def calm(t, k): t.num(236, unit=False); t.seg(272, 6, None, 430, 190)
@hud('eighties', 'Anos 80', 'g')
def eighties(t, k):
    t.fx('curve', 'p_curve', 390, 108, 270, 62, count=27, **t.sig); t.num(270, color=t.ac if not rev(k) else 'amber')
@hud('blades', 'Lâminas', 'e')
def blades(t, k):
    ev = dict(signal='evKw', min=-40, max=80, color='ev') if k != 'charge' else t.sig
    t.fx('bl', 'p_blade', 400, 106, 62, 200, side='left', bulge=22, thick=34, slats=20, **ev)
    t.fx('br', 'p_blade', 588, 106, 62, 200, side='right', bulge=22, thick=34, slats=20, **(t.sig if k != 'electric' else dict(signal='evSoc', max=100, color='ev')))
    t.num(236, w=136)
@hud('vinyl', 'Vinil', 'h')
def vinyl(t, k):
    t.fx('disc', 'p_vinyl', CX - 88, 124, 176, 176, center=[CX, 212], r=86, label=66, disc='line', color=t.ac)
    t.dial(212, 102, -140, 280, band=9)
    t.num(240, w=116, color='ink', unit=False)
@hud('road', 'Estrada', 'h')
def road(t, k):
    r = {'electric': dict(signal='evSoc', max=100), 'charge': dict(signal='evSoc', max=100)}.get(k, dict(signal='rpm', max='rpm'))
    t.fx('road', 'p_road', 385, 104, 280, 208, apex=[CX, 108], base=[304, 128], car=False, edge=6, colorL='ev', colorR={'electric': 'ev', 'charge': 'acC', 'hybrid': 'gas', 'sport': 'acS'}[k], **r)
    t.num(284, w=170, unit=False)
@hud('tape', 'Fita', 'h')
def tape(t, k):
    s = dict(signal='rpm', step=1000, label=1, sub=5, px=78, max=8000) if rev(k) else dict(signal='evSoc', step=10, sub=5, px=62, max=100)
    t.fx('tape', 'p_tape', 390, 108, 270, 78, font='e_dig', color='track', ink='fg', markColor=t.ac, **s); t.num(270, unit=False)
@hud('eclipse', 'Eclipse', 'o')
def eclipse(t, k):
    t.fx('glow', 'p_glow', CX - 112, 100, 224, 214, center=[CX, 207], r=80, reach=27, color=t.ac)
    if k == 'hybrid':
        t.dial(207, 78, -172, 165, id='ringL', sig=dict(signal='evKwPct', max=100, color='ev'), band=9); t.dial(207, 78, 172, -165, id='ringR', sig=dict(signal='iceKwPct', max=100, color='gas'), band=9)
    else: t.dial(207, 78, -150, 300, band=9)
    t.num(228 if not rev(k) else 236, w=132)
@hud('mycar', 'Meu carro', 'h')
def mycar(t, k): t.fx('car', 'p_car', 398, 106, 106, 206, scale=.81, color=t.ac, body='line'); t.num(232, x=590, w=150)
