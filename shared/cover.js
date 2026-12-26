'use strict';
/**
 * cover.js - an album cover's bytes (JPEG, baseline or progressive, or PNG) to a square RGBA picture, in plain JavaScript:
 * the head unit has no image library an app can use. The work is cut into short slices, so the gauges keep moving.
 *
 *   decode(buf, side, (err, rgba) => ...)   rgba: side x side x 4, the picture's middle square; returns { cancel() }
 *
 * Written from the standards (ITU-T T.81, ISO/IEC 15948). Plain Node 8 (the car's 8.16.2).
 */
const zlib = require('zlib');

const SLICE_MS = 8, PAUSE_MS = 6, MAX_BYTES = 4 * 1024 * 1024, MAX_SIDE = 2400;
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56,
    57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const COS = new Float32Array(64);        // COS[x * 8 + u]
for (let x = 0; x < 8; x++) for (let u = 0; u < 8; u++) COS[x * 8 + u] = (u ? 1 : Math.SQRT1_2) * Math.cos((2 * x + 1) * u * Math.PI / 16) / 2;

const isJpeg = (b) => b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
const isPng = (b) => b.length > 24 && b.readUInt32BE(0) === 0x89504E47 && b.readUInt32BE(4) === 0x0D0A1A0A;

// the same for blocks made at 4, 2 or 1 px a side straight away (a big cover ends up small anyway): SMALL[n][x * n + u]
const SMALL = {};
[4, 2, 1].forEach((n) => {
    const t = SMALL[n] = new Float32Array(n * n);
    for (let x = 0; x < n; x++) for (let u = 0; u < n; u++) t[x * n + u] = Math.sqrt(2 / n) * (u ? 1 : Math.SQRT1_2) * Math.cos((2 * x + 1) * u * Math.PI / (2 * n)) * Math.sqrt(n / 8);
});

/** A Huffman table: code length and value by the next 9 bits, longer codes by their first and last code of each length. */
function huff(counts, vals) {
    const look = new Int16Array(512).fill(-1), min = [], max = [], ptr = [];
    let code = 0, k = 0;
    for (let l = 1; l <= 16; l++) {
        ptr[l] = k; min[l] = code;
        for (let i = 0; i < counts[l - 1]; i++, k++, code++) {
            if (l <= 9) for (let j = code << (9 - l), e = (code + 1) << (9 - l); j < e; j++) look[j] = (l << 8) | vals[k];
        }
        max[l] = counts[l - 1] ? code - 1 : -1;
        code <<= 1;
    }
    return { look, min, max, ptr, vals };
}

/** The average of plane's square (x0, y0, s) as side x side values. */
function shrink(p, w, h, x0, y0, s, side) {
    const out = new Uint8Array(side * side);
    for (let y = 0; y < side; y++) {
        const a = Math.min(h - 1, Math.floor(y0 + y * s / side)), b = Math.min(h, Math.max(a + 1, Math.floor(y0 + (y + 1) * s / side)));
        for (let x = 0; x < side; x++) {
            const c = Math.min(w - 1, Math.floor(x0 + x * s / side)), d = Math.min(w, Math.max(c + 1, Math.floor(x0 + (x + 1) * s / side)));
            let n = 0;
            for (let j = a; j < b; j++) for (let i = c; i < d; i++) n += p[j * w + i];
            out[y * side + x] = n / ((b - a) * (d - c)) + 0.5;
        }
    }
    return out;
}

