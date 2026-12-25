#!/usr/bin/env node
'use strict';
/**
 * map_layouts.js - writes apps/phev_cluster/cluster-map-layouts.json: the map sizes the themes ask of robertnisipeanu's Maps on
 * cluster (0.18 and newer, "Map layouts"), so the phone draws the map for that window instead of one 1088x480 picture being
 * stretched. From every layout widget with a "mapLayout" { name, safe: [x, y, w, h] in panel px, where the car arrow and the
 * route stay }. Run after changing a map window:  node tools/map_layouts.js
 */
const fs = require('fs'), path = require('path');
const app = path.join(__dirname, '..', 'apps', 'phev_cluster'), dir = path.join(app, 'hud', 'layouts'), all = {};
fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().forEach((f) => {
    const seen = (o) => {
        if (!o || typeof o !== 'object') return;
        if (o.mapLayout) {
            const n = isFinite(o.holeInset) ? o.holeInset : 6, [x, y, w, h] = [o.hole[0] + n, o.hole[1] + n, o.hole[2] - 2 * n, o.hole[3] - 2 * n], s = o.mapLayout.safe;
            const l = { name: o.mapLayout.name, w, h, safe: { w: s[2], h: s[3], x: s[0] - x, y: s[1] - y } };
            if (w % 4 || w < 64 || w > 1920 || h % 2 || h < 32 || h > 720) throw new Error(f + ': ' + w + 'x' + h + ' is no map layout size (width a multiple of 4, height even)');
            if (l.safe.x < 0 || l.safe.y < 0 || l.safe.x + s[2] > w || l.safe.y + s[3] > h) throw new Error(f + ': "safe" is outside the window');
            if (all[l.name] && JSON.stringify(all[l.name]) !== JSON.stringify(l)) throw new Error(f + ': two sizes named "' + l.name + '"');
            all[l.name] = l;
        }
        Object.keys(o).forEach((k) => seen(o[k]));
    };
    seen(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
});
const list = Object.keys(all).sort().map((k) => all[k]);
fs.writeFileSync(path.join(app, 'cluster-map-layouts.json'), '{\n  "version": 1,\n  "layouts": [\n' + list.map((l) => '    ' + JSON.stringify(l)).join(',\n') + '\n  ]\n}\n');
list.forEach((l) => console.log(l.name + ' ' + l.w + 'x' + l.h));
