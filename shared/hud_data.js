'use strict';
/**
 * The app's data folders: hud/ (the cluster's fonts, layouts and pictures) and windshield/ (the HUD's, named "w:<name>": fonts,
 * layouts and pictures of the two can have the same name). The kit's build packs each into <folder>.pack next to this file;
 * kit/pack.js reads the pack, or the plain folder when there is none (running from apps/ on the Mac). json(rel) returns {}
 * for a missing file: json('layouts/e330.json') the cluster's, json('layouts/w:e330.json') the HUD's.
 */
const path = require('path');
const pack = require('./kit/pack');

const own = pack.open(path.join(__dirname, 'hud')), wind = pack.open(path.join(__dirname, 'windshield'));
const pick = (rel) => (String(rel).indexOf('/w:') >= 0 ? [wind, String(rel).replace('/w:', '/')] : [own, rel]);

module.exports = Object.assign({}, own, { json(rel) { const p = pick(rel); return p[0].json(p[1]); } });
