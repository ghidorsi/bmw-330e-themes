'use strict';
/**
 * ev.js - a plug-in hybrid's electric side (330e, 530e, 545e, 745e, X3 30e, X5 45e: the "carKind" setting), for hud.js.
 *
 *   kind()      what the layout is drawn for: 'electric', 'hybrid', 'sport' (the drive mode) or 'charge' (plugged in).
 *               Layout widgets use it as "toggle": "drv=electric".
 *   raw(name)   evKw (kW, + the battery drives, - it is charged), iceKw, totKw, evSoc (%), evKwPct / iceKwPct (0..100 of
 *               each motor's peak), evAngle (the eDrive theme's gauge: degrees clockwise from 12 o'clock),
 *               powAngle (the same, even all the way on a car without an electric side)
 *   token(tok)  the texts, below
 *
 * Battery power is read-only UDS 22 from the battery unit (SME, 0x07): pack voltage x current, as Redline and eDrive read
 * it (cauliflowermossgrape/idrive7-apps, MIT, apps/redline/electrical.js: seen working on an X5 45e). NOT CHECKED ON A
 * 330e YET. Electric range: BMW's own figure has no known signal, so it is charge x the "evRangeFull" setting.
 * Without an answer every value is null and shows as "--": nothing is made up on a real car, only on demo data.
 * Plain Node 8 (the car's 8.16.2).
 */
const lang = require('./lang');

const SME = 0x07;
const VOLTS = [
    { ecu: SME, did: 'DDB4', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 600 },
    { ecu: SME, did: 'DD68', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 800 },
    { ecu: SME, did: 'DD66', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 800 },
    { ecu: SME, did: 'DDEF', bytes: 2, factor: 1, min: 150, max: 500, timeoutMs: 800 },
    { ecu: SME, did: 'E54D', bytes: 2, factor: 0.01, min: 150, max: 500, timeoutMs: 600 },
];
const AMPS = { ecu: SME, did: 'DD69', bytes: 4, factor: 0.01, signed: true, min: -800, max: 800, timeoutMs: 600 };
const ASK_MS = 400, RETRY_MS = 5000, NEVER_MS = 60000, STALE_MS = 3000;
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

/** The gauge's needle: -120..-80 charging (40 kW), -80..0 electric, 0..120 up to full power. */
function angle(evKw, totKw, c) {
    if (evKw < 0 && totKw <= 0) return -80 - Math.min(40, -evKw);
    return totKw <= c.motorKw ? -80 + 80 * Math.max(0, totKw) / c.motorKw
        : 120 * clamp((totKw - c.motorKw) / (c.totalKw - c.motorKw), 0, 1);
}

class Ev {
    /** hud: the HudApp (its car, setting(), driveMode, config, _raw). */
    constructor(hud) {
        this.hud = hud;
        this.kw = null; this.kwAt = 0;          // the last reading
        this.kwF = null;                        // smoothed, for the needle and the texts
        this.need = false;                      // a shown widget uses the battery's power
        this.ask = 0; this.miss = 0;
        this.regenKwh = 0; this.t = 0;
        this.chargeSince = 0; this.chargeSeen = 0; this.charging = false; this.socStart = null;
    }

    /** The car's peaks, by the "carKind" setting. */
    get c() {
        const k = this.hud.setting('carKind');
        if (k === 'none') { const p = (this.hud.config.engine || {}).powerKw || 285; return Object.assign({}, DEF, { engineKw: p, totalKw: p }); }
        return CARS[k] || DEF;
    }
    get _even() { const c = this.c; return this.none ? Object.assign({}, c, { motorKw: c.totalKw * 0.4 }) : c; }
    /** A car without an electric side: the engine's power is the total, and the battery unit is never asked. */
    get none() { return this.hud.setting('carKind') === 'none'; }

    /** A reading of the battery's power in kW (+ it drives); hud.js's unit loop, or the bench. */
    feed(kw) { this.kw = kw; this.kwAt = Date.now(); }

