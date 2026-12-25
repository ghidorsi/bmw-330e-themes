#!/usr/bin/env node
'use strict';
/**
 * previews_chrome.js - tools/previews.py for a Mac without Pillow: the theme pictures of the settings page, shot and scaled in
 * headless Chrome. The app's bench must be running (BENCH_PORT=8078 node bench/server.js phev_cluster):
 *   node tools/previews_chrome.js <cluster|hud> <port> <layout> ...
 * Writes apps/phev_cluster/<hud|windshield>/previews/<layout>.json. Changes the bench's settings (not the app's). Needs Node 22 or later.
 */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const [app, port, ...names] = process.argv.slice(2);
const panel = app === 'cluster', H_ = panel ? '' : 'h_';
const W = panel ? 1920 : 800, H = panel ? 720 : 480;
// name: [crop x, y, w, h, picture w, h] (as tools/previews.py)
const PICS = panel ? { big: [0, 0, 1920, 720, 888, 333], small: [0, 0, 1920, 720, 280, 105] }
    : { big: [90, 47, 620, 386, 560, 349], small: [90, 47, 620, 386, 300, 187], full: [0, 0, 800, 480, 840, 504] };
const VALUES = { rpm: 2300, speed: 96, gear: 6, oil: 94, coolant: 88, boost: 0.4, torque: 180, fuelL: 26, range: 520, ambient: 24, tyreP: 2.4, tyreT: 30,
    hvKw: 14, hvSoc: 54, mediaTitle: 'Nome da música', mediaArtist: 'Artista', mediaElapsed: 95, mediaTotal: 380 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (u, b) => fetch(`http://localhost:${port}/${u}`, { method: 'POST', body: JSON.stringify(b) });

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'previews-')), cdp = 9500 + Number(port) % 1000;
    const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--hide-scrollbars', '--remote-debugging-port=' + cdp, '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
    try {
        let tab = null;
        for (let i = 0; i < 60 && !tab; i++) { await wait(150); try { tab = (await (await fetch(`http://127.0.0.1:${cdp}/json`)).json()).find((t) => t.type === 'page'); } catch (e) { /* not up yet */ } }
        const ws = new WebSocket(tab.webSocketDebuggerUrl), pending = {};
        let id = 0;
        await new Promise((r) => { ws.onopen = r; });
        ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) pending[d.id](d.result || d); };
        const call = (method, params) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params: params || {} })); });
        await call('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
        await post('setting', { key: 'demo', value: 'auto' });
        await post('setting', { key: H_ + 'byMode', value: false });
        await post('setting', panel ? { key: 'nightDim', value: 'off' } : { key: 'hudShows', value: 'own' });
        await post('drive', { value: 17 });
        await post('signals', { mode: 'manual', values: VALUES });
        for (const n of names) {
            await post('setting', { key: H_ + 'hudLayout', value: n });
            await wait(2600);
            await call('Page.navigate', { url: `http://localhost:${port}/?only=1&backdrop=0&clean=1&car=0&view=${panel ? 'panel' : 'hud'}` });
            await wait(3200);
            const png = (await call('Page.captureScreenshot', { format: 'png' })).data, out = {};
            await call('Page.navigate', { url: 'about:blank' });
            await wait(200);
            for (const k of Object.keys(PICS)) {
                const c = PICS[k];
                const r = await call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
                    const i = new Image(); i.src = 'data:image/png;base64,${png}'; await i.decode();
                    const c = document.createElement('canvas'); c.width = ${c[4]}; c.height = ${c[5]};
                    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillRect(0, 0, c.width, c.height);
                    g.drawImage(i, ${c.slice(0, 4).join(', ')}, 0, 0, c.width, c.height);
                    const d = g.getImageData(0, 0, c.width, c.height).data; let s = '';
                    for (let n = 0; n < d.length; n += 32768) s += String.fromCharCode.apply(null, d.subarray(n, n + 32768));
                    return btoa(s); })()` });
                out[k] = { w: c[4], h: c[5], z: zlib.deflateSync(Buffer.from(r.result.value, 'base64'), { level: 9 }).toString('base64') };
            }
            fs.writeFileSync(path.join(__dirname, '..', 'apps', 'phev_cluster', panel ? 'hud' : 'windshield', 'previews', n + '.json'), JSON.stringify(out));
            console.log(n + ' ' + Math.round(JSON.stringify(out).length / 1024) + ' KB');
        }
        ws.close();
    } finally { chrome.kill(); }
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
