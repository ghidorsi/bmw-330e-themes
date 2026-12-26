'use strict';
/**
 * ev.js - a plug-in hybrid's electric side (330e, 530e, 545e, 745e, X3 30e, X5 45e: the "carKind" setting), for hud.js.
 *
 *   kind()      what the layout is drawn for: 'electric', 'hybrid', 'sport' (the drive mode) or 'charge' (plugged in).
 *               Layout widgets use it as "toggle": "drv=electric".
 *   raw(name)   evKw (kW, + the battery drives, - it is charged), iceKw, totKw, evSoc (%), evKwPct / iceKwPct (0..100 of
 *               each motor's peak), powAngle (the power gauges: degrees clockwise from 12 o'clock), evEnd (where the
 *               electric motor alone ends on them)
 *   boost       eBOOST now: the pedal past the kickdown click while both motors push
 *   token(tok)  the texts, below
 *
 * Battery power is read-only UDS 22 from the battery unit (SME, 0x07): pack voltage x current, as Redline and eDrive read
 * it (cauliflowermossgrape/idrive7-apps, MIT, apps/redline/electrical.js); seen working on a 2022 330e, Dec 25 2026. The
 * battery also feeds the air conditioning and the rest of the car, so the motor's power is what is left without them: none
 * while the car stands, and that draw, learned while standing, is taken off while it drives. Electric range: BMW's own figure has no known signal, so it is charge x the "evRangeFull" setting.
 * Full power (100 %) is the "fullPower" setting, or the most the car has given so far (<data>/power.json; it starts at
 * BMW's figure): a tuned car's real figure isn't known. eBOOST: the pedal position (standard OBD PID 5A or 49, read only)
 * at the highest it has ever been, with the electric motor pushing and the engine running. NOT CHECKED ON A CAR YET:
 * without a pedal answer eBOOST stays off.
 * Without an answer every value is null and shows as "--": nothing is made up on a real car, only on demo data.
 * Plain Node 8 (the car's 8.16.2).
 */
const fs = require('fs'), path = require('path');
const lang = require('./lang');

const SME = 0x07;
// one question at a time goes to the car: one that hangs (the transport busy, "response pending") must not make every other
// reading go stale, so each ends after this long whatever happens
const QUICK = { maxRetries: 3, callTimeoutMs: 1500, pendingTimeoutMs: 1500, hardTimeoutMs: 2000 };
const VOLTS = [
    { ecu: SME, did: 'DDB4', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 600, diagOpts: QUICK },
    { ecu: SME, did: 'DD68', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 800, diagOpts: QUICK },
    { ecu: SME, did: 'DD66', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 800, diagOpts: QUICK },
    { ecu: SME, did: 'DDEF', bytes: 2, factor: 1, min: 150, max: 500, timeoutMs: 800, diagOpts: QUICK },
    { ecu: SME, did: 'E54D', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 600, diagOpts: QUICK },
];
const AMPS = { ecu: SME, did: 'DD69', bytes: 4, factor: 0.01, signed: true, min: -800, max: 800, timeoutMs: 600, diagOpts: QUICK };
// accelerator pedal, % (SAE J1979): 5A relative position, 49 position D; as OBD, then as UDS F4xx
const PEDAL = ['5A', '49'].map((obd) => ({ obd, bytes: 1, factor: 100 / 255, min: 0, max: 100, timeoutMs: 300, diagOpts: QUICK }))
    .concat(['F45A', 'F449'].map((did) => ({ did, bytes: 1, factor: 100 / 255, min: 0, max: 100, timeoutMs: 300, diagOpts: QUICK })));
