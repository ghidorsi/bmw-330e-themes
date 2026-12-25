'use strict';
/**
 * lang.js - the words a theme draws, in the driver's language: the "language" setting (pt, en, es; pt by default).
 * A layout writes {{L:<key>}}. Units (km/h, kW, bar) are not words and stay with their own tokens.
 * Plain Node 8 (the car's 8.16.2).
 */
const WORDS = {
    //            pt                     en                  es
    battery:    ['Bateria',             'Battery',          'Batería'],
    electric:   ['Elétrico',            'Electric',         'Eléctrico'],
    petrol:     ['Gasolina',            'Petrol',           'Gasolina'],
    engine:     ['Motor',               'Engine',           'Motor'],
    hybrid:     ['Híbrido',             'Hybrid',           'Híbrido'],
    evLimit:    ['Limite elétrico',     'Electric limit',   'Límite eléctrico'],
    charge:     ['Recarga',             'Charge',           'Recarga'],
    power:      ['Potência',            'Power',            'Potencia'],
    kwElectric: ['kW elétrico',         'kW electric',      'kW eléctrico'],
    recovered:  ['Recuperada',          'Recovered',        'Recuperada'],
    oil:        ['Óleo',                'Oil',              'Aceite'],
    range:      ['Autonomia',           'Range',            'Autonomía'],
    total:      ['total',               'total',            'total'],
    charging:   ['Carregando',          'Charging',         'Cargando'],
    fullIn:     ['Completa em',         'Full in',          'Completa en'],
    left:       ['Falta',               'Left',             'Falta'],
    chargeKw:   ['Potência de recarga', 'Charging power',   'Potencia de carga'],
    evRange:    ['Autonomia elétrica',  'Electric range',   'Autonomía eléctrica'],
    added:      ['Autonomia ganha',     'Added range',      'Autonomía ganada'],
    ofPower:    ['da potência',         'of full power',    'de la potencia'],
    inTotal:    ['no total',            'in total',         'en total'],
    recovering: ['recuperando',         'recovering',       'recuperando'],
    cold: ['Frio', 'Cold', 'Frío'],
    ideal: ['Ideal', 'Ideal', 'Ideal'],
    hot: ['Quente', 'Hot', 'Caliente'],
    sport: ['Sport', 'Sport', 'Sport'],
    wheels: ['Rodas', 'Wheels', 'Ruedas'],
    combined: ['Potência total', 'Total power', 'Potencia total'],
    epower: ['Potência elétrica', 'Electric power', 'Potencia eléctrica'],
    revs: ['Giros x 1000', 'Revs x 1000', 'Giros x 1000'],
    coolantW: ['Água', 'Coolant', 'Refrigerante'],
    boostW: ['Turbo', 'Boost', 'Turbo'],
    gear: ['Marcha', 'Gear', 'Marcha'],
    gforce: ['Força G', 'G force', 'Fuerza G'],
    best: ['Melhor', 'Best', 'Mejor'],
    nosong: ['Sem música', 'No music', 'Sin música'],
    // the readout slots' names (sensors.js ids)
    s_rpm: ['Giros', 'Revs', 'Giros'],
    s_boost: ['Turbo', 'Boost', 'Turbo'],
    s_torque: ['Torque', 'Torque', 'Par motor'],
    s_power: ['Potência motor', 'Engine power', 'Potencia motor'],
    s_torquePct: ['Torque', 'Torque', 'Par motor'],
    s_powerPct: ['Potência', 'Power', 'Potencia'],
    s_oil: ['Óleo', 'Oil', 'Aceite'],
    s_coolant: ['Água', 'Coolant', 'Refrigerante'],
    s_intake: ['Ar admissão', 'Intake air', 'Aire admisión'],
    s_ambient: ['Fora', 'Outside', 'Exterior'],
    s_speed: ['Velocidade', 'Speed', 'Velocidad'],
    s_gLat: ['G em curva', 'Cornering g', 'G en curva'],
    s_gLong: ['G frear/acel.', 'Brake/accel g', 'G freno/acel.'],
    s_fuel: ['Gasolina', 'Petrol', 'Gasolina'],
    s_range: ['Autonomia', 'Range', 'Autonomía'],
    s_hvSoc: ['Bateria', 'Battery', 'Batería'],
    s_evKw: ['Potência elétrica', 'Electric power', 'Potencia eléctrica'],
    s_evMotor: ['Motor elétrico', 'Electric motor', 'Motor eléctrico'],
    s_evEngine: ['Motor gasolina', 'Petrol engine', 'Motor gasolina'],
    s_evTotal: ['Potência total', 'Total power', 'Potencia total'],
    s_evRange: ['Alcance elétrico', 'Electric range', 'Alcance eléctrico'],
    s_gearN: ['Marcha', 'Gear', 'Marcha'],
    s_shiftAt: ['Trocar em', 'Shift at', 'Cambiar en'],
    s_lastShift: ['Última troca', 'Last shift', 'Último cambio'],
    s_time: ['Hora', 'Time', 'Hora'],
    s_tyrePFL: ['Pneu diant. esq.', 'Tyre front left', 'Rueda del. izq.'],
    s_tyreTFL: ['Temp. diant. esq.', 'Temp. front left', 'Temp. del. izq.'],
    s_tyrePFR: ['Pneu diant. dir.', 'Tyre front right', 'Rueda del. der.'],
    s_tyreTFR: ['Temp. diant. dir.', 'Temp. front right', 'Temp. del. der.'],
    s_tyrePRL: ['Pneu tras. esq.', 'Tyre rear left', 'Rueda tras. izq.'],
    s_tyreTRL: ['Temp. tras. esq.', 'Temp. rear left', 'Temp. tras. izq.'],
    s_tyrePRR: ['Pneu tras. dir.', 'Tyre rear right', 'Rueda tras. der.'],
    s_tyreTRR: ['Temp. tras. dir.', 'Temp. rear right', 'Temp. tras. der.'],
};
const LANGS = ['pt', 'en', 'es'];

/** The word for `key` in `lang` (pt when unknown); the key itself when there is no such word. */
function word(key, lang) {
    const w = WORDS[key];
    return w ? w[Math.max(0, LANGS.indexOf(lang))] : key;
}

const UNITS = { 'KM/H': 'km/h', MPH: 'mph', BAR: 'bar', PSI: 'psi', NM: 'Nm', 'LB-FT': 'lb-ft', KW: 'kW', HP: 'hp', KM: 'km', MI: 'mi', G: 'g' };
/** A sensor's upper case unit as people write it. */
function unit(u) { return UNITS[u] || u; }

module.exports = { word, unit, LANGS, WORDS };
