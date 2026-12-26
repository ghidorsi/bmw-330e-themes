'use strict';
/**
 * glide.js - needles and bars that the cluster-render service moves by itself, on every picture of the display.
 *
 * Without it each new value is set as it comes, so a needle steps as often as this app sends. With it a new value goes out at
 * most every EVERY_MS as a short curve (the service's "animate" op) from where the needle is, at the speed it has, to the new
 * value; nothing is sent while the display draws the pictures in between. The needle never passes a value it was sent, and
 * comes to rest by itself. The cost is a delay: it arrives about RUN_MS after the value was sent. The setting "smoothGauges"
 * turns it off; an older service (before 0.8.9) kept every finished animation in memory, so there it is never used (hud.js _glides).
 */
const EVERY_MS = 45, RUN_MS = 100, STEPS = 4;
const round = (v) => Math.round(v * 10000) / 10000;

/** The curve c (one number of it) at u, 0..1: from a to b, leaving at da and arriving at db (per run). */
const at = (a, b, da, db, u) => { const v = u * u, w = v * u; return a + (b - a) * (3 * v - 2 * w) + da * (w - 2 * v + u) + db * (w - v); };
const speed = (a, b, da, db, u) => (b - a) * 6 * (u - u * u) + da * (3 * u * u - 4 * u + 1) + db * (3 * u * u - 2 * u);

/** Where the values of g are at `now`: [value, speed per ms] each. */
function place(g, now) {
    const u = g.ms ? (now - g.t) / g.ms : 1;
    return g.b.map((b, i) => (u >= 1 ? [b, 0] : [at(g.a[i], b, g.da[i], g.db[i], u), speed(g.a[i], b, g.da[i], g.db[i], u) / g.ms]));
}

/**
 * Moves uniform `name` (1, 3 or 4 numbers) of widget x to `vals`. eps: a smaller change is not worth sending; one for all or a list,
 * where 0 is a number that never glides (a flag, a place): when it changes the whole goes there at once. jump: go there at once.
 */
function to(x, name, vals, now, eps, jump) {
    const all = x.glides || (x.glides = {}), g = all[name];
    const send = (keys, n) => x.c.animate(x.ref, { property: 'uniform', name, keys, anim: n });
    if (!g) {
        x.c.uniform(x.ref, name, vals);
        all[name] = { a: vals, b: vals, da: [], db: [], t: now, ms: 0, anim: 0, at: now, moving: false };
        return;
    }
    const E = (i) => (Array.isArray(eps) ? eps[i] : eps);
    if (Array.isArray(eps) && vals.some((v, i) => !eps[i] && v !== g.b[i])) jump = true;
    const same = vals.every((v, i) => Math.abs(v - g.b[i]) < E(i) || v === g.b[i]);
    if (jump) {
        if (vals.every((v, i) => v === g.b[i])) return;
        x.c.uniform(x.ref, name, vals);
        if (g.anim) g.anim = send([[0].concat(vals.map(round))], g.anim);       // the animation holds over what is set
        Object.assign(g, { a: vals, b: vals, ms: 0, t: now, at: now, moving: false });
        return;
    }
    if (now - g.at < EVERY_MS) return;
    // the same value again: once more, to arrive at rest, then nothing until it changes
    if (same && !g.moving) return;
    // as long as the last wait and a half, so the needle is still on its way when the next value comes
    const p = place(g, now), gap = now - g.at, since = Math.max(EVERY_MS, Math.min(400, gap)), run = gap < 140 ? Math.max(RUN_MS, Math.round(gap * 1.5)) : RUN_MS, da = [], db = [];
    vals.forEach((b, i) => {
        const way = b - p[i][0], end = same ? 0 : (b - g.b[i]) / since * run;
        const lim = (s) => (s * way > 0 ? Math.sign(way) * Math.min(Math.abs(s), 3 * Math.abs(way)) : 0);        // never past the value
        da.push(lim(p[i][1] * run)); db.push(Math.abs(end) > Math.abs(way) ? lim(way) : lim(end));
    });
    const c = { a: p.map((v) => v[0]), b: vals, da, db }, keys = [];
    for (let k = 0; k <= STEPS; k++) keys.push([Math.round(run * k / STEPS)].concat(vals.map((b, i) => round(at(c.a[i], b, da[i], db[i], k / STEPS)))));
    Object.assign(g, c, { t: now, ms: run, at: now, moving: !same, anim: send(keys, g.anim) });
}

module.exports = { to, EVERY_MS };
