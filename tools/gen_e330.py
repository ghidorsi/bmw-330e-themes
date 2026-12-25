#!/usr/bin/env python3
"""Writes apps/phev_cluster/hud/layouts/e330.json, the eDrive theme (python3 tools/gen_e330.py).

One layout, four faces picked by "toggle": "drv=..." (shared/ev.js): electric, hybrid, sport, charge.
Grid (px): columns 130-510 | gauge centred on 960 | 1410-1790; baselines: big number 320, unit 366, rows 470 and 564,
bottom edge 602, figures 628 / 656, the strip (clock, outside) 703. BMW's gear letter (x 1380-1460, y 660 on) stays free.
"""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'phev_cluster', 'hud')
F = {n: json.load(open(os.path.join(ROOT, 'fonts', n + '.json'))) for n in ('e_hero', 'e_mid', 'e_big', 'e_val', 'e_title', 'e_lab')}
W, KIND, N = [], None, 0

def add(id, **k):
    w = {'id': (KIND[:2] + '_' if KIND else '') + id}
    w.update(k)
    if KIND: w['toggle'] = 'drv=' + KIND
    W.append(w)

def text(id, x, base, w, font, s, color='fg', align='center', **k):
    """x: the text's left, centre or right edge, as align says; base: its baseline."""
    f = F[font]
    x0 = x if align == 'left' else x - w if align == 'right' else x - w // 2
    add(id, type='text', z=5, x=x0, y=base - f['baseline'], w=w, h=f['cellHeight'], text=s, font=font, color=color, align=align, **k)

XL, XR, CW = 130, 1410, 380
CL, CR = XL + CW // 2, XR + CW // 2

def row(id, base, label, value, signal, color):
    text(id + '_l', XL, base, 190, 'e_lab', label, 'dim', 'left', conn=1)
    text(id, XL + CW, base, 186, 'e_val', value, 'fg', 'right', conn=1)
    add(id + '_bar', type='meter', **{'class': 'content'}, z=2, x=XL, y=base + 18, w=CW, h=20, signal=signal, min=0, max=100, segments=190, gap=0, colors=[color] * 3, conn=1)

def number(id, cx, value, unit, color='fg', **k):
    text(id, cx, 320, 380, 'e_hero', value, color, **k)
    text(id + '_u', cx, 366, 240, 'e_lab', unit, 'dim', **k)

def figures(items):
    for i, (x, (value, label, color)) in enumerate(zip((743, 960, 1177), items)):
        text('fig%d' % i, x, 628, 200, 'e_val', value, color, conn=2)
        text('fig%d_l' % i, x, 656, 200, 'e_lab', label, 'dim', conn=2)

def middle(value, under, color, big=False):
    add('gauge', type='evgauge', **{'class': 'content'}, z=2, x=678, y=112, w=564, h=446, center=[282, 288], r=250, band=44)
    # none, half and all of the car's full power; eBOOST past it (ev.js angle)
    for i, x, y, v in ((0, 762, 376, '{{ev:mark0}}'), (1, 978, 210, '{{ev:half}}'), (2, 1152, 410, '{{ev:mark5}}')): text('mark%d' % i, x, y, 64, 'e_lab', v, conn=2)
    text('charge', 743, 566, 200, 'e_lab', '{{ev:chargeZone}}', 'charge', conn=2)
    hot = {'hotWhen': 'now'} if big else {}
    text('mid', 960, 452 if big else 438, 340, 'e_hero' if big else 'e_mid', value, 'fg', conn=2, **hot)
    if under: text('mid_u', 960, 486, 260, 'e_lab', under, color, boostColor='eboost', conn=2)
    else: text('mid_u', 960, 506, 260, 'e_val', '{{ev:eboost}}', 'eboost', conn=2)

