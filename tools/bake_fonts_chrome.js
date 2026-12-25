'use strict';
/**
 * Bakes fonts in tools/bake_fonts.py's format with headless Chrome instead of Pillow (nothing to install), and with
 * accents (Latin-1), which the Portuguese and Spanish words and song titles need.
 *   node tools/bake_fonts_chrome.js [font ...]      (all of them without names)
 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DIG = '0123456789';
const LATIN = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + Array.from({ length: 95 }, (_, i) => String.fromCharCode(161 + i)).filter((c) => c !== '\u00ad').join('');
const SEMI = 'BarlowSemiCondensed-SemiBold.ttf', MED = 'Barlow-Medium.ttf', SMED = 'BarlowSemiCondensed-Medium.ttf';
const KB = 'BarlowCondensed-Bold.ttf', KS = 'BarlowCondensed-SemiBold.ttf', OUT = 'Outfit[wght].ttf', SEG = 'DSEG7Classic-Bold.ttf';
const GEAR = DIG + '-PRNDSM', ALNUM = DIG + '-+., %:\u00b0\u00b7>/' + 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ\u00e1\u00e9\u00ed\u00f3\u00fa\u00e3\u00f5\u00e7\u00f1\u00c1\u00c9';
// t_icon: line icons on a 24 px grid (oil, thermometer, air, cog, dial, battery, bolt, fuel, g, wheel, note)
const ICONS = { o: 'M12 3C8 9 6 12 6 15a6 6 0 0 0 12 0C18 12 16 9 12 3Z', t: 'M10 4a2 2 0 0 1 4 0V13.5a4.5 4.5 0 1 1-4 0Z', a: 'M3 8h11a3 3 0 1 0-3-3M3 12h17M3 16h9a3 3 0 1 1-3 3', c: 'M12 5a7 7 0 1 0 .01 0ZM12 9.5a2.5 2.5 0 1 0 .01 0ZM10.5 5V2.5h3V5M10.5 19v2.5h3V19M5 10.5H2.5v3H5M19 10.5h2.5v3H19', d: 'M4 18a9 9 0 1 1 16 0M12 14l4-5', b: 'M3 8h15v9H3ZM21 11v3M6 11v3M10 11v3', z: 'M13 2L5 14h6l-1 8 8-12h-6Z', f: 'M5 21V4h9v17M3 21h13M14 10h3v7a2 2 0 0 0 4 0V8l-3-3M7.5 8h4', g: 'M12 3v18M3 12h18M12 6a6 6 0 1 0 .01 0Z', w: 'M12 3a9 9 0 1 0 .01 0ZM12 8a4 4 0 1 0 .01 0Z', n: 'M9 18V5l10-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' };
const FONTS = { phev_cluster: [
    // the 330e themes: name, file, px, characters
    ['e_hero', SEMI, 190, DIG + '-+PRNDSM'],
    ['e_mid', SEMI, 150, DIG + '-PRNDSM%'],
    ['e_big', SEMI, 60, DIG + '-+., %:hkKwWmi'],
    ['e_num', SEMI, 108, GEAR], ['e_sub', SEMI, 62, GEAR],                    // the large map's gauges
    ['e_val', SEMI, 42, DIG + '-+., %:\u00b0' + 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    ['e_title', SEMI, 36, LATIN],
    ['e_lab', MED, 28, LATIN],
    // condensed (the tiles, Shift lights, Track), round light and round bold (Outfit), seven segments
    ['k_hero', KB, 180, GEAR], ['k_big', KB, 112, GEAR + '.,%:'], ['k_num', KB, 84, GEAR + '.,%:>'], ['k_val', KB, 58, GEAR + '.,%:>'],
    ['k_sm', KB, 40, ALNUM], ['k_lab', KS, 28, LATIN], ['k_title', KB, 46, LATIN], ['t_icon', 'icons', 30, 'otacdbzfgwn'],
    ['o_hero', OUT, 200, GEAR + '%', 300], ['o_mid', OUT, 120, GEAR + '%', 300], ['o_val', OUT, 40, ALNUM, 500], ['o_lab', OUT, 27, LATIN, 400], ['o_title', OUT, 36, LATIN, 500],
    ['h_hero', OUT, 180, GEAR + '%', 700], ['h_mid', OUT, 120, GEAR + '%', 700], ['h_val', OUT, 40, ALNUM, 700],
    ['e_max', SEMI, 260, GEAR], ['o_max', OUT, 230, GEAR, 300], ['h_max', OUT, 250, GEAR, 700],      // Sport's big gear
    ['g_hero', SEG, 170, DIG + '-P'], ['g_mid', SEG, 130, DIG + '-P'],
], phev_hud: [
    ['e_mid', SEMI, 84, DIG + '-+PRNDSM%'],
    ['e_val', SEMI, 34, DIG + '-+., %:\u00b0' + 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    ['e_title', SEMI, 28, LATIN],
    ['e_lab', MED, 23, LATIN],
    ['k_mid', KB, 96, GEAR + '%'], ['o_mid', OUT, 84, GEAR + '%', 300], ['h_mid', OUT, 80, GEAR + '%', 700], ['g_mid', SEG, 76, DIG + '-P'],
    ['k_val', KB, 36, ALNUM], ['o_val', OUT, 31, ALNUM, 500], ['h_val', OUT, 31, ALNUM, 700], ['e_dig', SEMI, 30, DIG],
    ['k_max', KB, 168, GEAR], ['e_max', SEMI, 146, GEAR], ['o_max', OUT, 112, GEAR, 300], ['h_max', OUT, 110, GEAR, 700], ['g_max', SEG, 118, DIG + '-P'],
] };
// the center-screen page's words with accents (kit/runtime/fonts.js: latin.json, latinb.json, the kit's own format)
const PAGE = LATIN + '\u2013\u2014\u2026';
FONTS.kit = [18, 24, 32, 44].map((s) => ['latin@' + s, SMED, s, PAGE]).concat([24, 32, 44, 64].map((s) => ['latinb@' + s, SEMI, s, PAGE]));

/* runs in the page */
async function bakeAll(specs, files, icons) {
    const out = {}, PAD = 2, W = 1024;
    for (const f of Object.keys(files)) { const face = new FontFace('F' + f.replace(/\W/g, ''), 'url(data:font/ttf;base64,' + files[f] + ')', /wght/.test(f) ? { weight: '100 900' } : {}); await face.load(); document.fonts.add(face); }
    for (const [name, file, size, chars, weight] of specs) {
        const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
        const set = () => { g.font = (weight || 400) + ' ' + size + 'px F' + file.replace(/\W/g, ''); g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fontKerning = 'none'; };
        set();
        const list = Array.from(new Set(chars.split(''))), m = {};
        const icon = file === 'icons', K = size / 24;
        list.forEach((c) => { if (icon) { m[c] = { l: 0, r: size, t: -size, b: 0, a: size }; return; } const t = g.measureText(c); m[c] = { l: Math.floor(-t.actualBoundingBoxLeft), r: Math.ceil(t.actualBoundingBoxRight), t: Math.floor(-t.actualBoundingBoxAscent), b: Math.ceil(t.actualBoundingBoxDescent), a: t.width }; });
        const ink = list.filter((c) => c !== ' '), top = Math.min(...ink.map((c) => m[c].t)), bottom = Math.max(...ink.map((c) => m[c].b));
        const H = bottom - top + 2 * PAD, tab = Math.max(0, ...list.filter((c) => c >= '0' && c <= '9').map((c) => m[c].a)), glyphs = {};
        let x = 0, y = 0;
        ink.forEach((c) => { const w = m[c].r - m[c].l + 2 * PAD; if (x + w > W) { x = 0; y += H; } m[c].x = x; m[c].y = y; m[c].w = w; x += w; });
        cv.width = W; cv.height = y + H; set();
        list.forEach((c) => {
            const k = m[c], dig = c >= '0' && c <= '9';
            if (c === ' ') { glyphs[c] = { x: 0, y: 0, w: 0, h: 0, ox: 0, advance: Math.round(k.a) }; return; }
            if (icon) {
                g.save(); g.translate(k.x + PAD, k.y + PAD); g.scale(K, K); g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(new Path2D(icons[c])); g.restore();
            } else g.fillText(c, k.x + PAD - k.l, k.y + PAD - top);
            glyphs[c] = { x: k.x, y: k.y, w: k.w, h: H, ox: Math.round(k.l - PAD + (dig ? (tab - k.a) / 2 : 0)), advance: Math.round(dig ? tab : k.a) };
        });
        const px = g.getImageData(0, 0, W, cv.height).data; let s = '';
        for (let i = 3; i < px.length; i += 4) s += String.fromCharCode(px[i]);
        out[name] = { source: file, size, cellHeight: H, baseline: PAD - top, glyphs, width: W, height: cv.height, alpha: btoa(s) };
    }
    const pre = document.createElement('pre'); pre.id = 'out'; pre.textContent = btoa(unescape(encodeURIComponent(JSON.stringify(out)))); document.body.appendChild(pre);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-'));
const only = process.argv.slice(2);
Object.keys(FONTS).forEach((app) => {
    if (only.length) FONTS[app] = FONTS[app].filter((f) => only.indexOf(f[0]) >= 0);
    if (!FONTS[app].length) return;
    const files = {};
    FONTS[app].forEach((f) => { if (f[1] !== 'icons') files[f[1]] = fs.readFileSync(path.join(__dirname, 'fonts-src', f[1])).toString('base64'); });
    const html = path.join(tmp, app + '.html');
    fs.writeFileSync(html, '<meta charset="utf-8"><body><script>(' + bakeAll + ')(' + JSON.stringify(FONTS[app]) + ',' + JSON.stringify(files) + ',' + JSON.stringify(ICONS) + ')</script>');
    const dom = String(execFileSync(CHROME, ['--headless=new', '--user-data-dir=' + path.join(tmp, 'p'), '--virtual-time-budget=20000', '--dump-dom', 'file://' + html], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 }));
    const hit = dom.match(/<pre id="out">([^<]+)</);
    if (!hit) throw new Error('Chrome gave no fonts for ' + app);
    const all = JSON.parse(Buffer.from(hit[1], 'base64').toString('utf8'));
    if (app === 'kit') {
        ['latin', 'latinb'].forEach((fam) => {
            const sizes = Object.keys(all).filter((n) => n.split('@')[0] === fam).map((n) => {
                const f = all[n], glyphs = {};
                Object.keys(f.glyphs).forEach((c) => { const g = f.glyphs[c]; glyphs[c.codePointAt(0)] = [g.x, g.y, g.w, g.h, g.ox, -f.baseline, g.advance]; });
                return { size: f.size, ascent: f.baseline, descent: f.cellHeight - f.baseline, atlasW: f.width, atlasH: f.height,
                    alpha: require('zlib').deflateSync(Buffer.from(f.alpha, 'base64'), { level: 9 }).toString('base64'), glyphs };
            });
            if (sizes.length) { fs.writeFileSync(path.join(__dirname, '..', 'kit', 'runtime', 'fonts', fam + '.json'), JSON.stringify({ family: fam, source: fam === 'latin' ? SMED : SEMI, sizes })); console.log(fam, sizes.length, 'sizes'); }
        });
        return;
    }
    Object.keys(all).forEach((n) => {
        fs.writeFileSync(path.join(__dirname, '..', 'apps', 'phev_cluster', app === 'phev_hud' ? 'windshield' : 'hud', 'fonts', n + '.json'), JSON.stringify(all[n]));
        console.log(n, all[n].size + 'px', 'cell', all[n].cellHeight, 'baseline', all[n].baseline, Object.keys(all[n].glyphs).length, 'glyphs');
    });
});
