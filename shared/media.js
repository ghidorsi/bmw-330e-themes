'use strict';
/**
 * media.js - the song: its title, artist, album, time and cover, from what the head unit itself sends.
 *
 *   HmiMediaState (what BMW's own screen shows): playerMetadata (two lines, each tagged TITLE / ARTIST / ALBUM, or a text of
 *                 rows), trackProgress, coverArt (a JPEG or PNG, in one or more parts)
 *   MediaPlayer   one instance per source (CarPlayMedia, Bluetooth, USB...): currentItemMetadata, a list of { key, value }:
 *                 3 title, 5 artist, 7 album, 9 album artist, 16 / 17 the cover's file, 18 the cover itself
 *
 * Over CarPlay the two lines are the ARTIST and the ALBUM (seen on a 330e, Dec 25 2026), so the title comes from the
 * MediaPlayer whose artist or album they match. Which fields carry what: Hyperionism's idrive7-cockpit-plus shows them;
 * nothing of its code (GPL-3.0) is here. NOT CHECKED ON A CAR YET: the title from MediaPlayer and the cover.
 * Read only. Plain Node 8 (the car's 8.16.2).
 */
const fs = require('fs');
const cover = require('./cover');

const HMI = 'de.bmw.infotainment.hmi.hmimediastate.HmiMediaState', PLAYER = 'de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
const SIDE = 192, MAX = 4 * 1024 * 1024, GRACE_MS = 3000, PLAYER_AFTER_MS = 1500, KEEP = 6;     // KEEP: the last covers drawn, so going back to an album shows its cover at once
const TYPES = { 1: 'ARTIST', 2: 'ALBUM', 3: 'TITLE' };
const KEYS = { 3: 'TITLE', 5: 'ARTIST', 7: 'ALBUM', 9: 'ALBUM_ARTIST', 16: 'COVER_FILE', 17: 'COVER_FILE', 18: 'COVER_ART', 32: 'PERFORMER', 40: 'EPISODE', 47: 'SERIES' };

const clean = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, 200) : '');
const norm = (s) => clean(s).toLowerCase();
const isObj = (v) => !!v && typeof v === 'object';

/** The first text in a value: a string, or a struct that holds one. */
function textOf(v, d) {
    if (typeof v === 'string') return clean(v);
    if (!isObj(v) || Buffer.isBuffer(v) || ArrayBuffer.isView(v) || Array.isArray(v) || d > 3) return '';
    for (const k of Object.keys(v)) { const s = textOf(v[k], (d || 0) + 1); if (s) return s; }
    return '';
}
/** The bytes in a value: a Buffer, a typed array, a list of numbers, or a struct that holds one. */
function bytesOf(v, d) {
    if (Buffer.isBuffer(v)) return v;
    if (ArrayBuffer.isView(v)) return Buffer.from(v.buffer, v.byteOffset, v.byteLength);
    if (v instanceof ArrayBuffer) return Buffer.from(v);
    if (Array.isArray(v)) return v.length && v.length <= MAX && typeof v[0] === 'number' ? Buffer.from(v) : null;
    if (!isObj(v) || d > 3) return null;
    for (const k of Object.keys(v)) { const b = isObj(v[k]) ? bytesOf(v[k], (d || 0) + 1) : null; if (b && b.length) return b; }
    return null;
}
/** A value for the log, with bytes as their count. */
function short(v) {
    return String(JSON.stringify(v, (k, x) => (isObj(x) && (x.type === 'Buffer' || ArrayBuffer.isView(x)) ? '<' + (x.data || x).length + ' bytes>'
        : Array.isArray(x) && x.length > 40 && typeof x[0] === 'number' ? '<' + x.length + ' bytes>' : x))).slice(0, 500);
}

class Media {
    /** onCover(rgba | null): the cover changed (SIDE x SIDE x 4). */
    constructor(log, onCover) {
        this.log = log; this.onCover = onCover || (() => {});
        this.title = ''; this.artist = ''; this.album = '';
        this.elapsed = 0; this.total = 0; this.at = 0; this.moved = 0;      // seconds; when they came; when they last changed
        this.lines = null;               // the HMI's: { title, artist, album, other: [] }, null before the first
        this.players = {};               // instance -> { title, artist, album, file, bytes, at }
        this.cover = null; this.coverAt = 0; this.sum = '';
        this.parts = null; this.job = null; this.kept = []; this.logged = {};
        this.titleAt = 0; this.done = null;           // for the page's Diagnostics: the song's start, how its cover went
    }

