'use strict';
/**
 * pieces.js - the building blocks of the plug-in hybrid themes (tools/gen_themes.py makes their layouts). Each piece is one
 * cluster-render effect layer: a shader, create() (what stays) and values() (what moves, sent only when it changes).
 * hud.js draws any widget whose type is here. Positions in a widget are target px; roles are theme colours.
 *
 *   p_bars   up to 4 bars on one line: "bars": [{ x, w, signal | slot, min, max, color, limit }], "h" px "bar" thick; "seg":
 *            [slot px, gap px] cuts them in blocks; a bar whose min is below 0 grows from its zero mark. limit: 'redline',
 *            or the slot's own warning limit: a red tick, and the bar turns red past it
 *   p_dial   a round gauge: "center", "r", "start" / "sweep" (degrees clockwise from 12; negative sweep: anticlockwise), "band"
 *            (a lit ring, 0 none), "seg" (blocks), "major" / "minor" ticks, "needle", "red" (true: from the redline), "face"
 *   p_vinyl  a record turning with the speed; "center", "r", "label" radius, "note"
 *   p_glow   light behind a round window: "center", "r", "reach"; brighter with more power
 *   p_blade  a curved blade of slats: "side" left | right, "bulge", "thick"
 *   p_road   a road whose dashes run with the speed; its edges fill (left: electric, right: "signal"); "apex", "base", "car"
 *   p_tape   a number tape sliding past a mark: "step", "sub", "px" per step, "div", "font" (digits), "mark" x
 *   p_car    the car from above: battery level, electric motor and engine light up while they work
 *   p_flow   battery - wheels - engine, the links lit while power runs through them
 *   p_curve  1980s columns under a curve
 *   p_spark  trend lines (the last 64 s) of up to 4 readout slots side by side: "cells": [{ x, w, slot }]
 *   p_gauge  a factory-style round gauge: a dark glass plate with a rim and a shadow ("plate": false on the HUD), light trailing
 *            behind a short needle, the readings on its "hub" (radius). "scales": up to 3 [from deg, to deg, major steps, minor steps
 *            each, "ev" (a hybrid only)]; "zones": up to 3 thin bands [from deg, to deg, role, "ev" (a hybrid only)]; "zero" deg: where the light starts (left of it the light is the charging green);
 *            "shift": true: a green band at the shift point and a red one from the redline (of a scale from start to start + sweep)
 *   p_shade  darkens a map's edges so what is written there reads: "top" / "bottom" px of fade, "side" [x0, x1] fades to the
 *            background to the right, "left" [x0, x1] to the left of it, "dark" [x, y, w, h] a soft dark patch, "glow" [x, y, r, reach] light round a gauge, brighter with the revs
 * "showWhen" ("!mapUp", "media") and "navHide" work as on texts. Plain Node 8 (the car's 8.16.2).
 */
