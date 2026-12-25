#!/usr/bin/env python3
"""Writes apps/phev_cluster/windshield/layouts/e330.json, the HUD that goes with the eDrive cluster theme (python3 tools/gen_e330_hud.py).

Four faces by "toggle": "drv=..." (shared/ev.js). Inside the visible window x 120-680, y 100-380 and clear of BMW's own
speed and signs (x 120-350, y 235-380): two rows top left, the small arc round (515, 236), the song under it.
"""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'phev_cluster', 'windshield')
F = {n: json.load(open(os.path.join(ROOT, 'fonts', n + '.json'))) for n in ('e_mid', 'e_val', 'e_title', 'e_lab')}
W, KIND = [], None

def add(id, **k):
    w = {'id': (KIND[:2] + '_' if KIND else '') + id}
    w.update(k)
    if KIND: w['toggle'] = 'drv=' + KIND
    W.append(w)

def text(id, x, base, w, font, s, color='fg', align='center', **k):
    f = F[font]
    x0 = x if align == 'left' else x - w if align == 'right' else x - w // 2
    add(id, type='text', z=5, x=x0, y=base - f['baseline'], w=w, h=f['cellHeight'], text=s, font=font, color=color, align=align, **k)

def row(id, base, label, value, signal, color):
    text(id + '_l', 130, base, 136, 'e_lab', label, 'dim', 'left', navHide=True)
    text(id, 340, base, 106, 'e_val', value, 'fg', 'right', navHide=True)
    if signal: add(id + '_bar', type='p_bars', **{'class': 'content'}, z=2, x=126, y=base + 5, w=218, h=20, bar=10, bars=[dict(x=130, w=210, signal=signal, min=0, max=100, color=color)], navHide=True)

add('gauge', type='evgauge', **{'class': 'content'}, z=2, x=395, y=120, w=240, h=190, center=[120, 116], r=100, band=18)
text('title', 515, 340, 320, 'e_title', '{{mediaTitle}}', 'fg', ellipsis=True, showWhen='media')
text('artist', 515, 368, 320, 'e_lab', '{{mediaArtist}}', 'dim', ellipsis=True, showWhen='media')

# BMW's turn picture while a route runs, over the rows
add('nav', type='nav', x=135, y=128, w=200, h=76, **{'class': 'overlay'}, z=20, toggle='!navDirections=off')

for KIND in ('electric', 'hybrid', 'sport', 'charge'):
    if KIND == 'electric':
        row('r1', 142, '{{L:battery}}', '{{ev:soc}}', 'evSoc', 'ev')
        row('r2', 200, '{{L:electric}}', '{{ev:range}}', 'evSoc', 'ev')
    elif KIND == 'hybrid':
        row('r1', 142, '{{L:electric}}', '{{ev:motorS}}', 'evKwPct', 'ev')
        row('r2', 200, '{{L:petrol}}', '{{ev:engineS}}', 'iceKwPct', 'gas')
    elif KIND == 'sport':
        add('lights', type='lights', **{'class': 'content'}, z=2, x=130, y=104, w=250, h=14, count=8)
        text('total', 235, 197, 210, 'e_mid', '{{ev:totalN}}', 'gas', boostColor='eboost', navHide=True)
        text('total_u', 235, 226, 210, 'e_lab', '{{ev:totalL}}', 'dim', navHide=True)
    else:
        row('r1', 142, '{{L:battery}}', '{{ev:soc}}', 'evSoc', 'charge')
        row('r2', 200, '{{L:left}}', '{{ev:left}}', None, None)
    kw = KIND in ('electric', 'charge')
    text('mid', 515, 262, 150, 'e_mid', '{{ev:kw}}' if kw else '{{gear}}', 'fg', **({'hotWhen': 'now'} if KIND == 'sport' else {}))
    if kw: text('mid_u', 515, 294, 80, 'e_lab', 'kW', 'dim')
    elif KIND != 'charge': text('mid_u', 515, 300, 130, 'e_val', '{{ev:eboost}}', 'eboost')

out = {'schemaVersion': 2, 'name': 'eDrive', 'theme': 'e330', '_about': 'The HUD of the eDrive cluster theme. Written by tools/gen_e330_hud.py; edit the generator, not this file.', 'widgets': W}
with open(os.path.join(ROOT, 'layouts', 'e330.json'), 'w') as f: f.write(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
print(len(W), 'widgets')