/** The JPEG decoder; yields now and then, returns the RGBA. */
function* jpeg(b, side) {
    const qt = [], dcT = [], acT = [];
    let pos = 2, F = null, ri = 0, adobe = -1, scans = 0;
    const u16 = (p) => (b[p] << 8) | b[p + 1];
    while (pos < b.length) {
        if (b[pos] !== 0xFF) { pos++; continue; }
        const m = b[pos + 1];
        if (m === 0xFF) { pos++; continue; }
        if (m === 0 || m === 1 || (m >= 0xD0 && m <= 0xD8)) { pos += 2; continue; }
        if (m === 0xD9) break;
        if (pos + 4 > b.length) break;
        const len = u16(pos + 2), end = pos + 2 + len;
        let p = pos + 4;
        if (len < 2 || end > b.length) break;
        if (m === 0xDB) {
            while (p < end) { const t = b[p++], q = new Float32Array(64); for (let i = 0; i < 64; i++) { q[ZZ[i]] = t >> 4 ? u16(p) : b[p]; p += t >> 4 ? 2 : 1; } qt[t & 15] = q; }
        } else if (m === 0xC4) {
            while (p < end) {
                const t = b[p++], c = b.slice(p, p + 16); p += 16;
                let n = 0; for (let i = 0; i < 16; i++) n += c[i];
                (t >> 4 ? acT : dcT)[t & 15] = huff(c, b.slice(p, p + n)); p += n;
            }
        } else if (m === 0xDD) ri = u16(p);
        else if (m === 0xEE && len >= 14 && b.toString('latin1', p, p + 5) === 'Adobe') adobe = b[p + 11];
        else if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
            if (F || b[p] !== 8) throw new Error('JPEG kind');
            F = { prog: m === 0xC2, h: u16(p + 1), w: u16(p + 3), c: [], hm: 1, vm: 1 };
            const n = b[p + 5];
            if (!F.w || !F.h || F.w > MAX_SIDE || F.h > MAX_SIDE || (n !== 1 && n !== 3)) throw new Error('JPEG size ' + F.w + 'x' + F.h + ', ' + n + ' parts');
            for (let i = 0; i < n; i++) {
                const q = p + 6 + i * 3, c = { id: b[q], h: b[q + 1] >> 4, v: b[q + 1] & 15, q: b[q + 2], pred: 0 };
                if (!c.h || !c.v || c.h > 4 || c.v > 4) throw new Error('JPEG sampling');
                F.c.push(c); F.hm = Math.max(F.hm, c.h); F.vm = Math.max(F.vm, c.v);
            }
            F.mx = Math.ceil(F.w / 8 / F.hm); F.my = Math.ceil(F.h / 8 / F.vm);
            F.c.forEach((c) => {
                c.bw = F.mx * c.h; c.bh = F.my * c.v;                               // blocks held
                c.nw = Math.ceil(F.w * c.h / F.hm / 8); c.nh = Math.ceil(F.h * c.v / F.vm / 8);    // blocks of a scan of its own
                c.k = new Int16Array(c.bw * c.bh * 64);
            });
            yield;
        } else if (m >= 0xC3 && m <= 0xCF && m !== 0xC8 && m !== 0xCC) throw new Error('JPEG kind');
        else if (m === 0xDA) {
            if (!F) throw new Error('JPEG order');
            if (++scans > 64) break;
            const n = b[p++], cs = [];
            for (let i = 0; i < n; i++, p += 2) {
                const c = F.c.find((x) => x.id === b[p]);
                if (!c) throw new Error('JPEG scan');
                c.dc = dcT[b[p + 1] >> 4]; c.ac = acT[b[p + 1] & 15]; cs.push(c);
            }
            const ss = b[p], se = Math.min(63, b[p + 1]), ah = b[p + 2] >> 4, al = b[p + 2] & 15;
            pos = yield* scan(b, end, F, cs, ri, F.prog ? { ss, se, ah, al } : null);
            continue;
        }
        pos = end;
    }
    if (!F || !scans) throw new Error('JPEG without a picture');
    const planes = [];
    let N = 8;                                       // px a block side: the least that still covers what is drawn
    while (N > 1 && Math.min(F.w, F.h) * N / 16 >= side) N /= 2;
    const s = Math.min(F.w, F.h) * N / 8, W0 = F.w * N / 8, H0 = F.h * N / 8;
    for (const c of F.c) {
        const q = qt[c.q];
        if (!q) throw new Error('JPEG tables');
        const w = c.bw * N, px = new Uint8Array(w * c.bh * N), t = new Float32Array(64);
        for (let by = 0; by < c.bh; by++) {
            for (let bx = 0; bx < c.bw; bx++) { if (N === 8) block(c.k, (by * c.bw + bx) * 64, q, t, px, by * 8 * w + bx * 8, w); else small(c.k, (by * c.bw + bx) * 64, q, t, px, by * N * w + bx * N, w, N); }
            if ((by & 3) === 3) yield;
        }
        const kx = c.h / F.hm, ky = c.v / F.vm;
        planes.push(shrink(kx === ky ? px : stretch(px, w, c.bh * N, kx, ky), kx === ky ? w : Math.round(w * (kx < ky ? ky / kx : 1)), kx === ky ? c.bh * N : Math.round(c.bh * N * (ky < kx ? kx / ky : 1)),
            (W0 - s) / 2 * Math.max(kx, ky), (H0 - s) / 2 * Math.max(kx, ky), s * Math.max(kx, ky), side));
        c.k = null;
        yield;
    }
    const out = Buffer.alloc(side * side * 4), Y = planes[0], B = planes[1], R = planes[2], cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v + 0.5);
    for (let i = 0, o = 0; i < Y.length; i++, o += 4) {
        const y = Y[i];
        if (!B) { out[o] = out[o + 1] = out[o + 2] = y; } else if (adobe === 0) { out[o] = y; out[o + 1] = B[i]; out[o + 2] = R[i]; } else {
            const u = B[i] - 128, v = R[i] - 128;
            out[o] = cl(y + 1.402 * v); out[o + 1] = cl(y - 0.344136 * u - 0.714136 * v); out[o + 2] = cl(y + 1.772 * u);
        }
        out[o + 3] = 255;
    }
    return out;
}
/** A plane sampled less in one direction than in the other, repeated until both match. */
function stretch(p, w, h, kx, ky) {
    const fx = kx < ky ? Math.round(ky / kx) : 1, fy = ky < kx ? Math.round(kx / ky) : 1, W = w * fx, out = new Uint8Array(W * h * fy);
    for (let y = 0; y < h * fy; y++) for (let x = 0, r = Math.floor(y / fy) * w; x < W; x++) out[y * W + x] = p[r + Math.floor(x / fx)];
    return out;
}
/** One block at n x n px (4, 2, 1), from its n x n lowest frequencies. */
function small(k, o, q, t, px, at, w, n) {
    const C = SMALL[n];
    for (let v = 0; v < n; v++) for (let x = 0; x < n; x++) { let a = 0; for (let u = 0; u < n; u++) a += k[o + v * 8 + u] * q[v * 8 + u] * C[x * n + u]; t[v * n + x] = a; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 128.5; for (let v = 0; v < n; v++) a += t[v * n + x] * C[y * n + v]; px[at + y * w + x] = a < 0 ? 0 : a > 255 ? 255 : a; }
}
/** One block's inverse DCT into the plane. */
function block(k, o, q, t, px, at, w) {
    let flat = true;
    for (let i = 1; i < 64; i++) if (k[o + i]) { flat = false; break; }
    const put = (v) => (v < 0 ? 0 : v > 255 ? 255 : v + 0.5);
    if (flat) { const v = put(k[o] * q[0] / 8 + 128); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px[at + y * w + x] = v; return; }
    for (let v = 0; v < 8; v++) {
        const r = o + v * 8, a = k[r] * q[v * 8], b = k[r + 1] * q[v * 8 + 1], c = k[r + 2] * q[v * 8 + 2], d = k[r + 3] * q[v * 8 + 3],
            e = k[r + 4] * q[v * 8 + 4], f = k[r + 5] * q[v * 8 + 5], g = k[r + 6] * q[v * 8 + 6], h = k[r + 7] * q[v * 8 + 7];
        for (let x = 0; x < 8; x++) { const j = x * 8; t[v * 8 + x] = a * COS[j] + b * COS[j + 1] + c * COS[j + 2] + d * COS[j + 3] + e * COS[j + 4] + f * COS[j + 5] + g * COS[j + 6] + h * COS[j + 7]; }
    }
    for (let y = 0; y < 8; y++) {
        const j = y * 8;
        for (let x = 0; x < 8; x++) px[at + y * w + x] = put(128 + t[x] * COS[j] + t[8 + x] * COS[j + 1] + t[16 + x] * COS[j + 2] + t[24 + x] * COS[j + 3] + t[32 + x] * COS[j + 4] + t[40 + x] * COS[j + 5] + t[48 + x] * COS[j + 6] + t[56 + x] * COS[j + 7]);
    }
}
/** One scan's coefficients (P: null baseline, else the progressive scan's { ss, se, ah, al }); returns where it ends. */
function* scan(b, pos, F, cs, ri, P) {
    let bits = 0, n = 0, eob = 0, over = 0;
    const fill = () => {
        while (n <= 16) {
            let v = 0;
            if (pos < b.length) {
                v = b[pos];
                if (v === 0xFF) { if (b[pos + 1] === 0) pos += 2; else { v = 0; over++; } } else pos++;
            } else over++;
            bits = ((bits << 8) | v) & 0x1FFFFFF; n += 8;                   // 25 bits at most
        }
    };
    const get = (c) => { if (!c) return 0; if (n < c) fill(); n -= c; return (bits >> n) & ((1 << c) - 1); };
    const sym = (h) => {
        if (n < 16) fill();
        const l = h.look[(bits >> (n - 9)) & 511];
        if (l >= 0) { n -= l >> 8; return l & 255; }
        let code = (bits >> (n - 9)) & 511;
        for (let i = 10; i <= 16; i++) {
            code = (code << 1) | ((bits >> (n - i)) & 1);
            if (h.max[i] >= 0 && code <= h.max[i] && code >= h.min[i]) { n -= i; return h.vals[h.ptr[i] + code - h.min[i]]; }
        }
        throw new Error('JPEG code');
    };
    const ext = (s) => { if (!s) return 0; const v = get(s); return v < 1 << (s - 1) ? v - (1 << s) + 1 : v; };
    const dec = (c, o) => {
        const k = c.k;
        if (!P) {
            c.pred += ext(sym(c.dc)); k[o] = c.pred;
            for (let i = 1; i < 64; i++) { const rs = sym(c.ac), s = rs & 15, r = rs >> 4; if (!s) { if (r < 15) break; i += 15; continue; } i += r; if (i > 63) break; k[o + ZZ[i]] = ext(s); }
            return;
        }
        if (P.ss === 0) { if (!P.ah) { c.pred += ext(sym(c.dc)); k[o] = c.pred * (1 << P.al); } else if (get(1)) k[o] |= 1 << P.al; return; }
        if (!P.ah) {
            if (eob > 0) { eob--; return; }
            for (let i = P.ss; i <= P.se; i++) {
                const rs = sym(c.ac), s = rs & 15, r = rs >> 4;
                if (!s) { if (r < 15) { eob = (1 << r) - 1 + get(r); break; } i += 15; continue; }
                i += r; if (i > 63) break;
                k[o + ZZ[i]] = ext(s) * (1 << P.al);
            }
            return;
        }
        const one = 1 << P.al, fix = (z) => { if (get(1) && !(k[z] & one)) k[z] += k[z] > 0 ? one : -one; };
        let i = P.ss;
        if (!eob) {
            for (; i <= P.se; i++) {
                const rs = sym(c.ac), s = rs & 15;
                let r = rs >> 4, v = 0;
                if (s) v = get(1) ? one : -one; else if (r < 15) { eob = (1 << r) + get(r); break; }
                for (; i <= P.se; i++) { const z = o + ZZ[i]; if (k[z]) fix(z); else { if (!r) { if (v) k[z] = v; break; } r--; } }
            }
        }
        if (eob > 0) { for (; i <= P.se; i++) { const z = o + ZZ[i]; if (k[z]) fix(z); } eob--; }
    };
    const alone = cs.length === 1, W = alone ? cs[0].nw : F.mx, H = alone ? cs[0].nh : F.my, total = W * H;
    if (cs.some((c) => (P ? P.ss === 0 ? !P.ah && !c.dc : !c.ac : !c.dc || !c.ac))) throw new Error('JPEG tables');
    cs.forEach((c) => { c.pred = 0; });
    for (let m = 0; m < total; m++) {
        if (ri && m && m % ri === 0) {
            bits = 0; n = 0; eob = 0; over = 0;
            while (pos < b.length - 1 && !(b[pos] === 0xFF && b[pos + 1] >= 0xD0 && b[pos + 1] <= 0xD7)) { if (b[pos] === 0xFF && b[pos + 1] !== 0 && b[pos + 1] !== 0xFF) return pos; pos++; }
            pos += 2;
            cs.forEach((c) => { c.pred = 0; });
        }
        if (over > 64) return pos;                       // the file ends early: what there is stays
        const x = m % W, y = (m - x) / W;
        if (alone) dec(cs[0], (y * cs[0].bw + x) * 64);
        else for (const c of cs) for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) dec(c, ((y * c.v + v) * c.bw + x * c.h + h) * 64);
        if ((m & 127) === 127) yield;
    }
    return pos;
}

