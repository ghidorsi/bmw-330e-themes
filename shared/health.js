'use strict';
/**
 * health.js - how the app has been doing on the car: what the page's Settings tab shows under "Diagnostics" (page.js), to be
 * photographed after a drive. Counted in memory only: nothing is stored or sent, and a restart starts it over.
 *
 *   minutes   the last KEEP minutes, newest first: { at, glide (smooth gauges on: fewer updates are meant), cluster, hud (updates/s), busy (% of the time on the cluster's updates),
 *             cpu (% of one processor core, the whole app), mb, kbs (sent to cluster-render, KB/s), kmh (the highest speed) }
 *   reads     what the app asks the car's units for: { ok, miss, at, gap (the longest wait after a miss, ms), why }
 *   cover     the song's cover: { from, bytes, ms (to draw it), wait (after the song's title, ms), error }
 */
const KEEP = 12;
const READS = [['power', 'Battery power'], ['charge', 'Battery charge'], ['boost', 'Boost'], ['pedal', 'Pedal'], ['fuel', 'Fuel'], ['intake', 'Intake air']];

class Health {
    constructor() { this.born = Date.now(); this.minutes = []; this.reads = {}; this.cover = null; this.top = 0; this.hud = null; this.bytes = 0; }

    /** One question answered (ok) or not; why: what the link said. */
    read(name, ok, why) {
        const now = Date.now(), r = this.reads[name] || (this.reads[name] = { ok: 0, miss: 0, at: 0, gap: 0, why: '', out: false });
        if (ok) {
            if (r.out && r.at) r.gap = Math.max(r.gap, now - r.at);
            r.ok++; r.at = now; r.out = false;
        } else { r.miss++; r.out = true; if (why) r.why = String(why); }
    }
    speed(v) { if (typeof v === 'number' && v > this.top) this.top = v; }
    /** The cluster's figures of a minute; the HUD's were kept in `hud`. sent: bytes written to cluster-render so far, both displays. */
    minute(m, sent, seconds) {
        m.at = Date.now(); m.hud = this.hud; m.kmh = Math.round(this.top);
        m.kbs = Math.round(Math.max(0, sent >= this.bytes ? sent - this.bytes : sent) / 1024 / seconds);
        this.bytes = sent; this.top = 0; this.hud = null;
        this.minutes.unshift(m); this.minutes.length = Math.min(this.minutes.length, KEEP);
    }
}
Health.READS = READS;
module.exports = Health;
