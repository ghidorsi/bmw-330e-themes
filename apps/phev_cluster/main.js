'use strict';
/**
 * PHEV Cluster + HUD: redraws the iDrive 7 instrument cluster (the 1920x720 "panel" target) and the windshield HUD (800x480)
 * through cluster-render. One app and one set of settings: the car is read once, and the HUD goes with the cluster's theme
 * unless the driver gives it a layout of its own (shared/sides.js).
 *
 * The center screen is the app's own page (shared/page.js, a canvas screen): the themes with their
 * pictures, which drive mode shows which, and the settings. Each choice is saved in the app's data/settings.json
 * by the kit; the shared engine (hud.js) listens and redraws at once. It keeps running after the page is
 * closed (OAP apps stay up in the background), so the page is only needed for changes. The kit's own
 * settings list stays one tap away (the bar's All settings).
 */
const mgu = require('./kit/mgu');
const HudApp = require('./hud');
const Page = require('./page');
const sides = require('./sides');

/** Both engines, started once: by background() when the car starts the app (app.json "autostart", issue #16), or by
 * start() when it was opened first. A display that fails draws nothing, but the app and the other display stay up (an exit
 * here would count as a crash on the car); null when neither runs. */
function startAll(ctx) {
    const c = sides.contexts(ctx), out = { contexts: c, cluster: null, hud: null };
    const run = (name, make) => {
        try {
            const h = make();
            h.start();
            process.on('exit', () => { try { h.stop(); } catch (e) { /* exiting anyway */ } });
            out[name] = h;
        } catch (e) { ctx.log.error(name + ' failed to start: ' + (e && e.stack || e)); }
    };
    run('cluster', () => new HudApp(c.cluster));
    run('hud', () => new HudApp(c.hud, out.cluster));
    return out.cluster || out.hud ? out : null;
}

mgu.run({
    background(bg) {
        // "Start with the car" off: nothing drawn until the app is opened (start() then starts the engines)
        if (bg.settings.get('autoStart') === false) { bg.log.info('Start with the car is off: waiting to be opened'); return null; }
        return startAll(bg);
    },
    start(ctx) {
        const app = ctx.background || startAll(ctx);
        if (!app) return;
        const own = sides.contexts(ctx), list = [];
        if (app.cluster) list.push([own.cluster, app.cluster, {
                what: 'cluster',
                look: { name: 'Themes', tags: { e330: 'híbrido plug-in', bigmap: 'mapa na tela toda', tiles: 'blocos · tendência', tiles_map: 'blocos · mapa', tiles_full: '12 blocos', tiles_song: 'blocos · música', twin: 'ponteiros · mapa', shift: 'arco de luzes', horizon: 'linha · mapa', trip: 'mapa · autonomia', circuit: 'marcha · luzes', flow: 'fluxo de energia', music: 'capa · música', night: 'vermelho noturno', eighties: 'digital', blades: 'lâminas · mapa', vinyl: 'disco', road: 'estrada', tape: 'fita', eclipse: 'mapa redondo', mycar: 'carro · pneus', calm: 'só o necessário', gt3: 'race dash', m: 'M8 style', mview: 'M3 / M5 look', vector: 'music panel', sport: 'Live Cockpit', minimal: 'just the speed', track: 'tyres + temps', drag: '0-60 timer', rally: 'rev arc · G-meter', retro80s: '80s digital', cruise: 'calm · trip', dyno: 'safety tiles', ribbon: 'calm' } },
                tabs: ['look', 'readouts', 'badge', 'map', 'alerts', 'gmeter', 'settings'],
                settings: ['language', 'carKind', 'powerShow', 'fullPower', 'powerForget', 'evRangeFull', 'units', 'tempUnits', 'pressureUnits', 'powerUnits', 'clock', 'timeZone', 'tankLitres', 'redline', 'shiftBefore', 'coldGuard', 'showBoost', 'smoothGauges', 'nightDim', 'cameraNotch', 'keepStrip', 'autoStart', 'demo'],
                // the drive mode check's candidates this app's app.json listens to (issue #8; shared/hud.js modeDiagLines)
                modeCheck: ['HMI', 'MDrive', 'Engine', 'Sport2'],
        }]);
        if (app.hud) list.push([own.hud, app.hud, {
                what: 'HUD',
                look: { name: 'Layouts', tags: { e330: 'híbrido plug-in', bigmap: 'ponteiro de luz', tiles: 'blocos', twin: 'ponteiro', shift: 'arco de luzes', horizon: 'linha', trip: 'meio arco', circuit: 'marcha · luzes', flow: 'fluxo de energia', music: 'capa · música', night: 'vermelho noturno', calm: 'só o número', eighties: 'digital', blades: 'lâminas', vinyl: 'disco', road: 'estrada', tape: 'fita', eclipse: 'anel de luz', mycar: 'carro', daily: 'gear · clock · oil', sport: 'rev bar · temps · boost', redline: 'shift lights · shift score', minimal: 'round BMW speed', shiftonly: 'lights · gear', boost: 'boost · peak', warmup: 'oil · coolant · intake', track: 'lights · G-meter', cruise: 'range · trip', retro: 'amber digital', mview: 'rev band · km/h', vector: 'lights · now playing' } },
                tabs: ['look', 'readouts', 'position', 'colours', 'alerts', 'gmeter', 'settings'],
                settings: ['language', 'carKind', 'powerShow', 'fullPower', 'powerForget', 'evRangeFull', 'units', 'clock', 'timeZone', 'tankLitres', 'redline', 'shiftBefore', 'coldGuard', 'showClock', 'showOil', 'showCoolant', 'showBoost', 'smoothGauges', 'autoStart', 'demo'],
                // the drive mode check's candidates this app's app.json listens to (issue #8; shared/hud.js modeDiagLines)
                modeCheck: ['HMI', 'MDrive', 'Sport2'],
        }]);
        new Page(ctx, list).start();
    },
});