const glide = require('./glide');
const isNum = (v) => typeof v === 'number' && isFinite(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const q = (v, n) => Math.round(v * n) / n;
/** The same for a value that glides (glide.js): as it is then, in steps of 1/n when each step is sent. */
const fine = (h, v, n) => (h._glides() ? v : q(v, n));
const NOTE = `
float note(vec2 n) {
    vec2 e1 = (n - vec2(-15.0, 21.0)) / vec2(11.0, 8.5), e2 = (n - vec2(17.0, 15.0)) / vec2(11.0, 8.5);
    float m = min((length(e1) - 1.0) * 8.5, (length(e2) - 1.0) * 8.5);
    m = min(m, max(abs(n.x + 6.5) - 2.5, max(-23.0 - n.y, n.y - 21.0)));
    m = min(m, max(abs(n.x - 25.5) - 2.5, max(-29.0 - n.y, n.y - 15.0)));
    float b = n.y - (-23.0 - (n.x + 9.0) * 6.0 / 32.0);
    return min(m, max(max(-9.0 - n.x, n.x - 28.0), max(-b, b - 11.0)));
}`;
// "eBOOST" as strokes: signed distance, the capitals 1 high, p from the word's middle (x right, y down)
const WORD = `
float wbox(vec2 p, vec2 h, float r) { vec2 k = abs(p) - h + r; return abs(length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - r); }
float eboost(vec2 p) {
    float e = wbox(p - vec2(-1.62, 0.14), vec2(0.19, 0.28), 0.17);
    e = max(e, 0.075 - max(-1.6 - p.x, abs(p.y - 0.25) - 0.03));
    e = min(e, max(abs(p.y - 0.13), abs(p.x + 1.62) - 0.19));
    vec2 b = p - vec2(-0.98, 0.0);
    e = min(e, min(wbox(b - vec2(0.0, -0.21), vec2(0.21, 0.21), 0.1), wbox(b - vec2(0.0, 0.21), vec2(0.21, 0.21), 0.1)));
    e = min(e, max(abs(b.x + 0.21), abs(b.y) - 0.42));
    e = min(e, wbox(vec2(abs(p.x - 0.02) - 0.32, p.y), vec2(0.21, 0.42), 0.18));
    vec2 s = p - vec2(1.0, 0.0);
    s *= s.y > 0.0 ? 1.0 : -1.0;                                             // the S is the same upside down
    float S = max(wbox(s - vec2(0.0, 0.21), vec2(0.2, 0.21), 0.17), 0.075 - max(s.x + 0.02, abs(s.y - 0.16) - 0.06));
    e = min(e, S);
    vec2 t = p - vec2(1.6, 0.0);
    return min(e, min(max(abs(t.y + 0.42), abs(t.x) - 0.25), max(abs(t.x), abs(t.y) - 0.42))) - 0.075;
}`;
const HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
uniform vec2 u_size;
uniform float u_vis;
float cov(float d) { return clamp(0.5 - d, 0.0, 1.0); }
float box(vec2 p, vec2 c, vec2 h, float r) { vec2 k = abs(p - c) - h + r; return length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - r; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
void over(inout vec4 o, vec3 c, float a) { float t = a + o.a * (1.0 - a); if (t > 0.0) o = vec4((c * a + o.rgb * o.a * (1.0 - a)) / t, t); }
`;
const TAIL = '\nvoid main() { vec4 o = vec4(0.0); paint(v_uv * u_size, o); gl_FragColor = vec4(o.rgb, o.a * u_vis); }\n';
const fs = (body) => HEAD + body + TAIL;

const rgb = (c) => c.slice(0, 3).map((v) => v / 255);
const rgba = (c) => rgb(c).concat([(c.length > 3 ? c[3] : 255) / 255]);
const col = (h, w, k, d) => h.pieceColor(w[k] || d);

/** A gauge's value 0..1 (null: no reading) from "signal" "min" "max". */
function frac(h, w) {
    const r = w.signal ? h._raw(w.signal === 'totKw' ? 'totKwBar' : w.signal) : null, m = range(h, w);
    return isNum(r) ? clamp((r - m[0]) / (m[1] - m[0]), 0, 1) : null;
}
function range(h, w) { return [w.min || 0, w.max === 'rpm' ? h._barMax() : w.max === 'speed' ? (h.setting('units') === 'us' ? 160 * 1.609344 : 240) : w.max]; }

const P = {};
P.p_bars = {
    fs: fs(`
uniform vec4 u_b0; uniform vec4 u_b1; uniform vec4 u_b2; uniform vec4 u_b3;
uniform vec4 u_val; uniform vec4 u_l;
uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3;
uniform vec4 u_track; uniform vec4 u_g; uniform vec3 u_red; uniform vec3 u_mark;
void bar(vec2 p, vec4 b, float v, float l, vec3 c, inout vec4 o) {
    float x = p.x - b.x;
    if (b.y <= 0.0 || x < -4.0 || x > b.y + 4.0) return;
    float a = cov(box(vec2(x, p.y), vec2(b.y, u_size.y) * 0.5, vec2(b.y, u_g.x) * 0.5, u_g.w));
    if (u_g.y > 0.0) a *= cov(mod(x, u_g.y) - (u_g.y - u_g.z));
    over(o, u_track.rgb, a * u_track.a);
    if (v >= 0.0) over(o, l >= 0.0 && v > l ? u_red : c, a * cov(max(min(v, b.z) * b.y - x, x - max(v, b.z) * b.y)) * step(0.001, abs(v - b.z)));
    if (l >= 0.0) over(o, u_red, cov(abs(x - l * b.y) - 2.0));
    if (b.z > 0.0) over(o, u_mark, cov(abs(x - b.z * b.y) - 1.5));
}
void paint(vec2 p, inout vec4 o) {
    bar(p, u_b0, u_val.x, u_l.x, u_c0, o); bar(p, u_b1, u_val.y, u_l.y, u_c1, o);
    bar(p, u_b2, u_val.z, u_l.z, u_c2, o); bar(p, u_b3, u_val.w, u_l.w, u_c3, o);
}`),
    create(w, h) {
        const u = { u_track: rgba(col(h, w, 'trackColor', 'track')), u_g: [w.bar || 12, w.seg ? w.seg[0] : 0, w.seg ? w.seg[1] : 0, w.seg ? 0 : (w.bar || 12) / 2],
            u_red: rgb(h.pieceColor('hot')), u_mark: rgb(h.pieceColor('fg')) };
        for (let i = 0; i < 4; i++) { const b = w.bars[i]; u['u_c' + i] = rgb(h.pieceColor(b ? b.color || 'fg' : 'fg')); }
        return u;
    },
    values(w, h) {
        const v = [], l = [], u = {};
        for (let i = 0; i < 4; i++) {
            const b = w.bars[i], r = b ? h.pieceBar(b) : null;
            v.push(r && isNum(r.v) ? (h._glides() ? r.v : q(r.v, Math.max(200, Math.round(b.w / 2)))) : -1); l.push(r && isNum(r.limit) ? r.limit : -1);
            u['u_b' + i] = b ? [b.x - w.x, b.w, r.zero, 0] : [0, 0, 0, 0];
        }
        u.u_val = v; u.u_l = l;
        return u;
    },
};

P.p_dial = {
    fs: fs(`
uniform vec4 u_geo; uniform vec4 u_ang; uniform vec4 u_n; uniform vec3 u_val;
uniform vec4 u_face; uniform vec4 u_track; uniform vec3 u_rim; uniform vec3 u_tick; uniform vec3 u_lit; uniform vec3 u_red; uniform vec3 u_nd;
float dir(float s) { return s < 0.0 ? -1.0 : 1.0; }
void paint(vec2 p, inout vec4 o) {
    vec2 d = p - u_geo.xy;
    float r = length(d), sw = abs(u_ang.y), s = dir(u_ang.y), gap = (360.0 - sw) * 0.5;
    float a = mod(s * (degrees(atan(d.x, -d.y)) - u_ang.x) + gap, 360.0) - gap, k = radians(1.0) * r;
    if (u_face.a > 0.0) { over(o, u_face.rgb, u_face.a * cov(r - u_geo.z)); over(o, u_rim, cov(abs(r - u_geo.z + 1.5) - 1.5)); }
    float edge = max(-a, a - sw) * k;
    if (u_geo.w > 0.0) {
        float al = cov(abs(r - u_geo.z + u_geo.w * 0.5) - u_geo.w * 0.5) * cov(edge);
        if (u_n.z > 0.0) { float sl = sw / u_n.z; al *= cov((abs(mod(a, sl) - sl * 0.5) - sl * 0.5) * k + 3.0); }
        float v = u_val.x * sw, z = u_ang.w * sw, on = u_val.y * step(min(v, z), a) * step(a, max(v, z));
        over(o, u_track.rgb, al * u_track.a);
        over(o, u_ang.z <= 1.0 && a > u_ang.z * sw ? u_red : u_lit, al * on);
    }
    float ri = u_geo.z - u_geo.w - 10.0;
    if (u_n.x > 0.0 && r > ri - 40.0 && r < ri + 1.0) {
        float M = sw / u_n.x, m = M / u_n.y, am = abs(a - floor(a / M + 0.5) * M) * k, an = abs(a - floor(a / m + 0.5) * m) * k;
        float in0 = step(-0.5, a) * step(a, sw + 0.5);
        vec3 c = u_ang.z <= 1.0 && a > u_ang.z * sw - 0.5 ? u_red : u_tick;
        over(o, c, in0 * max(cov(am - 2.5) * cov(ri - 26.0 - r), cov(an - 1.2) * cov(ri - 13.0 - r) * 0.8) * cov(r - ri));
    }
    if (u_n.w > 0.0 && u_val.y > 0.5) {
        float n = radians(u_ang.x + s * u_val.x * sw), y = dot(d, vec2(sin(n), -cos(n))), x = abs(dot(d, vec2(cos(n), sin(n))));
        over(o, u_nd, cov(max(x - mix(5.0, 2.5, clamp((y - u_n.w) / (ri - u_n.w), 0.0, 1.0)), max(u_n.w - y, y - ri + 8.0))));
    }
}`),
    create(w, h) {
        const face = w.face ? h.pieceColor(w.face) : [0, 0, 0, 0], m = range(h, w);
        return { u_geo: [w.center[0] - w.x, w.center[1] - w.y, w.r, w.band || 0], u_n: [w.major || 0, w.minor || 1, w.seg || 0, w.needle || 0],
            u_ang: [w.start, w.sweep, w.red ? h.setting('redline') / m[1] : 2, m[0] < 0 ? -m[0] / (m[1] - m[0]) : 0],
            u_face: rgba(face), u_track: rgba(col(h, w, 'trackColor', 'track')), u_rim: rgb(col(h, w, 'rim', 'line')), u_tick: rgb(col(h, w, 'tick', 'fg')),
            u_lit: rgb(col(h, w, 'color', 'fg')), u_red: rgb(h.pieceColor('hot')), u_nd: rgb(col(h, w, 'needleColor', 'fg')) };
    },
    values(w, h) { const v = frac(h, w); return { u_val: [v === null ? 0 : fine(h, v, 720), v === null ? 0 : 1, 0] }; },
    glide: { u_val: [0.0005, 0, 0] },
};

P.p_vinyl = {
    fs: fs(NOTE + `
uniform vec4 u_geo; uniform float u_rot; uniform vec3 u_disc; uniform vec3 u_label; uniform vec3 u_ink; uniform vec2 u_note; uniform sampler2D u_cover;
void paint(vec2 p, inout vec4 o) {
    vec2 d = p - u_geo.xy;
    float r = length(d), a = atan(d.y, d.x) - u_rot;
    float g = 0.5 + 0.5 * cos(r * 1.05), sh = pow(abs(cos(a)), 14.0) * 0.16;
    over(o, u_disc * (0.8 + 0.3 * g) + sh, cov(r - u_geo.z));
    over(o, u_label, cov(r - u_geo.w));
    if (u_note.x > 0.0) {
        float cs = cos(u_rot), sn = sin(u_rot);
        vec2 e = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
        if (u_note.y > 0.5) { over(o, texture2D(u_cover, clamp(e / (2.0 * u_geo.w) + 0.5, 0.0, 1.0)).rgb, cov(r - u_geo.w)); over(o, u_disc, cov(r - 0.07 * u_geo.w)); }
        else over(o, u_ink, cov(note(e / u_note.x) * u_note.x));
    }
}`),
    create(w, h, x) { h.coverAsset(x); return { u_geo: [w.center[0] - w.x, w.center[1] - w.y, w.r, w.label], u_disc: rgb(col(h, w, 'disc', 'tile')), u_label: rgb(col(h, w, 'color', 'accent')), u_ink: rgb(h.pieceColor('ink')) }; },
    values(w, h, now, x) {
        const v = h._raw('speed'), dt = x.t ? Math.min(200, now - x.t) : 0;
        x.t = now; x.rot = ((x.rot || 0) + (isNum(v) ? Math.min(v, 120) / 120 * 2.6 : 0) * dt / 1000) % (h._glides() ? 32 * Math.PI : 2 * Math.PI);
        return { u_rot: [fine(h, x.rot, 200)], u_note: [w.note || 0, h.media.cover ? 1 : 0] };
    },
    glide: { u_rot: [0.002] }, wrap: 2 * Math.PI,
};

P.p_glow = {
    fs: fs(`
uniform vec4 u_geo; uniform vec3 u_c; uniform float u_pow;
void paint(vec2 p, inout vec4 o) {
    float r = length(p - u_geo.xy) - u_geo.z;
    if (r < -1.0) return;
    float f = clamp(1.0 - r / u_geo.w, 0.0, 1.0), e = exp(-r / (u_geo.w * 0.11));
    o = vec4(mix(u_c, vec3(1.0), 0.35 * e), cov(-r) * clamp((0.55 * f * f + 0.6 * e) * u_pow, 0.0, 1.0));
}`),
    create(w, h) { return { u_geo: [w.center[0] - w.x, w.center[1] - w.y, w.r, w.reach], u_c: rgb(col(h, w, 'color', 'accent')) }; },
    values(w, h) { const t = h._raw('totKwBar'), e = h._raw('evKw'), k = Math.max(isNum(t) ? t : 0, isNum(e) ? -e * 2 : 0); return { u_pow: [fine(h, 0.55 + 0.45 * Math.sqrt(clamp(k / 160, 0, 1)), 50)] }; },
    glide: { u_pow: [0.005] },
};

P.p_blade = {
    fs: fs(`
uniform vec4 u_geo; uniform vec4 u_val; uniform vec3 u_c; uniform vec4 u_track; uniform vec3 u_red;
void paint(vec2 p, inout vec4 o) {
    float x = u_geo.x > 0.0 ? p.x : u_size.x - p.x, t = 1.0 - p.y / u_size.y, b = 4.0 * t * (1.0 - t);
    float x1 = u_size.x - 6.0 - u_geo.y * b, w = u_geo.z * b;               // the edge towards the middle, and the blade's width there
    float a = cov(max(x - x1 , x1 - w - x) * 0.8);
    float s = t + (x1 - x) / u_size.y * 0.35 * (t - 0.5), n = s * u_geo.w;
    a *= cov((abs(fract(n) - 0.5) - 0.5) * u_size.y / u_geo.w + 2.0);
    float k = (floor(n) + 0.5) / u_geo.w, on = u_val.y * step(min(u_val.x, u_val.z), k) * step(k, max(u_val.x, u_val.z));
    over(o, u_track.rgb, a * u_track.a);
    over(o, k > u_val.w ? u_red : u_c, a * on);
}`),
    create(w, h) {
        const m = range(h, w);
        w._z = m[0] < 0 ? -m[0] / (m[1] - m[0]) : 0;
        return { u_geo: [w.side === 'left' ? 1 : -1, w.bulge, w.thick, w.slats || 40], u_c: rgb(col(h, w, 'color', 'accent')), u_track: rgba(h.pieceColor('track')), u_red: rgb(h.pieceColor('hot')) };
    },
    values(w, h) { const v = frac(h, w); return { u_val: [v === null ? 0 : fine(h, v, 200), v === null ? 0 : 1, w._z, w.red ? h.setting('redline') / range(h, w)[1] : 2] }; },
    glide: { u_val: [0.001, 0, 0, 0] },
};

P.p_road = {
    fs: fs(`
uniform vec4 u_geo; uniform vec4 u_val; uniform vec4 u_z; uniform vec3 u_l; uniform vec3 u_r; uniform vec4 u_road; uniform vec4 u_track; uniform vec3 u_line;
void side(vec2 p, float s, vec2 v, float z, vec3 c, inout vec4 o) {
    vec2 a = vec2(u_geo.x + s * u_geo.w * 0.05, u_geo.y), b = vec2(u_geo.x + s * u_geo.w, u_geo.z), d = b - a;
    float t = 1.0 - clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0), al = cov(seg(p, a, b) - mix(u_z.w, u_z.w * 0.5, t));
    over(o, u_track.rgb, al * u_track.a);
    over(o, c, al * v.y * step(min(v.x, z), t) * step(t, max(v.x, z)));
}
void paint(vec2 p, inout vec4 o) {
    float t = (p.y - u_geo.y) / (u_geo.z - u_geo.y), x = p.x - u_geo.x;
    if (t > 0.0 && t < 1.0 && u_road.a > 0.0) {
        float hw = u_geo.w * mix(0.05, 1.0, t);
        over(o, u_road.rgb, u_road.a * cov(abs(x) - hw) * min(1.0, 0.3 + t));
        float z = 1.0 / (t + 0.08), dash = step(fract(z * 1.6 + u_z.z), 0.45);
        over(o, u_line, dash * cov(abs(abs(x) - hw * 0.36) - max(0.8, 5.0 * t)) * clamp(t * 3.0, 0.0, 1.0) * 0.9);
    }
    side(p, -1.0, u_val.xy, u_z.x, u_l, o);
    side(p, 1.0, u_val.zw, u_z.y, u_r, o);
    if (u_road.a > 0.0) {                                                    // our car from behind
        vec2 c = p - vec2(u_geo.x, u_geo.z - 74.0); c.x = abs(c.x);
        over(o, vec3(0.0), 0.5 * cov(box(c, vec2(0.0, 66.0), vec2(96.0, 8.0), 8.0)));
        over(o, vec3(0.05, 0.06, 0.08), cov(box(c, vec2(70.0, 52.0), vec2(15.0, 18.0), 5.0)));
        over(o, vec3(0.88, 0.91, 0.95), cov(max(box(c, vec2(0.0, -22.0), vec2(74.0, 44.0), 18.0), c.x - 78.0 - (c.y + 20.0) * 0.45)));
        over(o, vec3(0.88, 0.91, 0.95), cov(box(c, vec2(0.0, 24.0), vec2(94.0, 34.0), 16.0)));
        over(o, vec3(0.10, 0.14, 0.20), cov(max(box(c, vec2(0.0, -30.0), vec2(66.0, 24.0), 10.0), c.x - 58.0 - (c.y + 20.0) * 0.45)));
        over(o, vec3(1.0, 0.25, 0.18), cov(box(c, vec2(70.0, 16.0), vec2(18.0, 7.0), 4.0)));
        over(o, vec3(0.62, 0.67, 0.73), cov(box(c, vec2(0.0, 38.0), vec2(26.0, 7.0), 2.0)));
    }
}`),
    create(w, h) {
        return { u_geo: [w.apex[0] - w.x, w.apex[1] - w.y, w.base[0] - w.y, w.base[1]], u_l: rgb(col(h, w, 'colorL', 'ev')), u_r: rgb(col(h, w, 'colorR', 'gas')),
            u_road: w.car === false ? [0, 0, 0, 0] : rgba(h.pieceColor('tile')), u_track: rgba(h.pieceColor('track')), u_line: rgb(h.pieceColor('fg')) };
    },
    values(w, h, now, x) {
        const v = h._raw('speed'), dt = x.t ? Math.min(200, now - x.t) : 0, l = frac(h, { signal: 'evKw', min: -40, max: 80 }), r = frac(h, w);
        x.t = now; x.d = ((x.d || 0) + (w.car !== false && isNum(v) ? v / 60 : 0) * dt / 1000) % (h._glides() ? 16 : 1);
        return { u_val: [l === null ? 0 : fine(h, l, 200), l === null ? 0 : 1, r === null ? 0 : fine(h, r, 200), r === null ? 0 : 1], u_z: [1 / 3, 0, fine(h, x.d, 100), w.edge || 9] };
    },
    glide: { u_val: [0.001, 0, 0.001, 0], u_z: [0, 0, 0.005, 0] }, wrap: 1,
};

P.p_tape = {
    fs: fs(`
uniform sampler2D u_font; uniform vec4 u_grid; uniform vec4 u_t; uniform vec4 u_val; uniform vec2 u_max; uniform vec4 u_bg; uniform vec3 u_ink; uniform vec3 u_mark;
float digit(float n, float i) { return mod(floor(n / (i < 0.5 ? 1.0 : (i < 1.5 ? 10.0 : 100.0)) + 0.001), 10.0); }
void paint(vec2 p, inout vec4 o) {
    float top = 12.0, h = u_size.y - 18.0;
    float a = cov(box(p, vec2(u_size.x * 0.5, top + h * 0.5), vec2(u_size.x, h) * 0.5, 6.0));
    float fade = 0.72 + 0.28 * (1.0 - pow(abs(p.x / u_size.x * 2.0 - 1.0), 2.0));
    over(o, u_bg.rgb * mix(1.0, fade, step(0.5, u_bg.a)), a * u_bg.a);
    if (u_val.y > 0.5) {
        float n = u_val.x + (p.x - u_val.z) / u_t.x, k = floor(n + 0.5), lx = (n - k) * u_t.x;      // in steps
        float s = floor(n * u_t.y + 0.5), sx = abs(n * u_t.y - s) * u_t.x / u_t.y;
        float ok = step(-0.02, n) * step(n, u_max.x + 0.02), y = p.y - top;
        over(o, u_ink, a * ok * max(cov(abs(lx) - 2.2) * cov(y - h * 0.34), cov(sx - 1.2) * cov(y - h * 0.18)));
        if (k >= 0.0 && k <= u_max.x) {
            float num = k * u_t.z, nd = num < 9.5 ? 1.0 : (num < 99.5 ? 2.0 : 3.0), cw = u_grid.z * u_val.w * u_max.y, ch = u_grid.w * u_val.w;
            float c = lx / cw + nd * 0.5, i = floor(c), yy = (p.y - (u_size.y - 8.0 - ch)) / ch;
            if (c >= 0.0 && i < nd && yy > 0.0 && yy < 1.0) {
                float g = u_t.w + digit(num, nd - 1.0 - i), cx = mod(g, u_grid.x), cy = floor(g / u_grid.x);
                over(o, u_ink, a * texture2D(u_font, vec2((cx + 0.5 + (c - i - 0.5) * u_max.y) / u_grid.x, (cy + yy) / u_grid.y)).r);
            }
        }
    }
    vec2 m = vec2(abs(p.x - u_val.z), p.y);
    over(o, u_mark, max(cov(m.x - 1.8), cov((m.x - (20.0 - m.y * 0.85)) * 0.75)));
}`),
    create(w, h, x) {
        const a = h._atlas(w.font, x.ci);
        x.c.bind(x.ref, 'u_font', a.ref);
        w._k = Math.min(1, (w.h - 18) * 0.62 / a.cellH);
        return { u_grid: [a.cols, a.rows, a.cellW, a.cellH], u_t: [w.px, w.sub || 5, w.label || w.step, a.chars.indexOf('0')], u_max: [w.max / w.step, Math.min(1, (require('./hud_text').loadFont(w.font).metrics.glyphs['0'].advance + 1) / a.cellW)], u_bg: rgba(col(h, w, 'color', 'tape')), u_ink: rgb(col(h, w, 'ink', 'ink')), u_mark: rgb(col(h, w, 'markColor', 'mark')) };
    },
    values(w, h) {
        let r = h._raw(w.signal);
        if (w.signal === 'speed' && isNum(r) && h.setting('units') === 'us') r *= 0.621371;
        return { u_val: [isNum(r) ? fine(h, clamp(r, 0, w.max) / w.step, w.px) : 0, isNum(r) ? 1 : 0, (w.mark || w.x + w.w / 2) - w.x, w._k] };
    },
    glide: { u_val: [0.004, 0, 0, 0] },
};

const POWER = (h) => {
    const e = h._raw('evKw'), i = h._raw('iceKw'), s = h._raw('evSoc');
    return { ev: isNum(e) ? e : 0, ice: isNum(i) && i > 0.5 ? 1 : 0, soc: isNum(s) ? q(s / 100, 100) : 0 };
};
/** The links' moving dashes: forwards while the battery drives, backwards while it charges. */
const run = (x, now, ev, on) => { const n = on ? 16 : 1; const dt = x.t ? Math.min(200, now - x.t) : 0; x.t = now; x.ph = (((x.ph || 0) + clamp(ev / 20, -1.5, 1.5) * dt / 1000) % n + n) % n; return on ? x.ph : q(x.ph, 40); };
P.p_car = {
    fs: fs(`
uniform float u_k; uniform vec4 u_val; uniform vec3 u_ev; uniform vec3 u_gas; uniform vec3 u_line; uniform vec3 u_off; uniform vec3 u_body; uniform float u_ph;
float C(float d) { return cov(d * u_k); }                                  // drawn in the piece's own units, u_k px each
void paint(vec2 p, inout vec4 o) {
    vec2 c = (p - u_size * 0.5) / u_k, m = vec2(abs(c.x), c.y);                 // a 124 x 250 car
    over(o, vec3(0.09, 0.10, 0.12), C(box(m, vec2(53.0, -70.0), vec2(6.0, 19.0), 4.0)));
    over(o, vec3(0.09, 0.10, 0.12), C(box(m, vec2(53.0, 70.0), vec2(6.0, 19.0), 4.0)));
    float b = max(box(m, vec2(0.0), vec2(54.0 , 120.0), 34.0), m.x - 54.0 + 5.0 * smoothstep(50.0, 0.0, abs(c.y)));
    over(o, u_body, C(b)); over(o, u_line, C(abs(b + 1.2) - 1.2));
    over(o, u_line * 0.5, C(box(m, vec2(58.0, -32.0), vec2(6.0, 4.0), 3.0)));
    over(o, vec3(0.05, 0.06, 0.08), C(max(box(m, vec2(0.0, -37.0), vec2(43.0, 15.0), 8.0), m.x - 38.0 + (c.y + 37.0) * 0.4)));
    over(o, vec3(0.05, 0.06, 0.08), C(max(box(m, vec2(0.0, 83.0), vec2(38.0, 9.0), 6.0), m.x - 34.0 - (83.0 - c.y) * 0.3)));
    over(o, vec3(0.95), C(seg(m, vec2(28.0, -112.0), vec2(43.0, -99.0)) - 2.6));
    over(o, vec3(1.0, 0.27, 0.2), C(seg(m, vec2(24.0, 113.0), vec2(43.0, 104.0)) - 2.6));
    vec3 ec = mix(u_off, u_ev, u_val.x), gc = mix(u_off, u_gas, u_val.y);
    float dash = step(fract(c.y / 12.0 + u_ph), 0.6);
    over(o, gc, C(abs(box(c, vec2(0.0, -76.0), vec2(21.0, 17.0), 5.0)) - 1.8));
    over(o, gc, C(box(vec2(abs(c.x), c.y), vec2(8.0, -76.0), vec2(1.6, 9.0), 1.0)) + C(box(c, vec2(0.0, -76.0), vec2(1.6, 9.0), 1.0)));
    over(o, gc, C(max(m.x - 1.6, max(-57.0 - c.y, c.y + 28.0))) * dash);
    over(o, ec, C(abs(length(c - vec2(0.0, -14.0)) - 12.0) - 2.0));
    over(o, ec, C(max(m.x - 1.6, max(-c.y, c.y - 21.0))) * dash);
    over(o, ec, C(abs(box(c, vec2(0.0, 34.0), vec2(26.0, 12.0), 4.0)) - 1.8));
    over(o, ec, C(max(box(c, vec2(0.0, 34.0), vec2(22.0, 8.0), 2.0), c.x + 22.0 - 44.0 * u_val.z)));
    over(o, ec, C(max(abs(c.y - 66.0) - 1.8, m.x - 46.0)) * step(fract(m.x / 10.0 - u_ph), 0.6));
}`),
    create(w, h) { return { u_k: [w.scale || w.h / 250], u_ev: rgb(col(h, w, 'color', 'ev')), u_gas: rgb(h.pieceColor('gas')), u_line: rgb(h.pieceColor('dim')), u_off: rgb(h.pieceColor('line')), u_body: rgb(col(h, w, 'body', 'tile')) }; },
    values(w, h, now, x) { const s = POWER(h); return { u_val: [Math.abs(s.ev) > 1 ? 1 : 0, s.ice, s.soc, 0], u_ph: [run(x, now, s.ev, h._glides())] }; },
    glide: { u_ph: [0.005] }, wrap: 1,
};

P.p_flow = {
    fs: fs(`
uniform float u_k; uniform vec4 u_val; uniform vec3 u_ev; uniform vec3 u_gas; uniform vec3 u_line; uniform vec3 u_fg; uniform float u_ph;
float C(float d) { return cov(d * u_k); }                                  // drawn in the piece's own units, u_k px each
void paint(vec2 p, inout vec4 o) {
    vec2 c = (p - u_size * 0.5) / u_k;                                       // 460 x 120
    vec3 ec = mix(u_line, u_ev, u_val.x), gc = mix(u_line, u_gas, u_val.y);
    over(o, ec, C(max(abs(c.y) - 3.0, max(-130.0 - c.x, c.x + 52.0))) * mix(1.0, step(fract(-c.x / 26.0 + u_ph), 0.62), u_val.x));
    over(o, gc, C(max(abs(c.y) - 3.0, max(52.0 - c.x, c.x - 128.0))));
    vec2 b = c - vec2(-180.0, 0.0);
    over(o, u_fg, C(abs(box(b, vec2(0.0, 4.0), vec2(36.0, 44.0), 8.0)) - 2.2) + C(box(b, vec2(0.0, -46.0), vec2(14.0, 4.0), 2.0)));
    over(o, u_ev, C(max(box(b, vec2(0.0, 4.0), vec2(28.0, 36.0), 4.0), 40.0 - 72.0 * u_val.z - b.y)));
    over(o, u_fg, C(abs(length(c) - 40.0) - 4.0) + C(length(c) - 13.0));
    vec2 g = c - vec2(180.0, 0.0);
    float en = min(box(g, vec2(0.0, 6.0), vec2(38.0, 30.0), 6.0), min(box(g, vec2(-2.0, -30.0), vec2(20.0, 8.0), 3.0), box(g, vec2(44.0, 6.0), vec2(8.0, 16.0), 3.0)));
    over(o, mix(u_line, u_gas, u_val.y), C(mix(abs(en + 2.2) - 2.2, en, u_val.y)));
}`),
    create(w, h) { return { u_k: [w.scale || Math.min(w.w / 470, w.h / 120)], u_ev: rgb(col(h, w, 'color', 'ev')), u_gas: rgb(h.pieceColor('gas')), u_line: rgb(h.pieceColor('line')), u_fg: rgb(h.pieceColor('fg')) }; },
    values(w, h, now, x) { const s = POWER(h); return { u_val: [Math.abs(s.ev) > 1 ? 1 : 0, s.ice, s.soc, 0], u_ph: [run(x, now, s.ev, h._glides())] }; },
    glide: { u_ph: [0.005] }, wrap: 1,
};

P.p_curve = {
    fs: fs(`
uniform vec4 u_val; uniform vec4 u_g; uniform vec3 u_c; uniform vec4 u_track; uniform vec3 u_red;
void paint(vec2 p, inout vec4 o) {
    float n = p.x / u_size.x * u_g.x, i = floor(n), t = (i + 0.5) / u_g.x;
    float s = smoothstep(0.0, 1.0, t / 0.72), top = u_size.y * (1.0 - mix(u_g.y, 1.0, t < 0.72 ? s : 1.0 - 0.12 * (t - 0.72) / 0.28));
    float a = cov((abs(fract(n) - 0.5) - 0.38) * u_size.x / u_g.x) * cov(top - p.y);
    over(o, u_track.rgb, a * u_track.a);
    over(o, t > u_val.w ? u_red : u_c, a * u_val.y * step(min(u_val.x, u_val.z), t) * step(t, max(u_val.x, u_val.z)));
}`),
    create(w, h) { const m = range(h, w); w._z = m[0] < 0 ? -m[0] / (m[1] - m[0]) : 0; return { u_g: [w.count || 60, w.low || 0.28, 0, 0], u_c: rgb(col(h, w, 'color', 'accent')), u_track: rgba(h.pieceColor('track')), u_red: rgb(h.pieceColor('hot')) }; },
    values: P.p_blade.values, glide: P.p_blade.glide,
};

const SPARK_N = 64;
P.p_spark = {
    fs: fs(`
uniform sampler2D u_h; uniform vec4 u_x; uniform vec2 u_n; uniform vec3 u_c;
float at(float x, float row) { return texture2D(u_h, vec2((0.5 + clamp(x, 0.0, 1.0) * 63.0) / 64.0, (row + 0.5) / 4.0)).r; }
void cell(vec2 p, float x0, float row, inout vec4 o) {
    float x = (p.x - x0) / u_n.x;
    if (x0 < 0.0 || x < 0.0 || x > 1.0) return;
    float h = u_size.y - 8.0, f = at(x, row) * h, dy = (at(x + 0.012, row) * h - at(x - 0.012, row) * h) / (0.024 * u_n.x);
    float d = abs(u_size.y - 4.0 - f - p.y) / sqrt(1.0 + dy * dy);
    over(o, u_c, 0.75 * cov(d - 1.4));
}
void paint(vec2 p, inout vec4 o) { cell(p, u_x.x, 0.0, o); cell(p, u_x.y, 1.0, o); cell(p, u_x.z, 2.0, o); cell(p, u_x.w, 3.0, o); }`),
    create(w, h, x) {
        const ref = h.pieceAsset(x, SPARK_N, 4);
        if (ref) x.c.bind(x.ref, 'u_h', ref);
        x.tex = ref;
        const xs = [0, 1, 2, 3].map((i) => (w.cells[i] ? w.cells[i].x - w.x : -1));
        return { u_x: xs, u_n: [w.cells[0].w, 0], u_c: rgb(col(h, w, 'color', 'accent')) };
    },
    values(w, h, now, x) {
        const s = Math.floor(now / 1000);
        if (x.tex && x.s !== s) {
            x.s = s;
            const buf = Buffer.alloc(SPARK_N * 4);
            w.cells.slice(0, 4).forEach((c, i) => h.pieceTrend(c.slot).forEach((v, k) => { buf[i * SPARK_N + k] = Math.round(v * 255); }));
            x.c.pixels(x.tex, null, buf);
        }
        return {};
    },
};

P.p_gauge = {
    fs: fs(`
uniform vec4 u_geo; uniform vec4 u_a; uniform vec2 u_on; uniform vec4 u_s0; uniform vec4 u_s1; uniform vec4 u_s2;
uniform vec4 u_z0; uniform vec4 u_z1; uniform vec4 u_z2; uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2;
uniform vec3 u_lit; uniform vec3 u_nd; uniform vec3 u_tick; uniform vec3 u_bg;
uniform vec4 u_bz; uniform vec3 u_eb;                                         // eBOOST: from, to, width, 0 none / 1 off / 2 on
${WORD}
void ticks(float a, float r, vec4 s, inout vec4 o) {
    if (s.z < 0.5 || a < s.x - 1.0 || a > s.y + 1.0) return;
    float k = radians(1.0) * r, e = u_geo.z * 0.004, M = (s.y - s.x) / s.z, m = M / s.w, b = a - s.x, w = u_geo.z / 236.0;
    float am = abs(b - floor(b / M + 0.5) * M) * k, an = abs(b - floor(b / m + 0.5) * m) * k, q = u_geo.z - r;
    over(o, u_tick, max(cov(am - 2.2 * w) * cov(q - 42.0 * w), cov(an - 1.1 * w) * cov(q - 30.0 * w) * 0.75) * cov(16.0 * w - q));
}
void zone(float a, float r, vec4 z, vec3 c, inout vec4 o) {
    if (z.w > 0.0) over(o, c, cov(max(z.x - a, a - z.y) * radians(1.0) * r) * cov(abs(u_geo.z - 12.0 - z.z * 0.5 + 4.0 - r) - z.z * 0.5) * z.w);
}
void paint(vec2 p, inout vec4 o) {
    vec2 d = p - u_geo.xy;
    float r = length(d), R = u_geo.z, a = degrees(atan(d.x, -d.y)), k = R / 236.0;
    if (u_on.y > 0.5) {
        float f = clamp(1.0 - (r - R) / (R * 0.26), 0.0, 1.0);
        o = vec4(0.0, 0.0, 0.0, 0.85 * f * f);
        over(o, u_bg, cov(r - R));
        over(o, mix(vec3(0.88, 0.91, 0.94), vec3(0.17, 0.19, 0.21), smoothstep(-1.0, 0.35, d.y / R)) + 0.28 * smoothstep(0.55, 1.0, d.y / R), cov(abs(r - R + 1.4) - 1.3));
    }
    float in0 = u_geo.w + 4.0 * k, in1 = R - 20.0 * k, v = u_a.w, z = u_a.z;
    if (u_on.x > 0.5) {
        float t = clamp((a - z) / (abs(v - z) < 0.01 ? 1.0 : v - z), 0.0, 1.0), side = max(min(v, z) - a, a - max(v, z)) * radians(1.0) * r;
        over(o, u_lit, cov(side) * cov(in0 - r) * cov(r - in1) * (0.05 + 0.62 * t * t));
    }
    zone(a, r, u_z0, u_c0, o); zone(a, r, u_z1, u_c1, o); zone(a, r, u_z2, u_c2, o);
    if (u_bz.w > 0.5) {
        float m = R - 8.0 * k - u_bz.z * 0.5, e = max(max(u_bz.x - a, a - u_bz.y) * radians(1.0) * r, abs(r - m) - u_bz.z * 0.5), on = u_bz.w - 1.0;
        over(o, u_eb, on * 0.5 * exp(-max(e, 0.0) / (8.0 * max(k, 0.5))) * step(0.0, e));
        over(o, mix(u_eb * 0.3, u_eb, on), cov(e));
        if (R > 150.0) over(o, mix(vec3(0.55, 0.78, 0.87), vec3(0.01, 0.12, 0.17), on), cov(eboost(vec2(((u_bz.x + u_bz.y) * 0.5 - a) * radians(1.0) * m, r - m) / (u_bz.z * 0.55)) * u_bz.z * 0.55) * cov(e));
    }
    ticks(a, r, u_s0, o); ticks(a, r, u_s1, o); ticks(a, r, u_s2, o);
    if (u_on.x > 0.5) {
        float n = radians(v), y = dot(d, vec2(sin(n), -cos(n))), x = abs(dot(d, vec2(cos(n), sin(n)))), far = max(in0 - y, y - R + 9.0 * k);
        over(o, u_nd, 0.55 * exp(-max(x - 3.0, 0.0) / (6.0 * k)) * cov(far));
        over(o, mix(u_nd, vec3(1.0), 0.25), cov(max(x - 3.2 * k, far)));
    }
    if (u_on.y > 0.5) {
        over(o, u_bg + vec3(0.085, 0.10, 0.115) * clamp(1.0 - length(d + vec2(0.0, u_geo.w * 0.55)) / (u_geo.w * 1.3), 0.0, 1.0), cov(r - u_geo.w));
        over(o, vec3(1.0), 0.17 * cov(abs(r - u_geo.w) - 0.8));
    }
}`),
    create(w, h) {
        const s = (w.scales || []).filter((q) => !(h.ev.none && q[4] === 'ev')), edge = (v, d) => (v === 'ev' ? h.ev.raw('evEnd') + d : v), z = (w.zones || []).map((q) => [edge(q[0], 1), edge(q[1], -1), w.zoneW || 9, h.ev.none && q[3] ? 0 : 1, q[2]]), end = w.start + w.sweep;
        if (w.shift) {
            const at = (rpm) => w.start + w.sweep * clamp(rpm / h._barMax(), 0, 1), red = h.setting('redline'), sp = Math.min(red, h._shift().rpm);
            z.push([at(sp - 400), at(sp), w.zoneW || 20, 1, 'go'], [at(red), end, w.zoneW || 20, 1, 'hot']);
        }
        const u = { u_eb: rgb(h.pieceColor('eboost')), u_geo: [w.center[0] - w.x, w.center[1] - w.y, w.r, w.hub], u_nd: rgb(col(h, w, 'needleColor', 'fg')), u_tick: rgb(col(h, w, 'tick', 'fg')), u_bg: rgb(h.pieceColor('plate')) };
        for (let i = 0; i < 3; i++) {
            const c = s[i] && s[i][2] === 'rpm' ? [s[i][0], s[i][1], Math.round(h._barMax() / 1000), s[i][3]] : s[i];
            u['u_s' + i] = c ? c.slice(0, 4) : [0, 0, 0, 1];
            u['u_z' + i] = z[i] ? z[i].slice(0, 4) : [0, 0, 0, 0]; u['u_c' + i] = rgb(h.pieceColor(z[i] ? z[i][4] : 'fg'));
        }
        return u;
    },
    values(w, h) {
        const v = frac(h, w), on = v === null ? 0 : 1, zero = w.zero === undefined ? w.start : w.zero, a = on ? fine(h, w.start + w.sweep * v, 4) : zero;
        return { u_lit: rgb(a < zero ? h.pieceColor('charge') : col(h, w, 'color', 'accent')), u_bz: w.boostZone && !h.ev.none ? [w.boostZone[0], w.boostZone[1], h.ev.boost ? w.boostZone[2] : w.boostZone[3] || w.boostZone[2], h.ev.boost ? 2 : 1] : [0, 0, 0, 0],
            u_a: [w.start, w.start + w.sweep, zero, a], u_on: [on, w.plate === false ? 0 : 1] };
    },
    glide: { u_a: [0, 0, 0, 0.1] },
};

P.p_shade = {
    fs: fs(`
uniform vec4 u_f; uniform vec2 u_f2; uniform vec4 u_g; uniform vec4 u_d; uniform vec3 u_c; uniform vec3 u_bg; uniform float u_pow;
void paint(vec2 p, inout vec4 o) {
    float t = clamp(1.0 - p.y / max(u_f.x, 1.0), 0.0, 1.0), b = clamp(1.0 - (u_size.y - p.y) / max(u_f.y, 1.0), 0.0, 1.0);
    float s = u_f.w > 0.0 ? smoothstep(u_f.z, u_f.w, p.x) : 0.0;
    if (u_f2.y > 0.0) s = max(s, 1.0 - smoothstep(u_f2.x, u_f2.y, p.x));
    vec2 e = max(abs(p - u_d.xy) - u_d.zw, 0.0) / 60.0;
    o = vec4(u_bg, 1.0 - (1.0 - 0.82 * t * t) * (1.0 - 0.8 * b * b) * (1.0 - s) * (1.0 - (u_d.z > 0.0 ? 0.72 : 0.0) * exp(-dot(e, e) * 3.0)));
    if (u_g.w > 0.0) { float g = clamp(1.0 - (length(p - u_g.xy) - u_g.z) / u_g.w, 0.0, 1.0); over(o, u_c, g * g * u_pow); }
    over(o, vec3(1.0), 0.15 * cov(u_size.y - 1.5 - p.y));
}`),
    create(w, h) { const g = w.glow, s = w.side, l = w.left, d = w.dark; return { u_f2: l ? [l[0] - w.x, l[1] - w.x] : [0, 0], u_d: d ? [d[0] + d[2] / 2 - w.x, d[1] + d[3] / 2 - w.y, d[2] / 2, d[3] / 2] : [0, 0, 0, 0], u_f: [w.top || 0, w.bottom || 0, s ? s[0] - w.x : 0, s ? s[1] - w.x : 0], u_g: g ? [g[0] - w.x, g[1] - w.y, g[2], g[3]] : [0, 0, 0, 0], u_c: rgb(col(h, w, 'color', 'accent')), u_bg: rgb(h.pieceColor('bg')) }; },
    values(w, h) { const r = h._raw('rpm'); return { u_pow: [w.glow ? fine(h, 0.14 + 0.34 * clamp((isNum(r) ? r : 0) / h._barMax(), 0, 1), 40) : 0] }; },
    glide: { u_pow: [0.004] },
};

// a real instrument: chrome ring, matt face, a long needle from the hub, a small gauge at the foot ("inset")
P.p_classic = {
    fs: fs(`
uniform vec3 u_geo; uniform vec4 u_ang; uniform vec3 u_n; uniform vec4 u_arc; uniform vec3 u_ac; uniform vec3 u_face;
uniform vec3 u_ink; uniform vec3 u_nd; uniform vec3 u_red; uniform vec2 u_in; uniform vec3 u_ic;
float hand(vec2 d, float n, float R) {
    float y = dot(d, vec2(sin(n), -cos(n))), x = abs(dot(d, vec2(cos(n), sin(n)))), t = clamp(y / (0.8 * R), 0.0, 1.0);
    return max(x - R * mix(0.021, 0.0075, t), max(-0.22 * R - y, y - 0.8 * R));
}
void paint(vec2 p, inout vec4 o) {
    vec2 d = p - u_geo.xy;
    float r = length(d), R = u_geo.z, k = R / 286.0, a = degrees(atan(d.x, -d.y)), px = radians(1.0) * r, f = clamp(1.0 - (r - R) / (R * 0.2), 0.0, 1.0);
    if (f <= 0.0) return;
    o = vec4(0.0, 0.0, 0.0, 0.92 * f * f);
    float t = dot(d, vec2(0.447, 0.894)) / R;
    vec3 ch = mix(vec3(0.95, 0.93, 0.90), vec3(0.23, 0.21, 0.19), smoothstep(-1.0, 0.05, t)) + 0.42 * smoothstep(0.1, 0.6, t) * (1.0 - 0.6 * smoothstep(0.6, 1.0, t));
    over(o, ch, cov(r - R));
    over(o, vec3(0.03, 0.025, 0.02), cov(r - R + 9.0 * k));
    over(o, u_face * mix(1.0, u_face.r > 0.5 ? 0.88 : 0.62, clamp(length(d + vec2(0.0, 0.3 * R)) / (1.25 * R), 0.0, 1.0)), cov(r - R + 13.0 * k));
    float R1 = R - 20.0 * k, b = a - u_ang.x, sw = u_ang.y;
    b = b < -90.0 ? b + 360.0 : b;
    over(o, u_red, cov(abs(r - R1 + 9.0 * k) - 9.0 * k) * cov(max(u_n.z * sw - b, b - sw) * px));
    over(o, u_ac, u_arc.w * cov(abs(r - R1 + 4.0 * k) - u_arc.z * k) * cov(max(u_arc.x - a, a - u_arc.y) * px));
    float M = sw / u_n.x, m = M / u_n.y, am = abs(b - floor(b / M + 0.5) * M) * px, an = abs(b - floor(b / m + 0.5) * m) * px, q = R1 - r;
    over(o, u_ink, step(-0.6, b) * step(b, sw + 0.6) * cov(-q) * max(cov(am - 0.011 * R) * cov(q - 0.115 * R), cov(an - 0.0048 * R) * cov(q - 0.06 * R) * 0.85));
    if (u_in.x > -1.5) {
        vec2 e = d - vec2(0.0, 0.33 * R);
        float re = length(e), Q = 0.42 * R, ea = degrees(atan(-e.x, e.y)), g = abs(ea - floor(ea / 26.0 + 0.5) * 26.0) * radians(1.0) * re, big = step(abs(ea - floor(ea / 52.0 + 0.5) * 52.0), 3.0);
        float in0 = step(abs(ea), 53.0);
        over(o, u_ink, in0 * max(cov(abs(re - Q) - 1.5 * k) * step(abs(ea), 52.0), cov(g - 1.6 * k) * cov(Q - re) * cov(re - Q - mix(8.0, 15.0, big) * k)));
        if (u_in.x > -0.5) { float n = radians(180.0 + 52.0 - 104.0 * u_in.x), y = dot(e, vec2(sin(n), -cos(n))), x = abs(dot(e, vec2(cos(n), sin(n)))); over(o, u_ic, cov(max(x - 3.0 * k, max(0.34 * Q - y, y - Q + 6.0 * k)))); }
    }
    if (u_ang.w > 0.5) {
        float n = radians(u_ang.x + sw * u_ang.z);
        over(o, vec3(0.0), 0.45 * clamp(0.5 - hand(d - vec2(5.0, 8.0) * k, n, R) / (9.0 * k), 0.0, 1.0) * cov(r - R1));
        over(o, u_nd, cov(hand(d, n, R)));
    }
    float hb = u_in.y * R;
    over(o, mix(vec3(0.35, 0.32, 0.29), vec3(0.05, 0.043, 0.035), clamp(length(d + vec2(0.03, 0.05) * R) / hb, 0.0, 1.0)), cov(r - hb));
}`),
    create(w, h) {
        const m = range(h, w), g = w.arc;
        return { u_geo: [w.center[0] - w.x, w.center[1] - w.y, w.r], u_n: [w.major, w.minor || 1, w.red ? h.setting('redline') / m[1] : 2],
            u_arc: g ? [g[0], g[1], g[2], w.arcSignal ? 0 : 1] : [0, 0, 0, 0], u_ac: rgb(col(h, w, 'arcColor', 'charge')), u_face: rgb(col(h, w, 'face', 'dialFace')), u_ink: rgb(col(h, w, 'ink', 'fg')),
            u_nd: rgb(col(h, w, 'needleColor', 'accent')), u_red: rgb(h.pieceColor('dialRed')), u_ic: rgb(col(h, w, 'insetColor', 'accent')) };
    },
    values(w, h) {
        const v = frac(h, w), n = w.inset ? frac(h, w.inset) : null;
        const u = { u_ang: [w.start, w.sweep, v === null ? 0 : fine(h, v, 1440), v === null ? 0 : 1], u_in: [!w.inset ? -2 : n === null ? -1 : q(n, 200), w.cap || 0.12] };
        if (w.arc && w.arcSignal) { const s = frac(h, { signal: w.arcSignal, max: w.max }); u.u_arc = [w.arc[0], w.arc[0] + (w.arc[1] - w.arc[0]) * (s === null ? 0 : fine(h, s, 400)), w.arc[2], s === null ? 0 : 1]; }
        return u;
    },
    glide: { u_ang: [0, 0, 0.0004, 0], u_arc: [0, 0.2, 0, 0] },
};

/** Moving light: a phase 0..1 per name, at `speed` rounds a second. */
const roll = (x, k, now, speed, h) => { const r = x.roll || (x.roll = {}), p = r[k] || (r[k] = { t: 0, v: 0 }); const dt = p.t ? Math.min(200, now - p.t) : 0; p.t = now; const n = h._glides() ? 16 : 1; p.v = ((p.v + speed * dt / 1000) % n + n) % n; return fine(h, p.v, 60); };
const BAND = `
void band(vec2 p, vec4 l, vec4 b, vec3 c, float ph, float dir, inout vec4 o) {   // l: x0 x1 fade k; b: y0 y1 width0 width1
    float t = (p.x - l.x) / (l.y - l.x);
    if (t < 0.0 || t > 1.0) return;
    float yc = mix(b.x, b.y, t * t * (3.0 - 2.0 * t)), sl = (b.y - b.x) * 6.0 * t * (1.0 - t) / (l.y - l.x), w = mix(b.z, b.w, t) * 0.5;
    float d = (p.y - yc) / sqrt(1.0 + sl * sl), end = l.z < 1.0 ? 1.0 - smoothstep(l.z, 1.0, t) : 1.0;
    if (b.w < 1.0) { over(o, u_line, cov(abs(d) - 2.0 * l.w) * step(fract((p.x - l.x) / (18.0 * l.w)), 0.22) * step(t, 0.75)); return; }
    float a = cov(abs(d) - w), n = max(2.0, floor(b.w / (13.0 * l.w))), y = (d / w * 0.5 + 0.5) * n, i = floor(y);
    over(o, c, a * end * mix(0.38, 0.95, dir > 0.0 ? t : 1.0 - t));
    float dash = step(fract((p.x - l.x) / ((104.0 + 11.0 * i) * l.w) + i * 0.37 - ph), 0.43);
    over(o, vec3(1.0), 0.34 * a * end * dash * cov((abs(y - i - 0.5) * 2.0 * w / n) - 1.25 * max(l.w, 0.7)));
}`;
// each motor's power as a band as wide as it is strong, both ending at the total
P.p_stream = {
    fs: fs(`
uniform vec4 u_l; uniform vec4 u_e; uniform vec4 u_i; uniform vec4 u_val; uniform vec4 u_ic; uniform vec3 u_ce; uniform vec3 u_ci; uniform vec3 u_line; uniform vec3 u_fg;
${BAND}
void paint(vec2 p, inout vec4 o) {
    band(p, u_l, u_e, u_ce, u_val.x, u_val.w, o); band(p, u_l, u_i, u_ci, u_val.y, 1.0, o);
    float s = u_ic.z;
    vec2 b = p - vec2(u_ic.x, u_e.x);
    over(o, u_fg, cov(abs(box(b, vec2(0.0), vec2(0.38, 0.55) * s, 0.1 * s)) - 0.03 * s) + cov(box(b, vec2(0.0, -0.61) * s, vec2(0.18, 0.05) * s, 0.03 * s)));
    over(o, u_ce, cov(max(box(b, vec2(0.0), vec2(0.29, 0.46) * s, 0.03 * s), (0.46 - 0.92 * u_val.z) * s - b.y)));
    vec2 g = (p - vec2(u_ic.x, u_i.x)) / (1.1 * s);
    float en = min(box(g, vec2(-0.05, 0.06), vec2(0.4, 0.31), 0.06), min(box(g, vec2(-0.04, -0.32), vec2(0.21, 0.13), 0.05), box(g, vec2(0.4, 0.07), vec2(0.1, 0.15), 0.04)));
    over(o, mix(u_line, u_ci, u_ic.w), cov(en * 1.1 * s));
}`),
    create(w, h) { return { u_line: rgb(h.pieceColor('line')), u_fg: rgb(h.pieceColor('fg')), u_ci: rgb(h.pieceColor('gas')) }; },
    values(w, h, now, x) {
        // geo: icons' x, band from x, to x, battery y, engine y, total y (panel px); k: size
        const s = POWER(h), g = w.geo, k = w.k || 1, i = h._raw('iceKw'), wide = (kw) => (kw > 0.7 ? k * (12 + 130 * (1 - Math.exp(-kw / 62))) : 0);
        const a = wide(Math.abs(s.ev)), b = wide(isNum(i) ? i : 0), sum = a + b, y = g[5] - w.y, back = s.ev < -1;
        const e1 = b ? y - sum / 2 + a / 2 : y, i1 = a ? y + sum / 2 - b / 2 : y;
        const r = (v) => fine(h, v, 2);
        return { u_l: [g[1] - w.x, g[2] - w.x, 0.72, k], u_ic: [g[0] - w.x, 0, 100 * (w.icon || k), s.ice], u_ce: rgb(back ? h.pieceColor('charge') : col(h, w, 'color', 'ev')),
            u_e: [g[3] - w.y, r(e1), r(a * 0.94), r(a)], u_i: [g[4] - w.y, r(i1), r(b * 0.94), r(b)],
            u_val: [roll(x, 'e', now, clamp(s.ev / 24, -1.6, 1.6), h), roll(x, 'i', now, b ? 0.4 + clamp((i || 0) / 90, 0, 1.4) : 0, h), s.soc, back ? -1 : 1] };
    },
    glide: { u_e: [0, 0.3, 0.3, 0.3], u_i: [0, 0.3, 0.3, 0.3], u_val: [0.005, 0.005, 0.001, 0] }, wrap: 1,
};

// charging: the band runs into a battery that fills up
P.p_tank = {
    fs: fs(`
uniform vec4 u_l; uniform vec4 u_b; uniform vec4 u_box; uniform vec3 u_val; uniform vec3 u_c; uniform vec3 u_line; uniform vec3 u_fg; uniform vec3 u_tile;
${BAND}
void paint(vec2 p, inout vec4 o) {
    vec2 c = u_box.xy + u_box.zw * 0.5, h = u_box.zw * 0.5;
    band(p, u_l, u_b, u_c, u_val.y, 1.0, o);
    float d = box(p, c, h, 26.0), L = u_box.y + u_box.w * (1.0 - u_val.x), w = 6.2832 * u_val.y;
    over(o, u_fg, cov(box(p, vec2(u_box.x + u_box.z + 18.0, c.y), vec2(10.0, 50.0), 8.0)));
    over(o, u_tile, cov(d));
    float s1 = L + 11.0 * sin(p.x / 62.0 + w), s2 = L + 9.0 * sin(p.x / 62.0 + 1.7 - w);
    over(o, u_c * mix(1.0, 0.55, clamp((p.y - L) / 180.0, 0.0, 1.0)), cov(d) * 0.45 * cov(s1 - p.y));
    over(o, u_c * mix(1.0, 0.5, clamp((p.y - L) / 180.0, 0.0, 1.0)), cov(d) * 0.9 * cov(s2 - p.y));
    over(o, u_fg, cov(abs(d) - 4.0));
}`),
    create(w, h) { const b = w.box; return { u_l: [0, b[0] - w.x + 10, 2, 1], u_b: w.band, u_box: [b[0] - w.x, b[1] - w.y, b[2], b[3]], u_c: rgb(col(h, w, 'color', 'charge')), u_line: rgb(h.pieceColor('line')), u_fg: rgb(h.pieceColor('fg')), u_tile: rgb(h.pieceColor('tile')) }; },
    values(w, h, now, x) { const s = POWER(h); return { u_val: [s.soc, roll(x, 'c', now, clamp(-s.ev / 12, 0.15, 0.6), h), 0] }; },
    glide: { u_val: [0.001, 0.005, 0] }, wrap: 1,
};

// a value as a sound wave: the bars up to it are lit
P.p_wave = {
    fs: fs(`
uniform vec4 u_g; uniform vec3 u_c; uniform vec4 u_track;
void paint(vec2 p, inout vec4 o) {
    float s = (u_size.x - 8.0) / u_g.x, x = p.x - 4.0, i = clamp(floor(x / s), 0.0, u_g.x - 1.0), H = u_size.y / 1.28, cy = u_size.y * 0.5;
    float k = min(1.0, abs(0.36 * sin(i * 0.41) + 0.27 * sin(i * 1.13 + 1.0) + 0.22 * sin(i * 2.3 + 0.4)) * 0.95 + 0.16) * H;
    float a = cov(box(vec2(x - (i + 0.29) * s, p.y - cy), vec2(0.0), vec2(0.29 * s, 0.5 * k), 0.29 * s));
    bool on = i < u_g.y * u_g.x - 0.5;
    over(o, on ? mix(vec3(1.0), u_c, smoothstep(0.0, 0.36, (p.y - cy) / k + 0.5)) : u_track.rgb, a * (on ? 1.0 : u_track.a));
    float e = abs(x - u_g.y * u_g.x * s) - u_g.w;
    if (u_g.z > 0.5) { over(o, vec3(1.0), 0.35 * exp(-max(e, 0.0) / 5.0)); over(o, vec3(1.0), cov(max(e, abs(p.y - cy) - 0.5 * u_size.y + 1.0))); }
}`),
    create(w, h) { return { u_c: rgb(col(h, w, 'color', 'accent')), u_track: rgba(h.pieceColor('track')) }; },
    values(w, h) { const v = frac(h, w); return { u_g: [w.count || 36, v === null ? 0 : fine(h, v, 400), v === null ? 0 : 1, w.cursor || 2.5] }; },
    glide: { u_g: [0, 0.001, 0, 0] },
};

/** Sends the uniforms of `u` that changed since the last time. */
function send(x, u) {
    if (!x.sent) x.sent = {};
    Object.keys(u).forEach((k) => { const s = u[k].join(','); if (x.sent[k] !== s) { x.sent[k] = s; x.c.uniform(x.ref, k, u[k]); } });
}
function create(x, h) { x.sent = {}; send(x, Object.assign({ u_size: [x.w.w, x.w.h], u_vis: [1] }, P[x.w.type].create(x.w, h, x))); }
function update(x, h, now) {
    const vis = h._shownNow(x.w) && !(x.w.navHide && h.navShown) ? 1 : 0;
    const u = Object.assign({ u_vis: [vis] }, vis ? P[x.w.type].values(x.w, h, now, x) : null);
    if (h._glides()) {
        const p = P[x.w.type], G = p.glide || {};
        if (vis && x.w.type === 'p_bars') {
            const on = u.u_val.map((v) => v >= 0).join();       // -1: no reading
            glide.to(x, 'u_val', u.u_val, now, 0.001, on !== x.had);
            x.had = on; delete u.u_val;
        }
        Object.keys(G).forEach((k) => {
            if (!u[k]) return;
            // a phase that began a new round goes there at once: the picture is the same
            const g = x.glides && x.glides[k], turn = !!(p.wrap && g && u[k].some((v, i) => G[k][i] && Math.abs(v - g.b[i]) > p.wrap * 2 && k !== 'u_e' && k !== 'u_i'));
            glide.to(x, k, u[k], now, G[k], turn);
            delete u[k];
        });
    }
    send(x, u);
}
const TYPES = { p_bars: ['bars'], p_dial: ['center', 'r', 'start', 'sweep', 'signal', 'max'], p_vinyl: ['center', 'r', 'label'], p_glow: ['center', 'r', 'reach'], p_blade: ['side', 'bulge', 'thick', 'signal', 'max'],
    p_road: ['apex', 'base', 'signal', 'max'], p_tape: ['signal', 'step', 'px', 'max', 'font'], p_car: [], p_flow: [], p_curve: ['signal', 'max'], p_gauge: ['center', 'r', 'hub', 'start', 'sweep', 'signal', 'max'], p_shade: [], p_classic: ['center', 'r', 'start', 'sweep', 'signal', 'max', 'major'], p_stream: ['geo'], p_tank: ['box', 'band'], p_wave: ['signal', 'max'], p_spark: ['cells'] };
const SHADERS = {};
Object.keys(P).forEach((k) => { SHADERS[k] = P[k].fs; });
module.exports = { WORD, TYPES, SHADERS, create, update, SPARK_N };
