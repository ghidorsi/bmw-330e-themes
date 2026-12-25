'use strict';
/**
 * phev_themes.js - the colours of the plug-in hybrid themes (layouts by tools/gen_themes.py, pieces by pieces.js), merged into
 * hud_themes.js. Roles on top of the usual ones: acE / acH / acS (the accent in Electric, Hybrid and Sport), acC (charging),
 * ev and gas (the two motors), charge (energy coming back), tile (a panel or the song tile), line (outlines and what is off).
 * Every background is pure black: the panel lifts anything above it into a strong colour, and BMW's own lamps and gear letter sit in
 * black boxes that then show (car photos, Dec 25 2026).
 */
const px = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
/** c: { bg, fg, dim, line, track, tile, E, H, S } as #rrggbb; optional ev, gas, plus extra roles. */
function theme(name, c, extra) {
    const p = {};
    Object.keys(c).forEach((k) => { p[k] = px(c[k]); });
    const rgb = (k) => p[k].slice(0, 3);
    return Object.assign({
        name, fg: p.fg, dim: p.dim, track: p.track, arc: p.H, glow: 0, stripe: false,
        bar: { low: rgb('fg'), mid: [255, 210, 40], high: [255, 59, 48], midAt: 'shift' }, rev: { from: rgb('fg'), to: [255, 210, 40] },
        bg: p.bg, panel: p.tile, line: p.line, head: p.fg, ink: [12, 12, 14, 255], accent: p.H, well: p.bg,
        acE: p.E, acH: p.H, acS: p.S, acC: px('#4ade80'), ev: p.ev || p.E, gas: p.gas || px('#ffa94d'), charge: px('#4ade80'), chargeFill: px('#22a861'), eboost: px('#45d4ff'), eboostOff: px('#123a4b'), tile: p.tile,
        dusk: ['fg', 'dim'],              // the text is tinted here: Night colours dim it too
        lights: [[255, 59, 48], rgb('fg'), [255, 210, 40], [102, 178, 255]],
    }, extra ? extra(px) : null);
}
const TILES = { bg: '#000000', fg: '#f7fafd', dim: '#a4b1bf', line: '#26364a', track: '#1d2a38', tile: '#0e1722', E: '#2fd3c0', H: '#4aa8ff', S: '#ff5f42' };
const BLACK = { bg: '#000000', fg: '#f4f7fc', dim: '#a3adb9', line: '#4d5866', track: '#262d35', tile: '#18222e' };
const mk = (base, over) => Object.assign({}, base, over);