    /** A theme of its own for charging ("inCharge") needs the battery's power too: it is how the cable is noticed. */
    _wanted() { const v = this.hud.setting('byMode') === true && this.hud.setting('inCharge'); return this.need || !!(v && v !== 'same'); }
    due(now) { return !this.none && this._wanted() && now - this.ask >= (this.miss >= 4 ? (this.kwAt ? RETRY_MS : NEVER_MS) : ASK_MS); }
    /** One reading over the kit's read-only link (rd: a DidReader). */
    async read(rd) {
        this.ask = Date.now();
        // the candidate that has answered before, alone (a lost reply must not cost five time-outs); all of them until one does
        const known = this.kwAt > 0;
        const v = known ? await rd.read(VOLTS[rd.pick.hvVolts || 0]) : await rd.value('hvVolts', VOLTS);
        const a = isNum(v) ? await rd.read(AMPS) : null;
        if (!isNum(v) || !isNum(a)) {
            if (++this.miss === 4) this.hud.log.info('battery power: no answer from the battery unit (SME 0x07); asked again every ' + (known ? '5 s' : 'minute'));
            return;
        }
        if (this.miss >= 4 || this.kw === null) this.hud.log.info('battery power: ' + v.toFixed(1) + ' V, ' + a.toFixed(1) + ' A');
        this.miss = 0;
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

    /** Every engine tick: smooth the power, count what braking gave back, notice the cable. */
    tick(now) {
        const kw = this._evNow(), dt = this.t ? Math.min(500, now - this.t) : 0, d = this.hud.car.data();
        this.t = now;
        if (!isNum(kw)) this.kwF = null;
        else this.kwF = isNum(this.kwF) ? this.kwF + (kw - this.kwF) * (1 - Math.exp(-dt / 250)) : kw;
        if (isNum(kw) && kw < 0 && d.speed > 2 && !d.demo) this.regenKwh += -kw * dt / 3600000;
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
        if (name === 'totKw') { const v = ice(); if (this.none) return v; return isNum(v) && isNum(ev) ? v + Math.max(0, ev) : null; }   // half of it is no total
        if (name === 'powAngle' && this.none) { const t = this.raw('totKw'); return isNum(t) ? angle(0, t, this._even) : null; }   // one engine: an even scale
        if (name === 'evAngle' || name === 'powAngle') { const t = this.raw('totKw'); return isNum(t) ? angle(ev || 0, t, this.c) : null; }
        return null;
    }

    /** Power as the driver reads it: cv (pt, es), hp (en) or kW ("powerUnits" on kW). */
    _pw(kw) {
        if (!isNum(kw)) return '--';
        const u = this._unit();
        return String(Math.round(kw * (u === 'kW' ? 1 : u === 'hp' ? HP : CV)));
    }
    _unit() { return this.hud.setting('powerUnits') === 'kw' ? 'kW' : this.hud.setting('language') === 'en' ? 'hp' : 'cv'; }
    /** One decimal, with the language's own separator. */
    _dec(v) { const s = v.toFixed(1); return this.hud.setting('language') === 'en' ? s : s.replace('.', ','); }
    _km(soc) { return isNum(soc) ? soc / 100 * (this.hud.setting('evRangeFull') || 40) : null; }
    _dist(km) { const us = this.hud.setting('units') === 'us'; return isNum(km) ? Math.round(us ? km * 0.621371 : km) + (us ? ' mi' : ' km') : '--'; }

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
            // the marks of the power scale: half and all of the electric motor, then thirds up to both motors together
            case 'mark0': case 'mark1': case 'mark2': case 'mark3': case 'mark4': case 'mark5': {
                const i = Number(what.slice(4)), m = this._even.motorKw, kw = !i ? -40 : i < 3 ? m * i / 2 : m + (this.c.totalKw - m) * (i - 2) / 3;
                if (!i && this.none) return '';
                return String(5 * Math.round(Number(this._pw(kw)) / 5));
            }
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
Ev.DEF = DEF;
Ev.CARS = CARS;
module.exports = Ev;
