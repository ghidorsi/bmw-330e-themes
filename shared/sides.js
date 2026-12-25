'use strict';
/**
 * sides.js - one app, two displays: the instrument cluster and the windshield HUD, each drawn by its own HudApp (hud.js).
 *
 *   const { cluster, hud } = sides.contexts(ctx);
 *
 * Each gets a ctx of its own with the settings it knows. The HUD's own layout choices are saved as "h_<key>" (h_hudLayout,
 * h_byMode, h_inSport ...); every other setting is shared, so units, redline, car or language are set once.
 * "hudShows" says where the HUD's layout comes from: "follow" (the default: the one that goes with the cluster's theme, in
 * every drive mode), "own" (the h_ settings) or "off" (BMW's own HUD). Picking a layout for the HUD turns follow into own,
 * starting from what it showed. Plain Node 8 (the car's 8.16.2).
 */
const OWN = ['hudLayout', 'byMode', 'inComfort', 'inHybrid', 'inElectric', 'inBattery', 'inSport', 'inSportPlus', 'inEco', 'inCharge'];
const HUD_ONLY = ['hudShows', 'hudTheme', 'dayTheme', 'hudX', 'hudY', 'hudScale', 'showClock', 'showOil', 'showCoolant', 'navDirections'];
const CLUSTER_ONLY = ['keepStrip', 'mapInTheme', 'cameraNotch', 'nightDim', 'badge', 'badgeBMW'];
// the HUD layout of a cluster theme that has none of its own name
const PAIR = { tiles_map: 'tiles', tiles_full: 'tiles', tiles_song: 'tiles', gt3: 'redline', m: 'track', drag: 'shiftonly', rally: 'sport', retro80s: 'retro', dyno: 'boost', ribbon: 'sport', mapcal: 'off', grid: 'off' };

class ClusterSettings {
    constructor(s) { this.s = s; this.schema = (s.schema || []).filter((x) => this._mine(x.key)); }
    _mine(k) { return k.slice(0, 2) !== 'h_' && HUD_ONLY.indexOf(k) < 0; }
    item(k) { return this._mine(k) ? this.s.item(k) : undefined; }
    get(k) { return this.s.get(k); }
    set(k, v) { this.s.set(k, v); }
    onChange(fn) { this.s.onChange((k, v) => { if (this._mine(k)) fn(k, v); }); }
}

class HudSettings {
    constructor(s) { this.s = s; }
    _key(k) { return OWN.indexOf(k) >= 0 ? 'h_' + k : k; }
    shows() { return this.s.get('hudShows') || 'follow'; }
    item(k) {
        if (CLUSTER_ONLY.indexOf(k) >= 0) return undefined;
        const it = this.s.item(this._key(k));
        return it && it.key !== k ? Object.assign({}, it, { key: k }) : it;
    }
    /** The HUD layout for the cluster's choice `v` of setting k. */
    _paired(k, v) {
        if (v === 'same') return v;
        const w = PAIR[v] || v, it = this.s.item('h_hudLayout');
        return !it || w === 'off' || (it.options || []).some((o) => o[0] === w) ? w : 'e330';
    }
    get(k) {
        if (OWN.indexOf(k) < 0) return this.s.get(k);
        const m = this.shows();
        if (m === 'own') return this.s.get('h_' + k);
        if (k === 'byMode') return m === 'follow' && this.s.get(k) === true;
        return m === 'off' ? 'off' : this._paired(k, this.s.get(k));
    }
    set(k, v) {
        if (OWN.indexOf(k) < 0) { this.s.set(k, v); return; }
        if (this.shows() !== 'own') {
            const now = OWN.map((x) => [x, this.shows() === 'off' && x !== k ? this.s.get('h_' + x) : this.get(x)]);
            now.forEach((p) => { if (p[1] !== undefined && this.s.get('h_' + p[0]) !== p[1]) this.s.set('h_' + p[0], p[1]); });
            this.s.set('hudShows', 'own');
        }
        this.s.set('h_' + k, v);
    }
    onChange(fn) {
        this.s.onChange((k, v) => {
            if (k === 'hudShows') fn('hudLayout', this.get('hudLayout'));
            else if (k.slice(0, 2) === 'h_') { if (this.shows() === 'own') fn(k.slice(2), v); } else if (OWN.indexOf(k) >= 0) { if (this.shows() === 'follow') fn(k, this.get(k)); } else if (CLUSTER_ONLY.indexOf(k) < 0) fn(k, v);
        });
    }
}

/** ctx as one display's engine and page see it: own settings, own config and connection name. */
function contexts(ctx) {
    const side = (id, config, settings) => {
        const c = Object.create(ctx);
        Object.defineProperty(c, 'settings', { value: settings });
        Object.defineProperty(c, 'spec', { value: Object.assign({}, ctx.spec, { id, config }) });
        return c;
    };
    const conf = ctx.spec.config;
    return {
        cluster: side(ctx.spec.id, conf, new ClusterSettings(ctx.settings)),
        hud: side(ctx.spec.id + '_hud', Object.assign({}, conf, { target: 'hud', statusName: 'HUD', waze: null }), new HudSettings(ctx.settings)),
    };
}

module.exports = { contexts, OWN, HUD_ONLY, CLUSTER_ONLY, PAIR };