module.exports = {
    tiles: theme('Blocos', TILES),
    twin: theme('Dois mostradores', { bg: '#000000', fg: '#fbf6ee', dim: '#b9ad9d', line: '#5b5147', track: '#352e27', tile: '#17130f', E: '#5fe0b0', H: '#ffc24a', S: '#ff2f2f' }, (c) => ({ dialFace: c('#1f1b17'), dialRed: c('#e2261c'), needle: c('#ff5a22'), cream: c('#f6ecd6'), creamInk: c('#17110b'), creamDim: c('#5b4c38'), rust: c('#3d0f09'), dusk: ['fg', 'dim', 'cream'] })),
    shift: theme('Luzes de troca', mk(BLACK, { E: '#54d9ff', H: '#ffcf28', S: '#ff3528' })),
    horizon: theme('Horizonte', { bg: '#000000', fg: '#f2f8f9', dim: '#9fb0b6', line: '#40535b', track: '#24343a', tile: '#14232a', E: '#86ece4', H: '#8fc4ff', S: '#ff5236' }),
    trip: theme('Viagem', { bg: '#000000', fg: '#f4f6ff', dim: '#aab6e0', line: '#3d4f93', track: '#223374', tile: '#13225c', E: '#7ff0d4', H: '#ffd25e', S: '#ff4a4a' }),
    circuit: theme('Pista', mk(BLACK, { E: '#54d9ff', H: '#ffcf28', S: '#ff4b36' })),
    flow: theme('Fluxo', { bg: '#000000', fg: '#f2f9fa', dim: '#9cb0b8', line: '#4a5c65', track: '#22333b', tile: '#12232b', E: '#7deee4', H: '#8fc4ff', S: '#ff4f3a' }),
    music: theme('Música', { bg: '#000000', fg: '#f6f5ff', dim: '#adb2dc', line: '#454f90', track: '#26306a', tile: '#1b2456', E: '#7ff0d4', H: '#b9a0ff', S: '#ff4f55' }),
    night: theme('Noite', { bg: '#000000', fg: '#ff6a55', dim: '#c04a3a', line: '#6b241b', track: '#3a120d', tile: '#250b08', E: '#ffd3a6', H: '#ffac3d', S: '#ff3526', gas: '#ff8f3a', ev: '#ff7a68' }, () => ({ dusk: [] })),
    eighties: theme('Anos 80', { bg: '#000000', fg: '#d9efe2', dim: '#93ab9e', line: '#2f4038', track: '#13201a', tile: '#0f1a15', E: '#45d6ff', H: '#50ff9d', S: '#ff7a33' }, (c) => ({ ghost: c('#0d1813'), amber: c('#ffb433') })),
    blades: theme('Lâminas', mk(BLACK, { bg: '#000000', E: '#35d6c4', H: '#5aa9ff', S: '#ff4a3a', ev: '#35d6c4', gas: '#5aa9ff' })),
    vinyl: theme('Vinil', { bg: '#000000', fg: '#fff2e4', dim: '#cdb2b0', line: '#6a4650', track: '#43272f', tile: '#2d1720', E: '#8ee6c9', H: '#ffc95a', S: '#ff3b4a' }, (c) => ({ disc: c('#15100f'), ink: c('#2a0f16') })),
    road: theme('Estrada', { bg: '#000000', fg: '#f2f6ff', dim: '#a2b0cc', line: '#3c4c6e', track: '#22304c', tile: '#15203a', E: '#3fe0c8', H: '#5b98ff', S: '#ff6040', ev: '#3fe0c8', gas: '#ffb04a' }),
    tape: theme('Fita', { bg: '#000000', fg: '#f3e6cb', dim: '#c0ae8c', line: '#6a5b41', track: '#3a3122', tile: '#241c10', E: '#8fd6ae', H: '#f0b93e', S: '#ff3f2c' }, (c) => ({ tape: c('#efe0c2'), tapeE: c('#cfe6d3'), tapeS: c('#f2ab97'), ink: c('#1e160c'), mark: c('#e2341d') })),
    eclipse: theme('Eclipse', { bg: '#000000', fg: '#f5f8ff', dim: '#a5afc0', line: '#434d5e', track: '#28303c', tile: '#141a24', E: '#33e3c0', H: '#7f97ff', S: '#ff5a30', ev: '#33e3c0', gas: '#ffb04a' }),
    mycar: theme('Meu carro', { bg: '#000000', fg: '#f7f7f2', dim: '#aeb2b3', line: '#4a5052', track: '#2b2f31', tile: '#1d2122', E: '#45e0a8', H: '#4fa6ff', S: '#ff5236', gas: '#ffae45' }),
    bigmap: theme('Mapa grande', { bg: '#000000', fg: '#f6f9fb', dim: '#a7b3bd', line: '#46515b', track: '#2a3138', tile: '#151b21', E: '#35d6b4', H: '#2f9bff', S: '#ff3b26', ev: '#2f9bff', gas: '#ff9a3c' }, (c) => ({ go: c('#1fae5c'), plate: c('#050709'), chargeZ: c('#24856a'), evZ: c('#2368a3'), powZ: c('#666e76') })),
    calm: theme('Calma', { bg: '#000000', fg: '#fdfaf3', dim: '#b1aa9f', line: '#4d4840', track: '#2f2b26', tile: '#1f1b16', E: '#8fdccb', H: '#e6c17a', S: '#ff4f3d' }),
};