def right():
    """The Waze map's window; without a map the total power. The song below."""
    number('total', CR, '{{ev:totalN}}', '{{ev:totalL}}', 'gas' if KIND == 'sport' else 'fg', boostColor='eboost', showWhen='!mapUp', conn=3)
    add('song', type='evsong', **{'class': 'content'}, z=2, x=XR, y=492, w=CW, h=110, conn=3)
    text('title', XR + 134, 526, CW - 134, 'e_title', '{{mediaTitle}}', 'fg', 'left', ellipsis=True, showWhen='media', conn=3)
    text('artist', XR + 134, 566, CW - 134, 'e_lab', '{{mediaArtist}}', 'dim', 'left', ellipsis=True, showWhen='media', conn=3)

add('bg', type='fill', **{'class': 'content'}, z=0, x=0, y=0, w=1920, h=660, color='bg', hole=[XR, 187, CW, 275], holeInset=0, holeRadius=16, holeWhen='mapUp')

KIND = 'electric'
number('speed', CL, '{{speed}}', '{{u:speedLc}}', conn=1)
row('r1', 470, '{{L:battery}}', '{{ev:soc}}', 'evSoc', 'ev')
row('r2', 564, '{{L:electric}}', '{{ev:range}}', 'evSoc', 'ev')
middle('{{ev:kw}}', '{{L:kwElectric}}', 'dim')
figures([('{{ev:regen}}', '{{L:recovered}}', 'charge'), ('{{ev:oil}}', '{{L:oil}}', 'fg'), ('{{ev:fuelRange}}', '{{L:range}}', 'fg')])
right()

for KIND in ('hybrid', 'sport'):
    number('speed', CL, '{{speed}}', '{{u:speedLc}}', conn=1)
    row('r1', 470, '{{L:electric}}', '{{ev:motorS}}', 'evKwPct', 'ev')
    row('r2', 564, '{{L:petrol}}', '{{ev:engineS}}', 'iceKwPct', 'gas')
    if KIND == 'hybrid':
        middle('{{gear}}', '{{ev:flowB}}', 'accent')
        figures([('{{ev:soc}}', '{{L:battery}}', 'fg'), ('{{ev:range}}', '{{L:electric}}', 'fg'), ('{{ev:fuelRange}}', '{{L:range}}', 'fg')])
    else:
        middle('{{gear}}', None, None, True)
        add('lights', type='lights', **{'class': 'content'}, z=2, x=742, y=614, w=436, h=22, count=8)
    right()

KIND = 'charge'
text('head', 960, 152, 400, 'e_title', '{{L:charging}}', 'charge', conn=1)
add('batt', type='evbatt', **{'class': 'content'}, z=2, x=374, y=190, w=1172, h=240)
text('soc', 960, 364, 420, 'e_mid', '{{ev:soc}}', 'fg', conn=1)
for i, (x, v, l, c) in enumerate(((480, 'left', 'fullIn', 'fg'), (800, 'chargeKw', 'chargeKw', 'fg'), (1120, 'range', 'evRange', 'fg'), (1440, 'added', 'added', 'charge'))):
    text('c%d' % i, x, 540, 290, 'e_big', '{{ev:%s}}' % v, c, conn=1)
    text('c%d_l' % i, x, 582, 310, 'e_lab', '{{L:%s}}' % l, 'dim', conn=1)

KIND = None
add('strip_cover_l', type='fill', **{'class': 'content'}, z=0, x=0, y=660, w=1380, h=60, color='bg', stripRow='l')
add('strip_cover_r', type='fill', **{'class': 'content'}, z=0, x=1460, y=660, w=460, h=60, color='bg', stripRow='r')
text('strip_time', XL, 703, 120, 'e_lab', '{{time}}', 'dim', 'left', stripRow='l')
text('strip_out', XR + CW, 703, 120, 'e_lab', '{{ev:outside}}', 'dim', 'right', stripRow='r')

out = {'schemaVersion': 2, 'name': 'eDrive', 'packWaste': 3, 'theme': 'e330', 'mapLive': True, '_about': __doc__.strip().split('\n')[0] + ' Edit the generator, not this file.', 'widgets': W}
with open(os.path.join(ROOT, 'layouts', 'e330.json'), 'w') as f: f.write(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
print(len(W), 'widgets')