    /** Start listening; signals: the kit's signals.js. */
    start(signals) {
        const w = (iface, inst, h) => Promise.resolve().then(() => signals.watch(iface, inst, h, this.log)).catch((e) => this.log.info('media: ' + e));
        // after the vehicle's own signals (signals.js sets them up one at a time)
        this.timer = setTimeout(() => {
            w(HMI, 'HMI_CID', { coverArt: (v) => this.hmiCover(v) });
            this._instances(signals).forEach((n) => w(PLAYER, n, { currentItemMetadata: (v) => this.item(n, v) }));
        }, PLAYER_AFTER_MS);
    }
    stop() { clearTimeout(this.timer); clearTimeout(this.goneT); clearTimeout(this.fileT); if (this.job) this.job.cancel(); }
    _instances(signals) {
        let i = null;
        try { i = signals.loadConfig(PLAYER).instances; } catch (e) { return []; }
        const l = Array.isArray(i) ? i.map((x) => (isObj(x) ? x.name || x.instance || x.id : x)) : isObj(i) ? Object.keys(i) : [i];
        const names = l.map((x) => String(x || '')).filter((x) => x && x !== '*' && x !== 'undefined');
        return (names.length ? names : ['CarPlayMedia']).sort((a, b) => /carplay/i.test(b) - /carplay/i.test(a)).slice(0, 10);
    }
    _log(what, v) { const n = this.logged[what] = (this.logged[what] || 0) + 1; if (n <= 4) this.log.info('media ' + what + ': ' + short(v)); }
    /** Not the rear screens'. */
    static front(v) { return isObj(v) && (v.sink === undefined || v.sink === null || v.sink === 0 || v.sink === 'FRONT' || v.sink === 'CID'); }

    /* ---------- what the head unit sends ---------- */