const PEDAL_MIN = 70, PEDAL_NEAR = 1.2, PEDAL_STALE_MS = 1500;    // the click: this far down, and this close to the highest seen
const LEARN_MS = 600, LEARN_MAX = 2, SAVE_MS = 5000;              // full power: held this long; at most this many times BMW's figure
const ASK_MS = 400, RETRY_MS = 2000, NEVER_MS = 60000, AGAIN_MS = 1000, EARLY_MS = 10000, EARLY_FOR_MS = 300000, STALE_MS = 15000, VOLTS_MS = 8000;
// what the battery gives besides the motor (air conditioning, heater, the 12 V side), kW: learned while the car stands
const AUX_START = 0.5, AUX_MAX = 9, STILL_KMH = 1;
const CHARGE_AFTER_MS = 3000, CHARGE_GONE_MS = 10000;
// each family's peak power in kW (electric motor, engine, both) from BMW's press data, and the battery's usable kWh, a
// guess for all but the X5 (BMW gives 12.0 gross; only the "full in" time while charging uses it). "carKind" setting;
// "none": no electric side, the engine's scale is config.engine's peak.
const DEF = { motorKw: 80, engineKw: 135, totalKw: 215, batteryKwh: 10.4 };
const CARS = {
    four: DEF,
    six: { motorKw: 80, engineKw: 210, totalKw: 290, batteryKwh: 10.4 },
    x5: { motorKw: 83, engineKw: 210, totalKw: 290, batteryKwh: 21.6 },
};
const CV = 1.35962, HP = 1.34102;
const isNum = (v) => typeof v === 'number' && isFinite(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The power gauges' needle: -120..-80 charging (40 kW), -80..90 none to full power, the end of the eBOOST zone (94..124). */
const ZERO = -80, FULL = 90, BOOST = [94, 124];
function angle(evKw, totKw, c, boost) {
    if (boost) return BOOST[1] - 3;
    if (evKw < 0 && totKw <= 0) return ZERO - Math.min(40, -evKw);
    return ZERO + (FULL - ZERO) * clamp(totKw / c.totalKw, 0, 1);
}

class Ev {
    /** hud: the HudApp (its car, setting(), driveMode, config, _raw). */
    constructor(hud) {
        this.hud = hud;
        this.kw = null; this.kwAt = 0;          // the last reading
        this.kwF = null;                        // the motor's (or what goes into the battery), smoothed, for the needle and the texts
        this.aux = AUX_START;                   // what else the battery feeds, kW
        this.volts = null; this.voltsAt = 0; this.born = Date.now();
        this.need = false;                      // a shown widget uses the battery's power
        this.ask = 0; this.miss = 0;
        this.regenKwh = 0; this.t = 0;
        this.boost = false; this.needPedal = false;
        this.pedal = null; this.pedalAt = 0; this.pedalAsk = 0; this.pedalMiss = 0; this.pedalKnown = false;
        this.frozen = false;                    // the bench: learn nothing
        this.held = {};                         // the lowest power of the last LEARN_MS, per motor
        this.file = hud.ctx && hud.ctx.dataDir ? path.join(hud.ctx.dataDir, 'power.json') : null;
        this.peak = { kind: null, engineKw: 0, totalKw: 0, pedal: 0 }; this.dirtyAt = 0;
        try { const p = this.file && JSON.parse(fs.readFileSync(this.file, 'utf8')); if (p) Object.keys(this.peak).forEach((k) => { if (isNum(p[k]) || k === 'kind') this.peak[k] = p[k]; }); } catch (e) { /* none yet */ }
        this.chargeSince = 0; this.chargeSeen = 0; this.charging = false; this.socStart = null;
    }

    /** BMW's peaks, by the "carKind" setting. */
    get _factory() {
        const k = this.hud.setting('carKind');
        if (k === 'none') { const p = (this.hud.config.engine || {}).powerKw || 285; return Object.assign({}, DEF, { engineKw: p, totalKw: p }); }
        return CARS[k] || DEF;
    }
    /** The car's own peaks: "fullPower" (cv), or what it has shown over BMW's. */
    get c() {
        const f = this._factory, set = Number(this.hud.setting('fullPower')) || 0, m = this.none ? 0 : f.motorKw, p = this.peak;
        if (set > 0) { const t = set / CV; return Object.assign({}, f, { totalKw: t, engineKw: Math.max(f.engineKw * 0.5, t - m) }); }
        if (p.kind !== (this.hud.setting('carKind') || 'four')) return f;
        const e = Math.max(f.engineKw, p.engineKw);
        return Object.assign({}, f, { engineKw: e, totalKw: Math.max(f.totalKw, p.totalKw, this.none ? e : 0) });
    }
    /** Forget the learned full power and pedal travel. */
    forget() { this.peak = { kind: null, engineKw: 0, totalKw: 0, pedal: 0 }; this.held = {}; this._save(); this.hud.log.info('full power: forgotten, learning again'); }
    _save() {
        this.dirtyAt = 0;
        if (this.file) try { fs.writeFileSync(this.file, JSON.stringify(this.peak)); } catch (e) { this.hud.log.warn('full power: cannot save (' + e.message + ')'); }
    }
    /** A power held for LEARN_MS over the known peak becomes the peak. The eBOOST's extra isn't part of the 100 %. */
    _learn(now) {
        if (this.frozen || this._demo()) { this.held = {}; return; }
        const kind = this.hud.setting('carKind') || 'four', f = this._factory;
        if (this.peak.kind !== kind) { this.peak = { kind, engineKw: 0, totalKw: 0, pedal: this.peak.pedal }; }
        const see = (key, v) => {
            if (!isNum(v) || v <= Math.max(f[key], this.peak[key]) || v > f[key] * LEARN_MAX) { delete this.held[key]; return; }
            const h = this.held[key] || (this.held[key] = { at: now, v });
            h.v = Math.min(h.v, v);
            if (now - h.at < LEARN_MS) return;
            this.peak[key] = Math.round(h.v * 10) / 10; delete this.held[key];
            if (!this.dirtyAt) this.dirtyAt = now;
            this.hud.log.info('full power: ' + key + ' now ' + this.peak[key] + ' kW');
        };
        see('engineKw', this.raw('iceKw'));
        see('totalKw', this.boost || this._kick(now) ? null : this.raw('totKw'));
        if (this.dirtyAt && now - this.dirtyAt >= SAVE_MS) this._save();
    }

    /** A reading of the pedal, %; the highest one so far is the floor, past the click. */
    feedPedal(v) {
        this.pedal = v; this.pedalAt = Date.now();
        if (!this.frozen && v > this.peak.pedal + 0.3) { this.peak.pedal = Math.round(v * 10) / 10; if (v >= PEDAL_MIN && !this.dirtyAt) this.dirtyAt = this.t || 1; }
    }
    _kick(now) { return isNum(this.pedal) && Date.now() - this.pedalAt < PEDAL_STALE_MS && this.pedal >= Math.max(PEDAL_MIN, this.peak.pedal - PEDAL_NEAR); }
    pedalDue(now) {
        return !this.none && this.needPedal && this._engineOn() && now - this.pedalAsk >= (this.pedalMiss >= 4 ? (this.pedalKnown ? RETRY_MS : NEVER_MS) : ASK_MS);
    }
    async readPedal(rd) {
        this.pedalAsk = Date.now();
        const v = this.pedalKnown ? await rd.read(PEDAL[rd.pick.pedal || 0]) : await rd.value('pedal', PEDAL);
        if (this.hud.health) this.hud.health.read('pedal', isNum(v), ((rd.raws || {})[rd.key ? rd.key(PEDAL[rd.pick.pedal || 0]) : ''] || {}).why);
        if (!isNum(v)) { if (++this.pedalMiss === 4) this.hud.log.info('pedal position: no answer; eBOOST stays off'); return; }
        if (!this.pedalKnown) this.hud.log.info('pedal position: ' + v.toFixed(0) + ' %');
        this.pedalKnown = true; this.pedalMiss = 0;
        this.feedPedal(v);
    }
    _engineOn() { const r = this.hud.car.data().rpm; return isNum(r) && r > 300; }
    /** On past the click with the electric motor pushing; off when either ends. */
    _boostNow(now) {
        if (this.none || !isNum(this.kwF)) return false;
        const c = this.c, push = this.kwF > c.motorKw * (this.boost ? 0.1 : 0.25);
        if (this._demo()) return push && this._mode() === 'sport' && (this.raw('totKw') || 0) > c.totalKw * 0.8;
        return push && this._engineOn() && this._kick(now);
    }
    /** A car without an electric side: the engine's power is the total, and the battery unit is never asked. */
    get none() { return this.hud.setting('carKind') === 'none'; }

    /** A reading of the battery's power in kW (+ it drives); hud.js's unit loop, or the bench. */
    feed(kw) { this.kw = kw; this.kwAt = Date.now(); }

    /** A theme of its own for charging ("inCharge") needs the battery's power too: it is how the cable is noticed. */
    _wanted() { return this.need || [this.hud].concat(this.hud.followers || []).some((h) => { const v = h.setting('byMode') === true && h.setting('inCharge'); return !!(v && v !== 'same'); }); }
    due(now) { return !this.none && this._wanted() && now - this.ask >= (this.miss >= 4 ? (this.kwAt ? AGAIN_MS : now - this.born < EARLY_FOR_MS ? EARLY_MS : NEVER_MS) : ASK_MS); }
    /** One reading over the kit's read-only link (rd: a DidReader). */
    async read(rd) {
        this.ask = Date.now();
        // the candidate that has answered before, alone (a lost reply must not cost five time-outs); all of them until one does
        const known = this.kwAt > 0;
        // the voltage hardly moves: one still fresh is used again, so most readings are a single question
        let v = known && this.ask - this.voltsAt < VOLTS_MS ? this.volts : null;
        if (v === null) {
            v = known ? await rd.read(VOLTS[rd.pick.hvVolts || 0]) : await rd.value('hvVolts', VOLTS);
            if (isNum(v)) { this.volts = v; this.voltsAt = this.ask; } else if (known && isNum(this.volts)) v = this.volts;
        }
        const a = isNum(v) ? await rd.read(AMPS) : null;
        if (!isNum(v) || !isNum(a)) {
            const r = rd.raws && rd.key ? rd.raws[rd.key(isNum(v) ? AMPS : VOLTS[rd.pick.hvVolts || 0])] : null;
            if (this.hud.health) this.hud.health.read('power', false, r && r.why);
            if (++this.miss === 4) this.hud.log.info('battery power: no answer from the battery unit (SME 0x07' + (r && r.why ? ', ' + r.why : '') + '); asked again every ' + (known ? '1 s' : 'so often'));
            return;
        }
        if (this.miss >= 4 || this.kw === null) this.hud.log.info('battery power: ' + v.toFixed(1) + ' V, ' + a.toFixed(1) + ' A');
        this.miss = 0;
        if (this.hud.health) this.hud.health.read('power', true);
        this.feed(-v * a / 1000);
    }

    _demo() { return this.hud.car.data().demo; }
    /** The demo drive has one engine only: share the power its speed needs between the two motors, by drive mode. */
    _demoSplit() {
        const d = this.hud.car.data(), v = Math.max(0, d.speed || 0) / 3.6;
        if (this.none) return [0, Math.max(0, Math.min(this.c.engineKw, (1700 * 9.81 * (d.gLong || 0) + 200 + 0.4 * v * v) * v / 1000))];
        const p = (1900 * 9.81 * (d.gLong || 0) + 200 + 0.4 * v * v) * v / 1000, k = this._mode();
        if (p < 0) return [Math.max(-40, p * 0.6), 0];
        const share = k === 'electric' ? 1 : k === 'sport' ? 0.37 : 0.3;
        const ev = Math.min(this.c.motorKw, p * share);
        return [ev, k === 'electric' ? 0 : Math.min(this.c.engineKw, p - ev)];
    }
    _mode() {
        const h = this.hud;
        return h.drivePhev === 'electric' ? 'electric' : h.driveMode === 'sport' ? 'sport' : 'hybrid';
    }
    kind() { return this.charging ? 'charge' : this._mode(); }

    _evNow() {
        if (this.none) return null;
        if (this._demo()) return this._demoSplit()[0];
        return isNum(this.kw) && Date.now() - this.kwAt < STALE_MS ? this.kw : null;
    }

    /** The motor's share of the battery's power: none while standing (that is the air conditioning and the like, learned
     *  here), the learned draw taken off while driving. What goes into a standing car's battery stays as it is. */
    _motorOf(kw, dt) {
        if (this._demo()) return kw;
        const sp = this.hud.car.data().speed;
        // (the heater or the compressor may have stopped since: with the engine off at most half of the reading is taken off, so
        // the bar doesn't fall to nothing while the car drives on the battery)
        if (isNum(sp) && sp > STILL_KMH) return kw < 0 ? kw - this.aux : this._engineOn() ? Math.max(0, kw - this.aux) : kw - Math.min(this.aux, kw / 2);
        if (kw <= 0) return kw;
        if (!this._engineOn() && kw <= AUX_MAX) this.aux += (kw - this.aux) * (1 - Math.exp(-dt / 2000));
        return kw > AUX_MAX ? kw - this.aux : 0;                        // pulling away before the speed shows
    }

    /** Every engine tick: smooth the power, count what braking gave back, notice the cable. */
    tick(now) {
        const kw = this._evNow(), dt = this.t ? Math.min(500, now - this.t) : 0, d = this.hud.car.data();
        this.t = now;
        const m = isNum(kw) ? this._motorOf(kw, dt) : null;
        if (m === null) this.kwF = null;
        else { this.kwF = isNum(this.kwF) ? this.kwF + (m - this.kwF) * (1 - Math.exp(-dt / (this.hud._glides && this.hud._glides() ? 150 : 250))) : m; if (!m && Math.abs(this.kwF) < 0.3) this.kwF = 0; }
        if (isNum(kw) && kw < 0 && d.speed > 2 && !d.demo) this.regenKwh += -kw * dt / 3600000;
        this.boost = this._boostNow(now);
        this._learn(now);
        // plugged in: standing in P, engine off, power going into the battery for a while
        const still = !d.demo && !(d.speed > 1) && !(d.rpm > 300) && d.stage === 'P';
        const into = still && isNum(kw) && kw < -0.3;
        if (into) { this.chargeSeen = now; if (!this.chargeSince) this.chargeSince = now; } else if (!this.charging) this.chargeSince = 0;
        if (!this.charging && into && now - this.chargeSince >= CHARGE_AFTER_MS) { this.charging = true; this.socStart = this.hud._raw('hvSoc'); }
        else if (this.charging && (!still || now - this.chargeSeen > CHARGE_GONE_MS)) { this.charging = false; this.chargeSince = 0; }
    }

    raw(name) {
        const h = this.hud, ev = this.kwF;
        if (name === 'evSoc') return this.none ? null : h._raw('hvSoc');
        if (name === 'evKw') return ev;
        if (name === 'evKwPct') return isNum(ev) ? Math.max(0, ev) / this.c.motorKw * 100 : null;
        const ice = () => {
            if (this._demo()) return this._demoSplit()[1];
            const d = h.car.data(), rpm = h._raw('rpm');
            return isNum(d.torque) && isNum(rpm) ? (rpm > 300 ? Math.max(0, d.torque) * rpm / 9549 : 0) : null;
        };
        if (name === 'iceKw') return ice();
        if (name === 'iceKwPct') { const v = ice(); return isNum(v) ? v / this.c.engineKw * 100 : null; }
        if (name === 'totKwPct') { const v = this.raw('totKw'); return isNum(v) ? v / this.c.totalKw * 100 : null; }
        if (name === 'totKwPctBar') { const v = this.raw('totKwBar'); return isNum(v) ? v / this.c.totalKw * 100 : null; }
        if (name === 'totKw') { const v = ice(); if (this.none) return v; return isNum(v) && isNum(ev) ? v + Math.max(0, ev) : null; }   // half of it is no total
        // the power gauges' bars and needles: the engine's part alone while the battery's reading is missing (they don't vanish)
        if (name === 'totKwBar') { const t = this.raw('totKw'); return isNum(t) ? t : this.kwAt || this._demo() ? ice() : null; }
        if (name === 'powAngle') { const t = this.raw('totKwBar'); return isNum(t) ? angle(this.none ? 0 : ev || 0, t, this.c, this.boost) : null; }
        if (name === 'evEnd') return this.none ? ZERO : ZERO + (FULL - ZERO) * this.c.motorKw / this.c.totalKw;
        return null;
    }

    /** Power as the driver reads it: cv (pt, es), hp (en) or kW ("powerUnits" on kW). */
    _pw(kw) {
        if (!isNum(kw)) return '--';
        const u = this._unit();
        return String(Math.round(kw * (u === 'kW' ? 1 : u === 'hp' ? HP : CV)));
    }
    _unit() { return this.hud.setting('powerUnits') === 'kw' ? 'kW' : this.hud.setting('language') === 'en' ? 'hp' : 'cv'; }
    /** The gauges with an eBOOST zone show power as a share of the car's own full power, or in cv / hp / kW ("powerShow"). */
    get _share() { return this.hud.setting('powerShow') !== 'units'; }
    _pct(name) { const v = this.raw(name); return isNum(v) ? String(Math.min(100, Math.round(v))) : '--'; }
    _s(name, kw) {
        if (this._share) { const v = this._pct(name); return v === '--' ? v : v + '%'; }
        const v = this._pw(kw); return v === '--' ? v : v + ' ' + this._unit();
    }
    /** One decimal, with the language's own separator. */
    _dec(v) { const s = v.toFixed(1); return this.hud.setting('language') === 'en' ? s : s.replace('.', ','); }
    _km(soc) { return isNum(soc) ? soc / 100 * (this.hud.setting('evRangeFull') || 40) : null; }
    _dist(km) { const us = this.hud.setting('units') === 'us'; return isNum(km) ? Math.round(us ? km * 0.621371 : km) + (us ? ' mi' : ' km') : '--'; }

    /** Energy comes back and nothing drives. */
    _back() { const t = this.raw('totKw'); return isNum(this.kwF) && this.kwF < -1 && !(t > 0.5); }

    /** {{ev:<what>}}: the value with its unit, ready to draw. */
    token(what) {
        const h = this.hud, soc = this.raw('evSoc');
        switch (what) {
            case 'soc': return isNum(soc) ? Math.round(soc) + '%' : '--';
            case 'range': return this._dist(this._km(soc));
            case 'rangeN': return this._dist(this._km(soc)).replace(/ .*/, '');
            case 'motorN': return this._pw(isNum(this.kwF) ? Math.max(0, this.kwF) : null);
            case 'engineN': return this._pw(this.raw('iceKw'));
            case 'totalU': { const v = this._pw(this.raw('totKw')); return v === '--' ? v : v + ' ' + this._unit(); }
            case 'kwU': return this.token('kw') + ' kW';
            case 'socRange': return this.token('soc') + ' \u00b7 ' + this.token('range');
            case 'rpm': return isNum(h._raw('rpm')) ? h._token('rpm') + ' rpm' : '--';
            case 'boost': { const v = h._token('boost'); return v === '--' ? v : v + ' ' + lang.unit(h._token('u:pressure')); }
            case 'coolant': { const v = h._token('coolant'); return v === '--' ? v : v + ' ' + h._token('u:temp'); }
            case 'mode': {                  // BMW's own names, as its buttons and menu have them
                if (h.driveMode === 'sport') return h.driveVariant === 'plus' ? (this.none ? 'Sport Plus' : 'XtraBoost') : h._token('L:sport');
                if (h.driveMode === 'eco') return 'Eco Pro';
                if (h.drivePhev === 'battery') return 'Battery Control';
                if (h.drivePhev) return h._token('L:' + h.drivePhev);
                return h.driveVariant === 'adaptive' ? 'Adaptive' : this.none ? 'Comfort' : h._token('L:hybrid');
            }
            // the marks of the power scale: fifths of full power
            case 'mark0': case 'mark1': case 'mark2': case 'mark3': case 'mark4': case 'mark5': {
                const i = Number(what.slice(4));
                return String(this._share ? 20 * i : 5 * Math.round(Number(this._pw(this.c.totalKw * i / 5)) / 5));
            }
            case 'half': return String(this._share ? 50 : 5 * Math.round(Number(this._pw(this.c.totalKw / 2)) / 5));
            // share of full power, or cv / hp / kW: "28%", "78 cv"; past the click "100%+"
            case 'totalS': return this.boost && this._share ? '100%+' : this._s('totKwPct', this.raw('totKw'));
            case 'totalN': return this._share ? (this.boost ? '100+' : this._pct('totKwPct')) : this.token('total');
            case 'totalL': return this._share ? '% ' + h._token('L:ofPower') : this._unit() + ' ' + h._token('L:total');
            case 'motorS': return this._s('evKwPct', isNum(this.kwF) ? Math.max(0, this.kwF) : null);
            case 'motorB': return this.boost ? 'eBOOST' : this.token('motorS');
            case 'engineS': return this._s('iceKwPct', this.raw('iceKw'));
            case 'modeB': return this.boost ? 'eBOOST' : this.token('mode');
            case 'flowB': return this.boost ? 'eBOOST' : this.token('flow');
            case 'eboost': return this.boost ? 'eBOOST' : '';
            // the Stream: both motors' power together, or what comes back while nothing drives
            case 'streamN': return this._back() ? String(Math.round(-this.kwF)) : this.token('total');
            case 'streamL': return this._back() ? 'kW ' + h._token('L:recovering') : this._unit() + ' ' + h._token('L:inTotal');
            case 'battery': return isNum(this.kwF) && this.kwF < -1 ? '+' + Math.round(-this.kwF) + ' kW' : this.token('motor');
            case 'eng1': return this._engineOn() ? this.token('rpm') : this.token('fuelRange');
            case 'eng2': return this._engineOn() ? this.token('fuelRange') : '';
            // the turbo dial's marks, every 0.5 bar
            case 'bar0': case 'bar1': case 'bar2': case 'bar3': case 'bar4': {
                const b = Number(what.slice(3)) / 2;
                return !b ? '0' : lang.unit(h._token('u:pressure')) === 'psi' ? String(Math.round(b * 14.504)) : this._dec(b);
            }
            case 'barU': return h._token('L:boostW') + ' ' + lang.unit(h._token('u:pressure'));
            case 'chargeZone': return this.none ? '' : h._token('L:charge');
            case 'kw': { const v = this.kwF; return isNum(v) ? String(Math.round(v) || 0) : '--'; }
            case 'motor': return this._pw(isNum(this.kwF) ? Math.max(0, this.kwF) : null) + ' ' + this._unit();
            case 'engine': return this._pw(this.raw('iceKw')) + ' ' + this._unit();
            case 'total': return this._pw(this.raw('totKw'));
            case 'unit': return this._unit();
            case 'regen': return this._dec(this._demo() ? 0.6 : this.regenKwh) + ' kWh';
            case 'fuelRange': return this._dist(h._raw('range'));
            case 'oil': { const v = h._token('oil'); return v === '--' ? v : v + ' ' + h._token('u:temp'); }
            case 'outside': { const v = h._token('ambientN'); return v === '--' ? v : v + ' ' + h._token('u:temp'); }
            case 'chargeKw': return isNum(this.kwF) ? this._dec(Math.max(0, -this.kwF)) + ' kW' : '--';
            case 'left': {
                if (!isNum(soc) || !isNum(this.kwF) || this.kwF > -0.3) return '--';
                const m = Math.round((100 - soc) / 100 * this.c.batteryKwh / -this.kwF * 60);
                return Math.floor(m / 60) + ' h ' + ('0' + m % 60).slice(-2);
            }
            case 'added': return isNum(soc) && isNum(this.socStart) ? '+' + this._dist(this._km(Math.max(0, soc - this.socStart))) : '--';
            case 'flow': {                  // what moves the car now (the word under the gear)
                const L = (k) => h._token('L:' + k), ice = this.raw('iceKw'), ev = this.kwF;
                if (isNum(ev) && ev < -1) return L('charge');
                const e = isNum(ice) && ice > 0.5, m = isNum(ev) && ev > 1;
                return e && m ? L('hybrid') : e ? L('engine') : m ? L('electric') : '';
            }
            default: return '--';
        }
    }
}

Ev.angle = angle;
Ev.BOOST = BOOST;
Ev.DEF = DEF;
Ev.CARS = CARS;
Ev.QUICK = QUICK;
module.exports = Ev;