/** The PNG's header and data; { w, h, ch, ... } or throws. */
function pngHead(b) {
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20), depth = b[24], kind = b[25], CH = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }, z = [];
    if (depth !== 8 || !CH[kind] || b[28] || !w || !h || w > MAX_SIDE || h > MAX_SIDE) throw new Error('PNG kind');
    let pal = null;
    for (let p = 8; p + 12 <= b.length;) {
        const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8);
        if (t === 'PLTE') pal = b.slice(p + 8, p + 8 + n); else if (t === 'IDAT') z.push(b.slice(p + 8, p + 8 + n)); else if (t === 'IEND') break;
        p += 12 + n;
    }
    if (kind === 3 && !pal) throw new Error('PNG palette');
    return { w, h, ch: CH[kind], kind, pal, z: Buffer.concat(z) };
}
function* png(P, raw, side) {
    const { w, h, ch, kind, pal } = P, row = w * ch;
    if (raw.length < (row + 1) * h) throw new Error('PNG data');
    const pl = [0, 1, 2].map(() => new Uint8Array(w * h));
    let prev = new Uint8Array(row), cur = new Uint8Array(row);
    for (let y = 0, p = 0; y < h; y++) {
        const f = raw[p++];
        for (let i = 0; i < row; i++, p++) {
            const a = i >= ch ? cur[i - ch] : 0, u = prev[i], c = i >= ch ? prev[i - ch] : 0;
            let v = 0;
            if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = (a + u) >> 1;
            else if (f === 4) { const e = a + u - c, pa = Math.abs(e - a), pb = Math.abs(e - u), pc = Math.abs(e - c); v = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
            cur[i] = raw[p] + v;
        }
        for (let x = 0; x < w; x++) {
            const i = x * ch, al = kind === 6 ? cur[i + 3] / 255 : kind === 4 ? cur[i + 1] / 255 : 1;
            for (let k = 0; k < 3; k++) pl[k][y * w + x] = (pal ? pal[cur[i] * 3 + k] : cur[i + (ch > 2 ? k : 0)]) * al;
        }
        const t = prev; prev = cur; cur = t;
        if ((y & 15) === 15) yield;
    }
    const s = Math.min(w, h), out = Buffer.alloc(side * side * 4, 255);
    for (let k = 0; k < 3; k++) { const q = shrink(pl[k], w, h, (w - s) / 2, (h - s) / 2, s, side); for (let i = 0; i < q.length; i++) out[i * 4 + k] = q[i]; yield; }
    return out;
}

function decode(buf, side, cb) {
    let timer = null, off = false;
    const done = (e, v) => { if (!off) { off = true; cb(e, v); } };
    const run = (it) => {
        const step = () => {
            if (off) return;
            const t = Date.now();
            try {
                for (;;) { const r = it.next(); if (r.done) return done(null, r.value); if (Date.now() - t >= SLICE_MS) break; }
            } catch (e) { return done(e); }
            timer = setTimeout(step, PAUSE_MS);
        };
        timer = setTimeout(step, 0);
    };
    try {
        if (!Buffer.isBuffer(buf) || buf.length > MAX_BYTES) throw new Error('no picture');
        if (isJpeg(buf)) run(jpeg(buf, side));
        else if (isPng(buf)) { const P = pngHead(buf); zlib.inflate(P.z, { maxOutputLength: 32 * 1024 * 1024 }, (e, raw) => { if (e) done(e); else if (!off) run(png(P, raw, side)); }); }
        else throw new Error('not a JPEG or PNG');
    } catch (e) { timer = setTimeout(() => done(e), 0); }
    return { cancel() { off = true; clearTimeout(timer); } };
}

module.exports = { decode, isJpeg, isPng };