    hmiMeta(v) {
        if (!Media.front(v)) return;
        this._log('lines', v);
        const o = { title: '', artist: '', album: '', other: [] };
        const type = (t) => TYPES[t] || String(t || '').toUpperCase();
        [[clean(v.firstLineText), type(v.firstLineType)], [clean(v.secondLineText), type(v.secondLineType)]].forEach(([t, k]) => {
            if (!t) return;
            const f = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album' }[k];
            if (f && !o[f]) o[f] = t; else o.other.push(t);
        });
        String(v.threeRowText || '').split(/[\r\n]+/).map(clean).forEach((t) => { if (t && [o.title, o.artist, o.album].concat(o.other).indexOf(t) < 0) o.other.push(t); });
        this.lines = o;
        this._pick();
    }
    hmiProgress(v) {
        if (!Media.front(v)) return;
        this._log('progress', v);
        const e = Number(v.elapsed), t = Number(v.total);
        if (!isFinite(e) || !isFinite(t) || v.hasProgress === false) { this.total = 0; return; }
        // milliseconds or seconds: a track over ~3 hours in seconds is unlikely, so a big total is ms
        const k = t > 10800 ? 1000 : 1;
        if (e / k !== this.elapsed) this.moved = Date.now();
        this.elapsed = e / k; this.total = t / k; this.at = Date.now();
    }
    /** The cover, whole or in parts: { totalSize, offset, coverArtId, trackId, coverArt }. */
    hmiCover(v) {
        if (!Media.front(v)) return;
        this._log('cover', v);
        const b = bytesOf(v, 0), at = Number(v.offset) > 0 ? Number(v.offset) : 0, all = Number(v.totalSize) > 0 ? Number(v.totalSize) : b ? b.length : 0;
        if (!b || !b.length || all > MAX) { this.parts = null; return; }
        const id = JSON.stringify([v.coverArtId, v.trackId, all]);
        if (!at) this.parts = { id, got: 0, list: [] };
        const p = this.parts;
        if (!p || p.id !== id || p.got !== at) return;       // a part we missed the start of
        p.list.push(b); p.got += b.length;
        if (p.got < all) return;
        this.parts = null;
        this._show(Buffer.concat(p.list).slice(0, all), 'the head unit');
    }
    /** One player's song. */
    item(inst, v) {
        this._log('player ' + inst, v);
        const list = Array.isArray(v) ? v : isObj(v) ? (Array.isArray(v.metadata) ? v.metadata : Object.keys(v).map((k) => v[k]).find((x) => Array.isArray(x) && isObj(x[0]) && x[0].key !== undefined)) : null;
        const m = {}, o = { at: Date.now(), file: '', bytes: null };
        (list || []).forEach((e) => {
            if (!isObj(e) || e.key === undefined) return;
            const raw = isObj(e.key) ? (e.key.name !== undefined ? e.key.name : e.key.value) : e.key, k = KEYS[raw] || String(raw).toUpperCase();
            if (/COVER|ARTWORK/.test(k)) {
                const b = bytesOf(e.value, 0), t = textOf(e.value, 0);
                if (b && (cover.isJpeg(b) || cover.isPng(b))) o.bytes = b; else if (/^(file:\/\/(localhost)?)?\//.test(t)) o.file = t;
            } else if (!m[k]) m[k] = textOf(e.value, 0);
        });
        o.title = m.TITLE || m.EPISODE || ''; o.artist = m.ARTIST || m.SERIES || m.PERFORMER || m.ALBUM_ARTIST || ''; o.album = m.ALBUM || '';
        if (o.title) this.players[inst] = o; else delete this.players[inst];
        this._pick();
    }

    /* ---------- which song it is ---------- */

    /** The player whose song the HMI's lines are of; without lines the one that sent last. */
    _player() {
        const l = this.lines, all = Object.keys(this.players).map((k) => this.players[k]);
        const has = l ? [l.title, l.artist, l.album].concat(l.other).map(norm).filter(Boolean) : null;
        let best = null, top = 0;
        all.forEach((p) => {
            const s = has ? (has.indexOf(norm(p.title)) >= 0 ? 4 : 0) + (p.artist && has.indexOf(norm(p.artist)) >= 0 ? 2 : 0) + (p.album && has.indexOf(norm(p.album)) >= 0 ? 2 : 0) : 1;
            if (s > top || (s && s === top && p.at > best.at)) { best = p; top = s; }
        });
        return best;
    }
    _pick() {
        const l = this.lines, p = this._player();
        let t = '', a = '', al = '';
        if (l && l.title) { t = l.title; a = l.artist || (p && p.artist) || l.other[0] || ''; al = l.album || (p && p.album) || ''; }
        else if (p) { t = p.title; a = p.artist || (l && l.artist) || ''; al = p.album || (l && l.album) || ''; }
        else if (l) {
            // no title anywhere: a line without a tag, else the artist with the album under it (never the album as the song)
            const rows = l.other.concat(l.artist || [], l.album || []);
            t = rows[0] || ''; a = l.other.length && l.artist ? l.artist : rows[1] || ''; al = l.album;
        }
        const changed = t !== this.title || a !== this.artist;
        if (changed) {
            this.log.info('song: title ' + (l && l.title ? 'from the HMI' : p ? 'from the player' : t ? 'not known, showing what there is' : 'none'));
            this.moved = 0; this.titleAt = t ? Date.now() : 0; this.done = null;
            const now = Date.now();
            if ((al || a) !== (this.album || this.artist) || !t) {
                // another record: the old cover goes, unless the new one came just before the words did
                clearTimeout(this.goneT);
                this.goneT = setTimeout(() => { if (this.coverAt < now - GRACE_MS) this._clear(); }, t ? GRACE_MS : 0);
            }
        }
        this.title = t; this.artist = a; this.album = al;
        if (p && p.bytes) { const b = p.bytes; p.bytes = null; this._show(b, 'the player'); }
        else if (p && p.file && (changed || p.file !== this.file)) this._file(p.file);
    }

    /* ---------- the cover ---------- */

    _clear() { this.sum = ''; if (this.job) this.job.cancel(); this.job = null; if (this.cover) { this.cover = null; this.onCover(null); } }
    /** The cover's file; read again a little later, as some players write the new picture over the old one. */
    _file(f) {
        this.file = f;
        let p = f.replace(/^file:\/\/(localhost)?/, '');
        try { p = decodeURIComponent(p); } catch (e) { /* as it is */ }
        const read = () => fs.stat(p, (e, st) => {
            if (e || !st.isFile() || !st.size || st.size > MAX) { this._log('cover file', e ? e.code : 'size ' + (st && st.size)); return; }
            fs.readFile(p, (e2, b) => { if (!e2 && this.file === f) this._show(b, 'a file'); });
        });
        clearTimeout(this.fileT);
        read();
        this.fileT = setTimeout(read, 1500);
    }
    _show(b, from) {
        this.coverAt = Date.now();
        let h = 5381;
        for (let i = 0, n = Math.max(1, Math.floor(b.length / 4096)); i < b.length; i += n) h = ((h * 33) ^ b[i]) >>> 0;
        const sum = b.length + ':' + h;
        if (sum === this.sum) return;
        this.sum = sum;
        if (this.job) this.job.cancel();
        const t = Date.now(), have = this.kept.find((x) => x.sum === sum);
        this.job = null;
        const done = (error) => { this.done = { from, bytes: b.length, ms: Date.now() - t, wait: this.titleAt ? Date.now() - this.titleAt : null, error: error || '' }; };
        if (have) { done(); this.cover = have.px; this.onCover(have.px); return; }
        this.job = cover.decode(b, SIDE, (e, px) => {
            this.job = null;
            done(e && e.message);
            if (e) { this.log.info('cover from ' + from + ' (' + b.length + ' bytes) not drawn: ' + e.message); return; }
            this.log.info('cover from ' + from + ': ' + b.length + ' bytes, ready in ' + (Date.now() - t) + ' ms');
            this.kept.unshift({ sum, px }); this.kept.length = Math.min(this.kept.length, KEEP);
            this.cover = px; this.onCover(px);
        });
    }
}
Media.SIDE = SIDE;
module.exports = Media;
