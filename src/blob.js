// You: a body of water. A stand-in, drawn just well enough to read, but it plays by the valley's rules. It weighs what it
// holds, it takes that water out of the pools and gives it back, and what it throws lands in the same simulation.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL, stuffGLSL } from './ground.js';
import { crestU } from './crest.js';
import { makeGeyser } from './geyser.js';
import { makeRibbon } from './ribbon.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const radius = v => Math.cbrt(v * 3 / (4 * Math.PI)), LEAST = .07, START = .42, MOST = 5.2; // cubic metres held: 26 cm, 46 cm and 107 cm across the half
const GRAV = 18, DROP = 14, SPEED = 17; // a little heavier than the world, so jumps are quick; how thrown water falls, and how fast it leaves

export function makeBlob({ U, water, ground, drift, scene, over, shadow, phone, onPlop, onGush = () => {} }) {
  const at = ground.feet, rock = ground.rock, b = { grip: 0, gn: [0, 1, 0], p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], vol: START, r: radius(START), m: START * 1000, I: 1, state: 2, big: true, set: { p: [0, 0, 0] }, ground: false, wet: 0, deep: 0, eta: -99, climb: 0, full: false, thirst: 0, surf: 0, head: 0, lean: 0, U: 0, touch: false, glide: 0, charge: 0, boom: 0, jet: 0, pull: 0, on: false, spin: 0, size: 0, form: 0, rise: 0, fit: 2, wave: 0, heavy: 0, glow: 0, chain: 0 };
  const gobs = []; let coyote = 0, squash = 0, squashV = 0, jig = 0, gap = 0, sip = 0, wasWet = 0, still = 0, surfing = false, spent = false, veer = 0, dry = 0, up = 0, fan = 0, air = 0;
  // the water here: read back from the simulation, and past its edge worked out from the swell
  const near = (x, z) => { const q = ground.inner(x, z), w = q > 0 ? water.near(x, z) : null; if (q >= 1 || q > 0 && !w) return w; const g = at(x, z), y = g < 0 ? water.level(x, z, g) : -99, h = Math.max(0, y - g); if (!w) return h > 0 ? { h, x: 0, z: 0, y } : { h: 0, x: 0, z: 0, y: -99 }; return w.h > 0 && h > 0 ? { h: mix(h, w.h, q), x: w.x * q, z: w.z * q, y: mix(y, w.y, q) } : w; };
  // ---- the lie of the land against a ball: the floor under it, and walls beside it
  const DIR = [...Array(12)].map((_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
  function hold(o, r, hit) {
    for (let pass = 0; pass < 3; pass++) { let pen = 0, n = null; const [x, y, z] = o.p, mid = at(x, z);
      if (mid > y - r * .2) { if (mid - y > r + 1.2) { o.p = [...o.last]; o.v = [0, 0, 0]; return; } o.p[1] = Math.min(mid + r, y + .25); hit([0, 1, 0]); continue; }
      const test = (ox, oz) => { const g = at(x + ox, z + oz); if (g > y) return; const d = Math.hypot(ox, g - y, oz), k = r - d; if (k > pen) { pen = k; n = [-ox / d, (y - g) / d, -oz / d]; } };
      test(0, 0); for (const [c, s] of DIR) { test(c * r * .4, s * r * .4); test(c * r * .75, s * r * .75); }
      for (const [c, s] of DIR) if (at(x + c * r, z + s * r) > y) { let a = 0, e = r; for (let i = 0; i < 5; i++) { const m = (a + e) / 2; if (at(x + c * m, z + s * m) > y) e = m; else a = m; } if (r - e > pen) { pen = r - e; n = [-c, 0, -s]; } }
      if (!n || pen < .001) break; for (let i = 0; i < 3; i++) o.p[i] += n[i] * pen; const vn = dot(o.v, n); if (vn < 0) for (let i = 0; i < 3; i++) o.v[i] -= n[i] * vn; hit(n, -vn); } }
  function stones(r, hit) { for (let i = 0; i < 2; i++) { const c = rock.touch(b.p, r); if (!c) return; const n = c.n, k = r - c.d; for (let j = 0; j < 3; j++) b.p[j] += n[j] * k; const vn = dot(b.v, n); if (vn < 0) for (let j = 0; j < 3; j++) b.v[j] -= n[j] * vn; hit(c.s[1] > n[1] ? c.s : n, Math.max(0, -vn)); } }

  // ---- thrown and gathered water. kind 0 flies and lands, 1 is being drawn in, 2 is only spray
  const gob = (kind, p, v, vol, seen = vol) => { if (gobs.length > 110) { if (kind === 2) return; const i = gobs.findIndex(g => g.kind === 2); if (i >= 0) gobs.splice(i, 1); } gobs.push({ kind, p: [...p], v: [...v], vol, r: radius(seen), t: 0, last: [...p] }); };
  const spray = (p, n, k, size) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = .3 + .7 * Math.random(); gob(2, [p[0], p[1] + .06, p[2]], [Math.cos(a) * k * q * .6, k * (.5 + .7 * Math.random()), Math.sin(a) * k * q * .6], 0, size * (.4 + Math.random())); } };
  function land(g, wet) { const f = Math.hypot(...g.v); water.give(g.p[0], g.p[2], Math.max(.55, g.r * 1.2), g.vol); if (wet) { const e = Math.min(5, .8 * f * g.r * 2); water.u.uPoke.value[1].set(g.p[0], g.p[2], Math.max(.8, g.r * 2.2), -e); water.u.uPokeV.value[1].set(g.v[0] * 1.3, g.v[2] * 1.3, 0, 0); stir = .10; } spray(g.p, 3 + g.r * 14 | 0, Math.min(5, 1.5 + f * .17), g.vol * .012 + .0002); if (g.r > .13) onPlop(f * g.r * .8, g.p); }
  let stir = 0;
  function fly(dt) { for (let i = gobs.length - 1; i >= 0; i--) { const g = gobs[i]; g.t += dt; g.last = [...g.p]; let dead = g.t > 7 || g.p[1] < -34;
      if (g.kind === 1) { const e = [0, 1, 2].map(k => b.p[k] - g.p[k]), D = Math.hypot(...e), k = 1 - Math.exp(-dt * (4 + g.t * 16)), sp = 9 + g.t * 14; for (let j = 0; j < 3; j++) g.v[j] += (e[j] / (D || 1) * sp - g.v[j]) * k; if (D < b.r + .1 || g.t > 1.6) { b.vol += g.vol; jig = Math.min(1, jig + .10); dead = true; } }
      else g.v[1] -= DROP * dt;
      for (let j = 0; j < 3; j++) g.p[j] += g.v[j] * dt;
      if (g.kind !== 1 && !dead) { const h = at(g.p[0], g.p[2]), w = near(g.p[0], g.p[2]), wet = w ? w.h > .03 && g.p[1] < w.y : h < 0 && g.p[1] < 0;
        if (g.kind === 2) dead = g.t > .9 || g.p[1] < h || wet; else { if (drift.strike(g, dt) || wet || g.p[1] < h + g.r * .3) { land(g, wet); dead = true; } } }
      if (dead) gobs.splice(i, 1); } }
  const can = v => b.vol - v >= LEAST;
  // send water to a point: work out the arc that gets it there
  function toss(aim, vol, spread) { if (!can(vol)) return false; const o = [b.p[0], b.p[1] + b.r * .3, b.p[2]], e = [aim[0] - o[0], aim[1] - o[1], aim[2] - o[2]], H = Math.hypot(e[0], e[2]) || .01, s2 = SPEED * SPEED, q = s2 * s2 - DROP * (DROP * H * H + 2 * e[1] * s2); let a;
    if (aim.sky || q < 0) a = Math.max(aim.sky ? Math.atan2(e[1], H) + .06 : .7, -1.5); else a = Math.atan2(s2 - Math.sqrt(q), DROP * H); const c = Math.cos(a) / H, d = [e[0] * c, Math.sin(a), e[2] * c], j = () => (Math.random() - .5) * spread;
    const r = radius(vol), k = b.r * .7 + r; gob(0, o.map((v, i) => v + d[i] * k), d.map(v => v * SPEED + j()), vol); b.vol -= vol; const kick = SPEED * vol / b.vol * (b.ground ? .35 : 1.9); for (let i = 0; i < 3; i++) b.v[i] -= d[i] * Math.min(kick, 5); jig = Math.min(1, jig + .25); squashV -= 1.2; return true; }
  // where the nearest good water is, leaning towards the way you look
  function source(fx, fz) { const here = near(b.p[0], b.p[2]); if (here && here.h > .05 && here.y > b.p[1] - b.r - .5) return [b.p[0], here.y, b.p[2], here.h, true]; let best = null, m = -1e9; for (let i = 0; i < 40; i++) { const a = i * 2.39996, d = .7 + 8.3 * Math.sqrt((i + .5) / 40), x = b.p[0] + Math.cos(a) * d, z = b.p[2] + Math.sin(a) * d, w = near(x, z); if (!w || w.h < .05) continue; const s = Math.min(w.h, .6) * 5 - d * .45 + (Math.cos(a) * fx + Math.sin(a) * fz) * 1.6 - Math.max(0, Math.abs(w.y - b.p[1]) - 3); if (s > m) { m = s; best = [x, w.y, z, w.h, false]; } } return best; }

  // ---- surfing: a hill of water raised under you and driven along. Over water it feeds you, over dry land it is made of what you hold
  const TOP = 17, DRY = 11.5;
  // the longer you ride the bigger the wave, most of all while you carve. Let go and it breaks, and throws you clear
  let cliff = 0, boil = 0;
  const cr = { x: 0, z: 0, dx: 0, dz: 1, hx: 0, hz: 1, b0: 0, lag: 0, U: 0, A: 0, brk: 0, gone: 0, s: 0, on: false }, trail = [];
  function loose() { const s = Math.min(1, b.size), more = b.size - s; if (!b.touch || s < .12 || b.climb) return; const dx = Math.sin(b.head), dz = -Math.cos(b.head); b.v = [dx * b.U * .82, 5 + 9.5 * s + 4.5 * more, dz * b.U * .82]; b.p[1] += .3; b.jet = .35; b.boom = .25 + .6 * s; squashV += 8; jig = 1; peak = b.p[1]; onGush(.3 + .6 * s, b.p); onPlop(3 + 5 * s, b.p);
    const W = 1.5 + 3.5 * s, n = (phone ? 40 : 150) * (.4 + .6 * s); for (let i = 0; i < n; i++) { const o = (Math.random() + Math.random() - 1) * W, k = Math.random(); puff([b.p[0] - dz * o + dx * (1 + k), b.p[1] + .2 + .8 * s * Math.random(), b.p[2] + dx * o + dz * (1 + k)], [dx * b.U * (.5 + .6 * k) - dz * o * .5, 2 + 6 * s * Math.random(), dz * b.U * (.5 + .6 * k) + dx * o * .5], .02 + .05 * Math.random(), .9, 11, .8); } }
  // how big a wave there is room for here: none taller than the channel is wide, and only a low one where the water stands in steps
  function room(dt) {
    const dx = Math.sin(b.head), dz = -Math.cos(b.head), x = b.p[0], z = b.p[2], lv = b.eta > -90 ? b.eta : b.p[1], river = at(x, z) > -.2, open = (a, o) => { const X = x + dx * a - dz * o, Z = z + dz * a + dx * o; if (at(X, Z) > (river ? lv : 0) - .25) return false; const w = near(X, Z); return !w || !river || w.h > .1 && Math.abs(w.y - lv) < 1.1; };
    let half = 24; for (const s of [-1, 1]) for (let o = 2; o < 13; o += 1.5) if (!open(0, o * s) || !open(3, o * s)) { half = Math.min(half, o); break; } let fit = half > 13 ? 2 : clamp((half - 2) / 5.5, .1, 2); if (!open(5, 0) || !open(9, 0) || !open(-5, 0)) fit = Math.min(fit, .4);
    b.fit += (fit - b.fit) * (1 - Math.exp(-dt * (fit < b.fit ? 7 : 1.6))); b.wave = Math.min(b.size, b.fit);
  }
  function crest(dt) {
    const hx = Math.sin(b.head), hz = -Math.cos(b.head), ride = surfing && !b.ground && dry < .1 && (b.touch || air < .5), C = crestU; b.form += ((ride && !b.climb ? 1 : 0) - b.form) * (1 - Math.exp(-dt * (ride ? 7 : 16)));
    if (surfing) { cr.brk = 0; const K = water.u.uWaveK.value, full = surfing && !b.climb && air < .7 && dry < .15 ? (.45 + 3.9 * b.wave) * (1 - cliff) : 0; cr.A += (full - cr.A) * (1 - Math.exp(-dt * (full > cr.A ? 4.5 : 2.2)));
      // it stands square across your path, swings round a little after you in a turn, and its outer shoulder rises
      cr.b0 += (clamp(-b.spin * .20, -.32, .32) - cr.b0) * (1 - Math.exp(-dt * 3)); cr.lag += (clamp(b.spin * .13, -.24, .24) - cr.lag) * (1 - Math.exp(-dt * 4)); const a = b.head - cr.lag; cr.hx = hx; cr.hz = hz; cr.dx = Math.sin(a); cr.dz = -Math.cos(a); cr.x = b.p[0] + hx * b.U * .05 - cr.dx * .12 * cr.A; cr.z = b.p[2] + hz * b.U * .05 - cr.dz * .12 * cr.A; cr.U = b.U; cr.s = b.wave; }
    else if (cr.A > .03) { cr.brk = Math.min(1, cr.brk + dt * 2.4); cr.A *= Math.exp(-dt * (.9 + 2.2 * cr.brk)); cr.U *= Math.exp(-dt * .9); cr.x += (cr.hx * cr.U + cr.dx * 3 * (1 - cr.brk)) * dt; cr.z += (cr.hz * cr.U + cr.dz * 3 * (1 - cr.brk)) * dt; const K = water.u.uWaveK.value; K.w = cr.U * clamp(cr.A * 1.4 - .3, 0, 1); water.u.uWave.value.set(cr.x, cr.z, cr.hx, cr.hz); if (cr.A < .04) { cr.A = 0; K.w = 0; } }
    cr.gone += cr.U * dt; cr.on = cr.A > .03; b.rise = cr.A; C.uCrA.value.set(cr.x, cr.z, cr.dx, cr.dz); C.uCrB.value.set(cr.A, 2.4 + 3.1 * cr.s, 2.6 + 1.2 * b.r + 3.2 * cr.s + 2.6 * Math.max(0, cr.s - 1) + 1.6 * cr.brk, cr.brk); C.uCrC.value.set(cr.s, cr.gone, cr.on ? 1 : 0, 0); C.uCrD.value.set(cr.b0, 0);
    // the light inside, and the tail it draws behind it
    const T = U.uTime.value, y = b.p[1] + .10 + cr.A * .50, n = cr.on ? -.05 * cr.A : 0, head = [b.p[0] + hx * .35 + cr.dx * n, y, b.p[2] + hz * .35 + cr.dz * n]; if (!trail.length || b.form < .02) { trail.length = 0; for (let i = 0; i < 7; i++) trail.push([...head]); } trail[0] = head;
    for (let i = 1; i < 7; i++) { const a = trail[i - 1], c = trail[i], d = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), l = .34 + .10 * cr.s; if (d > l) for (let k = 0; k < 3; k++) c[k] = a[k] + (c[k] - a[k]) * l / d; }
    trail.forEach((c, i) => { const w = i * .05, ph = T * 7 - i * .9; C.uCore.value[i].set(c[0] - hz * Math.sin(ph) * w, c[1] + Math.cos(ph * .8) * w * .6 - i * .02, c[2] + hx * Math.sin(ph) * w, b.form * (i ? 1 - i / 7.5 : 1)); });
    // where a big one's lip comes down the water bursts up again, ahead of it, high enough to see over the crest
    if (cr.on && cr.s > .9 && !cr.brk) { boil += dt * (phone ? 260 : 1700) * ease(.9, 1.7, cr.s); while (boil > 1) { boil--; const o = (Math.random() + Math.random() - 1) * C.uCrB.value.z * .8, t = cr.A * (1.15 + .5 * Math.random()) - o * o * .07 / C.uCrB.value.z, x = cr.x + cr.dx * t - cr.dz * o, z = cr.z + cr.dz * t + cr.dx * o, w = near(x, z), lv = w ? w.y : b.eta > -90 ? b.eta : 0; if (w ? w.h < .2 : at(x, z) > lv - .3) continue; const f = Math.random() ** 1.5, out = 2 + 5 * Math.random(); puff([x, lv + cr.A * .45 * Math.random(), z], [cr.hx * cr.U + cr.dx * out - cr.dz * (Math.random() - .5) * 5, (5 + 12 * f) * Math.min(1.2, .4 + .45 * cr.s), cr.hz * cr.U + cr.dz * out + cr.dx * (Math.random() - .5) * 5], .06 + .24 * Math.random() ** 3, .3, 12, .8 + .2 * Math.random()); } }
    // wind tears drops off the edge and they fall behind
    if (cr.on && cr.A > .3) { fan += dt * (phone ? 80 : 320) * Math.min(2.6, cr.A) * (cr.brk ? 1.6 : 1); while (fan > 1) { fan--; const W = C.uCrB.value.z, o = (Math.random() + Math.random() - 1) * W * 1.15, t = -o * o * .07 / W + .9 * cr.A * Math.random() * ease(.8, 1.4, cr.s), x = cr.x + cr.dx * t - cr.dz * o, z = cr.z + cr.dz * t + cr.dx * o, w = near(x, z); if (!w || w.h < .2) continue; const e = Math.exp(-((Math.abs(o) / W) ** 3.2)); puff([x, w.y + cr.A * e * .95, z], [cr.hx * cr.U * (.45 + .4 * Math.random()) - cr.dx * 2, (.6 + 3.6 * Math.random() ** 2) * (.6 + Math.min(1.4, cr.s)), cr.hz * cr.U * (.45 + .4 * Math.random()) - cr.dz * 2], .018 + .035 * Math.random(), .8, 9, .7 + .3 * Math.random()); } }
  }
  const sea = (x, z) => at(x, z) < -1.1; // the big wave needs open water
  function begin(inp) { if (!inp.surf) { if (surfing && !spent) loose(); spent = surfing = false; b.pull = 0; b.size = 0; return; } if (spent || surfing) return; if (!sea(b.p[0], b.p[2]) || b.wet < .1 && b.p[1] > 2.5) { if (b.wet > .1 || b.ground) { b.thirst = 5; spent = true; } return; } const f = Math.hypot(b.v[0], b.v[2]); b.head = Math.hypot(inp.x, inp.z) > .2 ? Math.atan2(inp.x, -inp.z) : f > 3 ? Math.atan2(b.v[0], -b.v[2]) : Math.atan2(inp.lx, -inp.lz); b.U = Math.max(5, b.v[0] * Math.sin(b.head) - b.v[2] * Math.cos(b.head)); veer = 0; surfing = true; b.size = .25; air = cliff = 0; cr.b0 = cr.lag = 0; squashV += 4; jig = Math.min(1, jig + .3); onPlop(2, b.p); }
  function wave(dt, inp) {
    b.surf += ((surfing ? 1 : 0) - b.surf) * (1 - Math.exp(-dt * (surfing ? 5 : 3.5))); b.lean += ((surfing ? clamp(b.spin * .42, -.9, .9) : 0) - b.lean) * (1 - Math.exp(-dt * 7)); const K = water.u.uWaveK.value; b.on = surfing; if (!surfing) { if (cr.A <= .03) K.w = 0; return; }
    const dx = Math.sin(b.head), dz = -Math.cos(b.head), x = b.p[0], z = b.p[2]; if (at(x + dx * 2, z + dz * 2) > -.5) { loose(); surfing = b.on = false; spent = true; b.size = 0; return; } /* it breaks on the shore, and you run on */ const d = 3.6 + b.r * 2, a = near(x + dx * d, z + dz * d), low = b.p[1] - at(x, z) < 2.6 + b.r; if (a) dry = a.h < .05 ? dry + dt : a.h > .15 ? 0 : dry;
    // forward builds it, back lets it down, and otherwise it stays as big as you made it
    { const wet = a && a.h > .3 && air < .5, up = inp.push || 0, down = inp.slow || 0; b.size = clamp(b.size + dt * (dry > .15 ? -.5 : b.climb ? 0 : (wet ? up * (b.size < 1 ? .38 : .28) : 0) - down * .7), .15, 2); }
    if (dry > .08 && low && !b.climb) { const c = Math.min(b.vol - LEAST, (.14 + .13 * b.vol) * dt); b.vol -= c; water.give(x, z, 1, c); if (b.vol < LEAST + .004) { spent = true; surfing = false; b.thirst = 3; } }
    else if (a && a.h > .3 && b.touch && b.vol < 1.05) { const v = Math.min(1.05 - b.vol, .26 * dt); b.vol += v; water.give(x - dx * 2.2, z - dz * 2.2, 1.2, -v); }
    if (b.climb && !up) { onPlop(6, b.p); jig = 1; for (let i = 0; i < (phone ? 80 : 260); i++) { const o = (Math.random() * 2 - 1) * (1.5 + 2.4 * b.r), k = Math.random(); puff([x - dz * o + dx * .3 * b.r, b.p[1] - .8 + 1.6 * k, z + dx * o + dz * .3 * b.r], [-dx * (1 + 3 * Math.random()) - dz * o * 1.2, 2 + 7 * Math.random(), -dz * (1 + 3 * Math.random()) + dx * o * 1.2], .02 + .06 * Math.random() ** 2); } } // it bursts against a wall
    up = b.climb ? .5 : Math.max(0, up - dt); air = b.touch || b.ground ? 0 : air + dt; const steep = ease(.9, 2.4, Math.max(at(x + dx * 3, z + dz * 3), at(x + dx * 5, z + dz * 5), at(x + dx * 7, z + dz * 7)) - b.p[1]); cliff += (steep - cliff) * (1 - Math.exp(-dt * 2.5)); water.u.uWave.value.set(x + dx * b.U * .05, z + dz * b.U * .05, dx, dz); K.set((.95 + 1.25 * b.r) * (.75 - .25 * Math.min(1, b.size)), (1.9 + 1.3 * b.r) * (1 + .35 * Math.min(1, b.size)), (1.7 + 2.2 * b.r) * (1 + .7 * b.wave), air > .18 || b.climb ? 0 : b.U * b.surf * (1 - steep));  // it dies down before a cliff
  }
  // ---- the geyser. Hold to draw the water in under you, let go and it throws you up. In the air it first drives you down, and the
  // further you fell the higher you go. In a pool the water is the pool's; on dry land it is yours. All of it comes down again somewhere
  const gey = makeGeyser({ U, over, phone }), HIGH = 27; let load = -1, wasG = false, slam = false, fuse = 0, power = 0, peak = 0, due = [];
  function gush(dt, inp) {
    const on = !!inp.geyser, press = on && !wasG; wasG = on; const down = b.ground || coyote > 0 || b.wet > .25 || (surfing && b.touch) || b.climb; if (down && !slam && fuse <= 0) peak = b.p[1]; else peak = Math.max(peak, b.p[1]);
    b.jet = Math.max(0, b.jet - dt); b.boom *= Math.exp(-dt * 3.2);
    if (press && fuse <= 0 && load < 0) { if (down) load = 0; else if (!slam) { slam = true; b.v[0] *= .35; b.v[2] *= .35; b.v[1] = Math.min(b.v[1], -13); squashV -= 3; onGush(.25, b.p); } }
    if (load >= 0) { load = Math.min(1, load + dt / .75); squashV -= 34 * dt * (.5 + load); jig = Math.max(jig, load * .75); if (!on) { power = 8 + 9 * load; fuse = .05; load = -1; } }
    if (slam) { b.v[1] += (-31 - b.v[1]) * (1 - Math.exp(-dt * 13)); if (down || b.wet > .02) { slam = false; power = clamp(8 + .8 * (peak - b.p[1]), 8, HIGH); fuse = .07; b.v = [0, 0, 0]; squashV -= 9; jig = 1; crown(power, 0); } }
    b.charge = Math.max(0, load); const P = water.u.uPoke.value[1], V = water.u.uPokeV.value[1];
    if (load > .1 && b.wet > .1) { P.set(b.p[0], b.p[2], 1.5 + b.r, .8 * load); V.set(0, 0, 0, 0); stir = .05; } // it heaps up under you while you wait
    if (fuse > 0) { fuse -= dt; if (fuse <= 0) burst(power, inp); }
    due = due.filter(d => { if ((d.t -= dt) > 0) return true; gob(0, d.p, d.v, d.vol, d.vol * .06); return false; });
    // while it is fed it throws up spray all the way along
    for (const o of gey.live) { const A = o.v / 18; o.puffs = (o.puffs || 0) + dt * (phone ? 90 : 230) * Math.max(0, 1 - .5 * o.t / A); while (o.puffs > 1) { o.puffs--; const s = Math.random() * Math.min(o.t, o.feed), [y, v, age, v0] = gey.at(o, s); if (y < -.1 || age * 18 > v0 * 1.7) continue; const a = Math.random() * 6.283, old = age * 18 / v0, q = o.R * (.75 + .45 * Math.random() + .8 * Math.max(0, old - .6)), k = .5 + 1.5 * Math.random() + old * 1.4, at3 = [o.x + o.dx * age + Math.cos(a) * q, o.y + y, o.z + o.dz * age + Math.sin(a) * q]; puff(at3, [o.dx + Math.cos(a) * k, v * .85, o.dz + Math.sin(a) * k], (.22 + .75 * Math.random() ** 3) * (.7 + .5 * o.R), .45, 14, .30 + .45 * Math.random()); if (Math.random() < .4) gob(2, at3, [o.dx + Math.cos(a) * k * 1.3, v * .9 + 1, o.dz + Math.sin(a) * k * 1.3], 0, .0002 + .003 * Math.random() ** 4); } }
    gey.step(dt);
  }
  // a ring of water thrown outwards
  function crown(h, rise) { const y = b.eta > -90 && b.wet > 0 ? b.eta : b.p[1] - b.r * .8, n = phone ? 60 : 190, s = 2.5 + h * .26; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = s * (.6 + .7 * Math.random()), q = b.r * (.6 + .6 * Math.random()); puff([b.p[0] + Math.cos(a) * q, y + .1, b.p[2] + Math.sin(a) * q], [Math.cos(a) * k, (1.5 + 3.5 * Math.random()) * (1 + rise), Math.sin(a) * k], .018 + .05 * Math.random() ** 2, 1.1, 9, .7 + .3 * Math.random()); }
    for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, k = s * (.5 + .8 * Math.random()); gob(2, [b.p[0] + Math.cos(a) * b.r, y + .15, b.p[2] + Math.sin(a) * b.r], [Math.cos(a) * k, 2.5 + 4 * Math.random(), Math.sin(a) * k], 0, .0006 + .004 * Math.random() ** 2); } }
  function burst(h, inp) {
    const w = near(b.p[0], b.p[2]), wall = stuck, pool = w && w.h > .28 && !wall, x = b.p[0], z = b.p[2], y = pool ? w.y : wall || rock.touch(b.p, b.r + .3) ? b.p[1] - b.r : at(x, z), rad = 1.5; if (wall) { stuck = false; regrip = .6; for (let i = 0; i < 3; i += 2) b.v[i] += gn[i] * 5; } h = Math.min(HIGH, h * (radius(START) / b.r) ** .2); let vol;
    if (pool) { vol = Math.min(6.3 * rad * rad * w.h * .45, 1 + .13 * h); water.give(x, z, rad, -vol); } else { vol = Math.min(b.vol - LEAST, (.05 + .085 * b.vol) * (.6 + h / 20)); if (vol < .02) { b.thirst = 4; h = 3; vol = Math.max(0, vol); } b.vol -= vol; }
    const v = Math.sqrt(36 * h), L = Math.hypot(inp.x, inp.z), go = surfing ? 0 : 1.5 + h * .16; b.v[1] = v; if (L > .2) { b.v[0] += inp.x / L * go; b.v[2] += inp.z / L * go; } if (pool) b.p[1] = Math.max(b.p[1], y - b.r * .3); b.ground = false; coyote = 0; b.jet = .4; b.glide = 0; b.boom = Math.min(1, .35 + h / 30); squashV += 10; jig = 1; peak = b.p[1];
    const R = Math.min(pool ? .42 + .013 * h : .34 + .010 * h, .8), o = gey.fire(x, y, z, h * (pool ? .84 : .68), R, b.v[0] * .10, b.v[2] * .10); if (h < 4) gey.live.pop(); crown(h, .6); onGush(Math.min(1, .3 + h / 26), b.p);
    const n = phone ? 8 : 18; for (let i = 0; i < n && vol > 0; i++) { const a = i * 2.39996, s = .8 * (i + .5) / n * o.feed, v0 = o.v * (1 - .88 * (s / o.feed) ** 1.5), age = v0 / 18 * (.55 + .7 * Math.random()), k = .6 + 2.2 * Math.random(); due.push({ t: s + age, vol: vol / n, p: [x + Math.cos(a) * R, y + Math.max(.3, v0 * age - 9 * age * age), z + Math.sin(a) * R], v: [o.dx + Math.cos(a) * k, (v0 - 18 * age) * .8, o.dz + Math.sin(a) * k] }); }
    const P = water.u.uPoke.value[1]; if (w && w.h > .05) { P.set(x, z, 1.9, -Math.min(7, 2 + h * .25, w.h * 5)); water.u.uPokeV.value[1].set(0, 0, 0, 0); stir = .16; } } // and a ring runs out across the water
  // fine spray, too small to be drops
  const MN = phone ? 700 : 3600, mp = new Float32Array(MN * 3), mv = new Float32Array(MN * 3), ma = new Float32Array(MN * 2).fill(9), md = new Float32Array(MN * 3), mo = new Float32Array(MN); let mi = 0;
  function puff(p, v, size, drag = 1.7, pull = 6.5, thick = 1) { md[mi * 3] = drag; md[mi * 3 + 1] = pull; mo[mi] = thick; mp.set(p, mi * 3); mv.set(v, mi * 3); ma[mi * 2] = 0; ma[mi * 2 + 1] = size; mi = (mi + 1) % MN; }
  function drift2(dt) { for (let i = 0; i < MN; i++) { if (ma[i * 2] > 1) continue; const k = Math.exp(-dt * md[i * 3]); ma[i * 2] += dt / 1.05; mv[i * 3] *= k; mv[i * 3 + 2] *= k; mv[i * 3 + 1] = mv[i * 3 + 1] * k - md[i * 3 + 1] * dt; for (let j = 0; j < 3; j++) mp[i * 3 + j] += mv[i * 3 + j] * dt; } mG.attributes.position.needsUpdate = mG.attributes.aM.needsUpdate = mG.attributes.aO.needsUpdate = true; }
  const mG = new THREE.BufferGeometry(); mG.setAttribute('position', new THREE.BufferAttribute(mp, 3).setUsage(THREE.DynamicDrawUsage)); mG.setAttribute('aO', new THREE.BufferAttribute(mo, 1).setUsage(THREE.DynamicDrawUsage)); mG.setAttribute('aM', new THREE.BufferAttribute(ma, 2).setUsage(THREE.DynamicDrawUsage));
  { const m = new THREE.Points(mG, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U }, transparent: true, depthWrite: false, vertexShader: `${common}in vec2 aM;in float aO;uniform vec2 uRes;out vec3 vL;out vec2 vS;out float vA,vR,vD;void main(){vec3 vP=position;vec4 p=projectionMatrix*viewMatrix*vec4(vP,1);gl_Position=p;vR=float(gl_VertexID)*2.39;float t=aM.x;vA=t>=1.?0.:smoothstep(0.,.06,t)*pow(1.-t,1.4)*smoothstep(1.2,3.,p.w)*aO;vS=(mat3(viewMatrix)*normalize(uL+vec3(0,.6,0))).xy*vec2(1,-1);vD=smoothstep(.42,.34,aM.y);float px=aM.y*mix(.8+2.6*t,1.5-.6*t,vD)*projectionMatrix[1][1]*uRes.y/p.w*.5;gl_PointSize=vA<=0.?0.:min(uRes.y*.22,max(px,1.6*vD));vA*=mix(1.,min(1.,px/1.6),vD);if(vA<=0.)gl_Position=vec4(2,2,2,1);else{vec3 V=normalize(vP-uEye);float c=dot(V,uL);vL=air((uSun*.3183*shadeFar(vP)*(1.05+1.6*pow(sat(c),6.))+amb(vec3(0,1,0)))*.92,vP);}}`,
      fragmentShader: `precision highp float;uniform sampler2D tFoam;in vec3 vL;in vec2 vS;in float vA,vR,vD;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;float c=cos(vR),s=sin(vR);vec3 f=texture(tFoam,mat2(c,s,-s,c)*q*.17+vR*.137).rgb;float a=vA*smoothstep(1.,.05,r+.55*(f.b-.5))*mix(.12+.62*f.r+.25*f.g,1.,vD);if(a<.01)discard;o=vec4(vL*(.80+.34*dot(q,vS)+.5*(f.b-.5)),min(a,.9));}` })); m.frustumCulled = false; m.renderOrder = 6; over.add(m); }
  function ride(h, inp, w, g, L) {
    const slow = inp.slow || 0, tug = b.pull * (1 - Math.exp(-h * 6)); b.pull -= tug; veer += ((inp.steer || 0) * (1.9 - .3 * b.size + .9 * slow) - veer) * (1 - Math.exp(-h * 7)); b.head += veer * h + tug; b.spin = veer + tug / h;  const dx = Math.sin(b.head), dz = -Math.cos(b.head), x = b.p[0], z = b.p[2], wet = w && w.h > .05, y = wet ? w.y : g, rise = (at(x + dx, z + dz) - at(x - dx, z - dz)) / 2;
    let top = (dry > .15 ? DRY : TOP - 2 + 7 * Math.min(1, b.wave) + 2.5 * Math.max(0, b.wave - 1)) * (1 - .5 * slow); if (!b.climb && !wet) top *= 1 - clamp(rise, -.8, .6) * .5; b.U += (top - b.U) * (1 - Math.exp(-h * (b.U < top ? 1.7 : .8)));
    const q = 1 - Math.exp(-h * (b.touch || b.ground ? 9 : 2.5)); b.v[0] += (dx * b.U - b.v[0]) * q; b.v[2] += (dz * b.U - b.v[2]) * q;
    const e = y + b.r * (wet ? -.42 : .8) - b.p[1]; b.touch = wet && e > -.22 && b.jet <= 0; if (b.touch) { b.v[1] += (clamp(e, -.4, 2.4) * 95 - b.v[1] * 12) * h; coyote = .12; } else b.v[1] -= GRAV * (b.v[1] < 0 ? 1.1 : .9) * h; }

  // ---- moving. You have weight and speed, and the world trades one for the other. Hold dive, and you are heavy: you plunge, and drive
  // yourself faster under the water, and let go to curve
  // back to the top. Jump throws you up out of it, higher for speed and depth. Going down gives speed, going up takes it, a clean dive
  // keeps it. Curves turn you rather than stop you.
  let turnV = 0, airT = 0, holdT = 0, deepest = 0, armed = false, wasIn = false, landed = 9, sank = 0, steep = 0; const face = [0, 0];
  // struck a face: what speed there was runs on along it, less the more squarely it was struck
  function bend(n, f) { const t = Math.hypot(...b.v), all = Math.hypot(t, f); if (f < 1 || all < 4) return; const s = f / all, keep = clamp(1.12 - s * .95, .2, 1); if (n[1] < .45) { if (s > .5) b.v[1] = Math.max(b.v[1], all * keep * (s - .5) * 2); return; } const go = Math.max(t, all * keep); if (n[1] > .93 && s > .6) return; for (let i = 0; i < 3; i++) b.v[i] *= go / (t || 1); }
  const tip = (to, rate) => { const v = b.v, hs = Math.hypot(v[0], v[2]), sp = Math.hypot(hs, v[1]); if (sp < .5) return; const a = Math.atan2(v[1], hs), e = clamp(to - a, -rate, rate), c = sp * Math.cos(a + e), thin = hs < .8; v[0] = (thin ? face[0] : v[0] / hs) * c; v[2] = (thin ? face[1] : v[2] / hs) * c; v[1] = sp * Math.sin(a + e); }; // turn the way it is going up or down, and keep the speed
  function flow(h, inp, w, g, dep, cx, cz, L) {
    // two buttons, and each does what it says wherever you are. Jump is always up and at once. Dive is always down, over water deep enough for it
    const wide = dep > 1.05, wetNow = dep > .1 && b.jet <= 0 && b.p[1] < b.eta + b.r * .35; buf -= h; plunge -= h; jumpT += h; leapT -= h; inT += h; if (wetNow && !wasIn && b.v[1] < -3) inT = 0;
    if (buf > 0 && !slam && load < 0 && leapT <= 0) { if (wide && (wetNow || coyote > 0 && !b.ground)) { leap(); buf = 0; } else if (b.ground || coyote > 0 || wetNow) { jump(dep); mode = 'jump'; buf = 0; } }
    if (inp.dive && mode !== 'spent' && wide && leapT <= 0 && (wetNow || b.v[1] < 0 || plunge > 0)) { mode = 'dive'; flung = false; } if (mode === 'dive' && !wide && b.ground) { mode = 'spent'; armed = false; deepest = 0; }
    const v = b.v, x = b.p[0], z = b.p[2], y = b.p[1], hold = mode === 'dive' && !slam && load < 0, inW = dep > .1 && b.jet <= 0 && y < b.eta + b.r * .35, under = inW && b.deep > b.r * .7; let hs = Math.hypot(v[0], v[2]); const sp0 = Math.hypot(hs, v[1]);
    holdT = hold ? holdT + h : 0; airT = inW || b.ground ? 0 : airT + h; landed += h; sank = under ? sank + h : 0; b.heavy += ((hold ? 1 : 0) - b.heavy) * (1 - Math.exp(-h * 10)); if (sank < 1.5 && b.deep < 5.5) b.glide = .3; // the view stays above for a quick dive
    b.etaS = b.etaS === undefined || b.eta < -90 || Math.abs(b.etaS - b.eta) > 1.5 ? b.eta : b.etaS + (b.eta - b.etaS) * (1 - Math.exp(-h * 14));
    // which way: speed is kept and only its direction turns
    let want = 0; if (L > .1) { const a = Math.atan2(v[0], -v[2]), to = Math.atan2(inp.x, -inp.z); let d = to - a; d = Math.atan2(Math.sin(d), Math.cos(d)); const back = Math.abs(d) > 2.2;
      if (hs < 2.5 || back) { const k = (inW || b.ground ? hs > 2.5 ? 17 : 15 : 5) * L * h; v[0] += inp.x / (L || 1) * k; v[2] += inp.z / (L || 1) * k; } else { const W = mix(3.4, 1.75, ease(5, 24, hs)) * (inW || b.ground ? 1 : .62) * (hold && inW ? 1.25 : 1); want = clamp(d * 2.6, -W, W); } }
    turnV += (want - turnV) * (1 - Math.exp(-h * 9)); { const c = Math.cos(turnV * h), s = Math.sin(turnV * h), a = v[0]; v[0] = a * c - v[2] * s; v[2] = v[2] * c + a * s; } b.spin = turnV; b.lean += (clamp(turnV * .42 * Math.min(1, hs / 9), -.9, .9) - b.lean) * (1 - Math.exp(-h * 7));
    // push on: easily up to a cruise. Anything faster was earned, and fades slowly
    hs = Math.hypot(v[0], v[2]); const wetland = dep > .04, cruise = inW ? under ? 14 : 13 : wetland ? 13 : 10.5, on = inW || b.ground || landed < .16; if (on) { const sp = Math.hypot(...v); let k = 0; if (L > .1 && hs >= 2.5) k = sp < cruise ? 26 * L * (1 - sp / cruise) + 1.5 * L : -(sp - cruise) * (inW ? .16 : .22) - Math.max(0, sp - 25) * .9; else if (L <= .1) k = -sp * (inW ? .55 : .8) - (b.ground && !inW ? 1.2 : 0); if (sp > .01) { const m = Math.max(0, 1 + k * h / sp); for (let i = 0; i < 3; i++) if (i !== 1 || under) v[i] *= m; } if (inW) { const c = (L > .1 ? .25 : 1) * h; v[0] += (cx - (L > .1 ? 0 : v[0])) * c * (L > .1 ? .6 : 1); v[2] += (cz - (L > .1 ? 0 : v[2])) * c * (L > .1 ? .6 : 1); } }
    // what lies ahead: a step, a bank, a boulder. Its foot is a curve, and the curve sends you up it
    if (hs > 1.5) { face[0] = v[0] / hs; face[1] = v[2] / hs; } else if (L > .1) { face[0] = inp.x / Math.hypot(inp.x, inp.z); face[1] = inp.z / Math.hypot(inp.x, inp.z); }
    const dx = face[0], dz = face[1]; let m = -9, fed = false; if (hs > 3 || steep > 0) for (let d = .7; d <= Math.max(1.7, hs * .2); d += .55) { const X = x + dx * d, Z = z + dz * d, G = at(X, Z); let q = G + b.r * .75; if (!hold) { const a = near(X, Z); if (a && a.h > .08) q = Math.max(q, a.y - b.r * .5); if (a && a.h > .02 && Math.hypot(a.x, a.z) > .15) fed = true; } m = Math.max(m, (q - y) / d); }
    const ramp = leapT <= 0 && m > .3 && (on || airT < .25) && m > v[1] / (hs || 1) + .12 || steep > 0 && m > .4; if (ramp) { tip(Math.atan(Math.min(m, 3.5)), Math.min(14, Math.hypot(...v) / 1.4) * h); if (m > .9) steep = .4; if (fed && m > .6) v[1] += GRAV * 1.2 * h; } // where water falls it helps you up, as it does a salmon
    steep -= h; if (!ramp && steep > 0 && !inW && L > .1 && v[1] > 0 && !b.climb && at(x + dx * 1.3, z + dz * 1.3) < y && at(x + dx * 2.4, z + dz * 2.4) < y + .4) tip(.42, 9 * h); // and the lip turns you forward again
    // up a wall, wherever water runs down it
    b.climb = 0; if (L > .3 && b.hug > 0) { const n = b.wall, fx = -n[0], fz = -n[2]; if (inp.x * fx + inp.z * fz > -.1 * L) for (const d of [.5, 1.1, 1.8]) { const a = near(x + fx * (b.r + d), z + fz * (b.r + d)); if (a && a.h > .02 && Math.hypot(a.x, a.z) > .15 && at(x + fx * (b.r + d), z + fz * (b.r + d)) > y - b.r * .5) { b.climb = 1; steep = .5; v[1] += (Math.max(11, v[1]) - v[1]) * (1 - Math.exp(-h * 9)); v[0] += fx * 14 * h; v[2] += fz * 14 * h; break; } } } b.hug -= h;
    if (inW) {
      if (!wasIn && v[1] < -3 && leapT <= 0) enter(hold, sp0); flung = false; if (inT > .3 && !clean && leapT <= 0) b.chain = 0;
      if (leapT > 0) { v[1] += (Math.max(leapV, v[1]) - v[1]) * (1 - Math.exp(-h * 24)); coyote = 0; }
      else if (hold) { armed = true; deepest = Math.max(deepest, b.deep); const c = y - b.r * 1.1 - g, down = c < .15 ? 0 : -Math.min(1.0, .25 + c * .55); if (hs < 1.5) v[1] += (-5 - v[1]) * (1 - Math.exp(-h * 5)); else { tip(Math.max(down, Math.atan(m)), 5.2 * h); const sp = Math.hypot(...v), kick = 15 * ease(1.3, .5, holdT) * clamp(1 - (sp - 12) / 16, 0, 1.2); for (let i = 0; i < 3; i++) v[i] *= 1 + kick * h / (sp || 1); } }
      else if (armed && b.deep > b.r && sp0 > 4) { tip(clamp((b.deep - b.r * .6) * .3, .05, .55), 5 * h); v[1] += 3 * h; } // let go and it curves up to the top, and runs on along it
      else { const e = b.etaS - b.r * .30 - y; if (!ramp && !b.climb) v[1] += (clamp(e, -.5, 2.2) * 80 - v[1] * (e > 1 ? 7 : 12)) * h; if (b.deep < b.r) armed = false, deepest = 0; if (hs < 6 || y > b.eta - b.r) coyote = .12; }
    } else {
      if (wasIn && leapT > 0) { v[1] = Math.max(v[1], leapV); leapT = 0; flung = true; leave(); } if (b.ground) flung = false;
      if (!b.climb) v[1] -= GRAV * (hold ? 2.1 : flung ? v[1] > 0 ? inp.jump ? 1.1 : 2.3 : 1.6 : mode === 'jump' && inp.jump && v[1] > 0 && jumpT < .32 ? .5 : 1) * (b.ground ? .9 : 1) * h; if (hold && airT > .05 && hs > 1) tip(-1.05, 1.6 * h);
      if (b.ground) { if (!hold) armed = false, deepest = 0; landed = 0; } else if (landed < .14 && jumpT > .3 && !armed && !ramp && v[1] < 3 && y - g < b.r + .5) v[1] = Math.min(v[1], Math.max(v[1] - 26 * h, hs * (at(x + dx * .6, z + dz * .6) - at(x - dx * .6, z - dz * .6)) / 1.2)); // it clings over small bumps
      if (airT > .3 && !hold) { armed = false; deepest = 0; }
    }
    wasIn = inW; b.touch = false; b.U = Math.max(5, hs);
  }
  // a jump: higher the longer you hold it, and a little more with a run-up
  let mode = '', wasD = false, wasJ = false, buf = 0, plunge = 0, jumpT = 9;
  // the leap: straight up out of the water from wherever you are in it. How high comes from how fast you go and how deep you start.
  // Press it just as you touch down and you skip on like a flat stone, a little faster each time
  let leapT = 0, leapV = 0, inT = 9, flung = false, clean = false;
  function leap() { const v = b.v; let hs = Math.hypot(v[0], v[2]); if (hs > 3 && b.deep > b.r * 1.2) { const to = Math.max(hs, .92 * Math.hypot(hs, v[1])); v[0] *= to / hs; v[2] *= to / hs; hs = to; } /* the speed of a dive goes with you, wherever it was pointing */ const skip = inT < .22 && hs > 5; let H = 2.2 + .075 * hs + Math.min(4.4, Math.max(0, b.deep - b.r * .5) * 1.0); if (skip) { const k = Math.max(1, Math.min(hs + 2.2, 27) / hs); v[0] *= k; v[2] *= k; H += .5; b.chain++; b.glow = 1; } leapV = Math.sqrt(2 * GRAV * 1.1 * H); leapT = 1.4; mode = ''; armed = false; deepest = 0; clean = false; jumpT = 0; inT = 9; b.ground = false; coyote = 0; squashV += 9; jig = 1; if (b.p[1] > b.eta + b.r * .35) { v[1] = Math.max(v[1], leapV); leapT = 0; flung = true; leave(); } }
  function jump(dep) { const hs = Math.hypot(b.v[0], b.v[2]); b.v[1] = Math.max(b.v[1], 0) * .4 + (8.6 + Math.min(2.6, hs * .13)) * (radius(START) / b.r) ** .25; b.p[1] += .04; b.ground = false; coyote = 0; jumpT = 0; landed = 9; armed = false; squashV += 8; jig = Math.min(1, jig + .25); if (dep > .06) throwUp(.35, 9); else spray([b.p[0], b.p[1] - b.r, b.p[2]], 5, 1.6, .002); onPlop(.8, b.p); }

  // ---- on rock. Push against a face and you flow up it: whatever way you push is turned to lie along the stone, so forward is up a
  // wall, and over a crown it is forward again. Speed you arrive with carries you on, falling water helps, and the button throws you off
  let stuck = false, lost = 0, urge = 0, regrip = 0, struck = 0, pre = 0, crept = 0; const gn = b.gn, slick = U.uSlick.value; let slot = 0;
  const along = (ix, iz, n) => { const c = Math.max(-.9, n[1]), ax = n[2], az = -n[0], k = (ax * ix + az * iz) / (1 + c); return [ix * c + ax * k, az * ix - ax * iz, iz * c + az * k]; }; // turned as 'up' is turned to lie along n
  function face3(r) { const p = b.p, [x, y, z] = p; let c = rock.touch(p, r); const e = .6, gx = (at(x + e, z) - at(x - e, z)) / (2 * e), gz = (at(x, z + e) - at(x, z - e)) / (2 * e), s = Math.hypot(gx, gz);
    if (s > 1.3 && (stuck || at(x + gx / s * 3, z + gz / s * 3) > y + 4)) { const m = Math.hypot(1, s), d = (y - at(x, z)) / m; if (d < r && (!c || d < c.d)) { const n = [-gx / m, 1 / m, -gz / m]; c = { d: Math.max(d, -b.r), n, s: n }; } } return c; } // a bank of earth too steep to walk counts as well
  function grab(h, inp, L) {
    regrip -= h; if (regrip > 0 || mode === 'dive' || slam || load >= 0 || b.jet > 0 || L < .3) { urge = 0; return; } const c = face3(b.r + .07); if (!c || c.s[1] > .62) { urge = 0; return; }
    const m = Math.hypot(c.s[0], c.s[2]) || 1, into = -(c.s[0] * inp.x + c.s[2] * inp.z) / m / Math.hypot(inp.x, inp.z); urge = into > .4 ? urge + h : 0; if (!(urge > .04 || into > .2 && struck > 4)) return;
    stuck = true; lost = 0; for (let i = 0; i < 3; i++) gn[i] = c.s[i]; const w = along(inp.x, inp.z, gn), l = Math.hypot(...w) || 1, s = clamp(pre * .88, 5, 24); b.v = w.map(q => q / l * s); armed = false; deepest = 0; b.hug = 0; mode = mode && 'spent'; airT = 0; if (pre > 5) { squashV -= 5; jig = Math.min(1, jig + .5); spray(b.p, 8, 2 + pre * .12, .003); onPlop(Math.min(3, pre * .16), b.p); } }
  function cling(h, inp, dep, L) {
    const v = b.v, c = face3(b.r + .5); b.climb = 1; wasIn = false; b.touch = false; b.glide = .3; buf -= h; jumpT += h;
    if (!c) { if ((lost += h) > .05) { stuck = false; regrip = .12; landed = 9; coyote = .1; } v[1] -= GRAV * h * .5; return; } lost = 0;
    const q = 1 - Math.exp(-h * 16); for (let i = 0; i < 3; i++) gn[i] += (c.s[i] - gn[i]) * q; { const l = Math.hypot(...gn) || 1; for (let i = 0; i < 3; i++) gn[i] /= l; }
    if (buf > 0) { buf = 0; const up = gn[1] < 0 ? .3 : 1; for (let i = 0; i < 3; i++) v[i] = v[i] * .55 + gn[i] * 8 + (i === 1 ? 7.5 * up : 0); stuck = false; regrip = .32; mode = 'jump'; jumpT = 0; landed = 9; squashV += 8; jig = 1; spray(b.p, 8, 3, .003); onPlop(1.2, b.p); return; }
    const w = L > .1 ? along(inp.x, inp.z, gn) : [0, 0, 0], l = Math.hypot(...w) || 1; let fed = false; if (gn[1] < .5) { const a = near(b.p[0] - gn[0] * 1.1, b.p[2] - gn[2] * 1.1); fed = a && a.h > .02 && Math.hypot(a.x, a.z) > .15 && a.y > b.p[1] - 1; } b.fed = fed;
    if (gn[1] > .74 || dep > .3 && b.wet > .5 && (w[1] < -.2 || L <= .1)) { stuck = false; b.ground = gn[1] > .74; landed = 0; regrip = .15; return; }
    const top = (w[1] > 0 ? 9.6 - .8 * w[1] : 9.6 - 5 * w[1]) + (fed ? 6.5 : 0), vn = dot(v, gn), t = v.map((q, i) => q - gn[i] * vn), sp = Math.hypot(...t), goal = L > .1 ? w.map(q => q / l * Math.max(top * L, sp > top ? sp : 0)) : [0, -1.3, 0].map((q, i) => q + gn[i] * 1.3 * gn[1]), k = 1 - Math.exp(-h * (L > .1 ? 6.5 : 4)); // more than its own pace was brought along, and wears off
    for (let i = 0; i < 3; i++) t[i] += (goal[i] - t[i]) * k; if (sp > top) { const s = 1 - (sp - top) / sp * (1 - Math.exp(-h * (.7 + .5 * Math.max(0, w[1])))); for (let i = 0; i < 3; i++) t[i] *= s; } const press = clamp((c.d - b.r * .94) * 14, -4, 7); for (let i = 0; i < 3; i++) v[i] = t[i] - gn[i] * press;
    const hs = Math.hypot(v[0], v[2]); b.spin *= .9; b.lean *= .95; turnV *= .9; if (hs > 2) { face[0] = v[0] / hs; face[1] = v[2] / hs; } b.U = 5; crept += sp * h; if (crept > .55) { crept = 0; slick[slot].set(b.p[0] - gn[0] * b.r * .9, b.p[1] - gn[1] * b.r * .9, b.p[2] - gn[2] * b.r * .9, 1); slot = (slot + 1) % slick.length; }
  }
  // into the water: nose first it slips in and gains, flat it slaps
  function enter(hold, sp) { const v = b.v; landed = 9; inT = 0; clean = hold; if (hold) { const k = Math.min(1 + 1.8 / (sp || 1), Math.max(1, 29 / (sp || 1))); for (let i = 0; i < 3; i++) v[i] *= k; b.chain++; b.glow = 1; b.boom = Math.max(b.boom, .22); throwUp(1, sp); } else { for (let i = 0; i < 3; i++) v[i] *= i === 1 ? .4 : .95; throwUp(.6, sp); } }
  function leave() { const sp = Math.hypot(...b.v); armed = false; deepest = 0; throwUp(1.1, sp); b.boom = Math.max(b.boom, .18); onPlop(1.5, b.p); }
  // a sheet of drops carried along with you, and a ring left behind
  function throwUp(k, sp) { const hs = Math.hypot(b.v[0], b.v[2]) || 1, dx = b.v[0] / hs, dz = b.v[2] / hs, y = b.eta > -90 ? b.eta : b.p[1], n = (phone ? 40 : 170) * Math.min(1.4, sp / 14) * k; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, o = b.r * (.5 + .9 * Math.random()), q = Math.random(), c = Math.cos(a), s = Math.sin(a); puff([b.p[0] + c * o, y + .1, b.p[2] + s * o], [dx * sp * .55 * q + c * (1 + 3 * Math.random()), (1.5 + sp * .36 * Math.random()) * (.5 + .7 * q), dz * sp * .55 * q + s * (1 + 3 * Math.random())], .02 + .10 * Math.random() ** 3, .8, 12, .6 + .4 * Math.random()); } spray([b.p[0], y, b.p[2]], 10 * k | 0, 2 + sp * .22, .004); const p = water.u.uPoke.value[1]; p.set(b.p[0], b.p[2], 1.1 + b.r, -Math.min(5, sp * .28 * k)); water.u.uPokeV.value[1].set(b.v[0] * .4, b.v[2] * .4, 0, 0); stir = .06; onPlop(2 + sp * .12 * k, b.p); }

  // ---- one step. input: x z where to go (0..1), jump, dive (hold it to be heavy), gather, throwing (a point or null), look x z
  function step(dt, inp) {
    stir -= dt; if (stir <= 0) water.u.uPoke.value[1].z = 0;
    // size follows what it holds
    b.r += (radius(b.vol) - b.r) * (1 - Math.exp(-dt * 9)); b.m = b.vol * 1000; b.I = .4 * b.m * b.r * b.r; b.full = b.vol >= MOST - .02;
    b.thirst = 0; if (inp.jump && !wasJ) buf = .18; wasJ = !!inp.jump; if (inp.dive && !wasD) plunge = .15; wasD = !!inp.dive; if (!(mode === 'jump' ? inp.jump : inp.dive)) mode = ''; for (const s of slick) s.w = Math.max(0, s.w - dt / 7); rock.warm(b.p[0], b.p[2]); begin(inp); gush(dt, inp); b.grip += ((stuck ? 1 : 0) - b.grip) * (1 - Math.exp(-dt * 12));
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) sub(h, inp);
    const sp = Math.hypot(...b.v); if (surfing) room(dt); wave(dt, inp); crest(dt);
    // gather
    if (inp.gather && !b.full) { const s = source(inp.lx, inp.lz); if (!s) b.thirst = 1; else { sip += dt; const every = 1 / 15; while (sip > every) { sip -= every; const v = Math.min(MOST - b.vol, (.38 + .50 * Math.sqrt(b.vol)) * every * clamp(s[3] / .22, .15, 1) * (s[4] ? 1.7 : 1)), a = Math.random() * 6.283, q = s[4] ? b.r * 1.5 + .3 : .5; if (v <= 0) break; water.give(s[0], s[2], .8, -v); gob(1, [s[0] + Math.cos(a) * q, s[1], s[2] + Math.sin(a) * q], [Math.cos(a) * 1.5, 3.5 + Math.random() * 2, Math.sin(a) * 1.5], v, v * .5); } } } else sip = 0;
    // throw: a good handful at once, then a jet for as long as it is held
    if (inp.throwing) { if (still <= 0 || inp.afresh) { still = 1; gap = .22; if (!toss(inp.throwing, Math.min(Math.max(.035, b.vol * .13), .5), .2)) b.thirst = 2; } gap -= dt; while (gap <= 0) { gap += 1 / 15; if (!toss(inp.throwing, Math.max(.007, b.vol * .021), .8)) { b.thirst = 2; break; } } } else still = 0;
    fly(dt); drift2(dt);
    const k = 260, c = 15; squashV += (-squash * k - squashV * c) * dt; squash = clamp(squash + squashV * dt, -.42, .35); jig *= Math.exp(-dt * 2.6); b.glow *= Math.exp(-dt * 2.4);
    // it drinks a little as it swims, and sheds drops from its tail as it flies
    if (b.wet > .3 && sp > 6 && b.vol < .8 && here0()) { const q = .14 * dt; b.vol += q; water.give(b.p[0], b.p[2], 1, -q); }
    if (sp > 9 && !surfing) { drip += dt * (b.wet > .2 ? 26 : phone ? 40 : 110) * Math.min(1.6, sp / 14); while (drip > 1) { drip--; const p = body.spot(.35 + .65 * Math.random()); puff([p[0] + (Math.random() - .5) * .3, p[1] + (Math.random() - .5) * .3, p[2] + (Math.random() - .5) * .3], [b.v[0] * .35 + Math.random() - .5, b.v[1] * .25 + Math.random(), b.v[2] * .35 + Math.random() - .5], .015 + .045 * Math.random() ** 2, 1, 10, .8); } }
    // water already here is pushed aside
    const p = water.u.uPoke.value[0], w = water.u.uPokeV.value[0], here = near(b.p[0], b.p[2]); if (here && b.wet > .05 && here.h > .05 && !surfing) { const e = [b.v[0] - here.x, b.v[2] - here.z], f = Math.hypot(...e), s = b.wet * Math.exp(-Math.max(0, b.deep - b.r) * 1.2); if (f > .5) { p.set(b.p[0], b.p[2], Math.max(.7, b.r * 1.3), -.42 * Math.min(f, 9) * s); w.set(e[0] * 4 * s, e[1] * 4 * s, 0, 0); } else p.z = 0; } else p.z = 0;
    if (b.wet > .25 && wasWet < .05 && !(surfing && b.v[1] > -4) && b.v[1] < -2.5) { const f = Math.min(9, -b.v[1]); spray([b.p[0], b.eta, b.p[2]], 8 + f * 2 | 0, 2 + f * .45, b.vol * .003 + .0004); onPlop(f * (.5 + b.r), b.p); if (b.v[1] < -11) crown(-b.v[1] * .7, .5); p.set(b.p[0], b.p[2], b.r * 1.6 + .4, -Math.min(6, f * .8)); } wasWet = b.wet; body.step(dt, b, { squash, jig, gone: b.form, glow: b.glow }); draw();
  }
  function sub(h, inp) {
    const w = near(b.p[0], b.p[2]), x = b.p[0], z = b.p[2], g = at(x, z); let cx = 0, cz = 0, s = 0, dep = 0; if (w && w.h > .02) { dep = w.h; b.eta = w.y; cx = w.x; cz = w.z; } else if (!w && g < -.2) { dep = -g; b.eta = 0; } else b.eta = -99; if (dep && stuck && g > b.p[1] + b.r) { dep = 0; b.eta = -99; } // that water runs over the top of the cliff you are on
    if (dep) s = clamp((b.eta - b.p[1] + b.r) / (2 * b.r), 0, 1); b.wet = s; b.deep = dep ? Math.max(0, b.eta - b.p[1]) : 0; const L = Math.hypot(inp.x, inp.z); b.last = [...b.p]; coyote -= h; b.glide = surfing ? 1.6 : Math.max(0, b.glide - h); if (!surfing) b.touch = false;
    b.stuck = stuck; pre = Math.hypot(...b.v); if (surfing) ride(h, inp, w, g, L); else if (stuck) cling(h, inp, dep, Math.min(1, L)); else flow(h, inp, w, g, dep, cx, cz, Math.min(1, L));
    const f = Math.hypot(...b.v), lim = 38; if (f > lim) for (let i = 0; i < 3; i++) b.v[i] *= lim / f; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * h; edge(h);
    const was = b.ground; b.ground = false; struck = 0; let crash = 0; const hit = (n, f = 0) => { if (n[1] < .62) struck = Math.max(struck, f); if (surfing && n[1] < .45) crash = Math.max(crash, f); if (stuck) { /* rounding a corner of the rock keeps its speed */ for (let i = 0; i < 3; i++) gn[i] += (n[i] - gn[i]) * .3; const l = Math.hypot(...gn) || 1, q = Math.hypot(...b.v); for (let i = 0; i < 3; i++) gn[i] /= l; if (q > .25 * pre) for (let i = 0; i < 3; i++) b.v[i] *= Math.min(1.6, Math.max(1, Math.min(pre, 26) * .95 / q)); } else if (!surfing) bend(n, f); if (n[1] > .5) { b.ground = true; coyote = .11; if (f > 2.2) { squashV -= Math.min(9, f * .75); jig = Math.min(1, jig + f * .06); if (!was && f > 5) { spray([b.p[0], b.p[1] - b.r, b.p[2]], 4, 1 + f * .15, b.vol * .001 + .0003); onPlop(f * .16, b.p); } } } else if (n[1] < .45) { b.wall = n; b.hug = surfing ? .14 : .35; } };
    hold(b, b.r * .94, hit); stones(b.r * .94, hit); drift.touch(b, hit, h); if (crash > 6) { b.touch = true; loose(); surfing = b.on = false; spent = true; b.size = 0; } if (!surfing && !stuck) grab(h, inp, L); if (stuck) b.ground = false; b.w = [0, 0, 0]; if (surfing && !b.climb) { const f = b.v[0] * Math.sin(b.head) - b.v[2] * Math.cos(b.head); b.U = clamp(Math.min(b.U, f + 4), 3, 30); }
    if (b.ground && !L && !surfing && Math.hypot(b.v[0], b.v[2]) < 1.2 && s < .1 && at(x + .3, z) - at(x - .3, z) < .3 && at(x, z + .3) - at(x, z - .3) < .3) { b.v[0] *= .9; b.v[2] *= .9; if (Math.hypot(b.v[0], b.v[2]) < .12) b.v = [0, 0, 0]; } }

  // the world goes on past the live valley, but only over the sea. Far out it turns you back
  function edge(h) { const p = b.p, v = b.v, m = Math.max(Math.abs(p[0]), Math.abs(p[2])); b.far = 0; if (m < 249) return; if (p[2] < -248) p[2] = -248; if (at(p[0], p[2]) > 2.6 && !rock.touch(p, b.r + .4)) { const q = b.last; if (at(q[0], q[2]) < at(p[0], p[2])) { p[0] = q[0]; p[2] = q[2]; const e = 2, gx = at(p[0] + e, p[2]) - at(p[0] - e, p[2]), gz = at(p[0], p[2] + e) - at(p[0], p[2] - e), l = Math.hypot(gx, gz) || 1, k = Math.max(0, (v[0] * gx + v[2] * gz) / l) + 1; v[0] -= gx / l * k; v[2] -= gz / l * k; } }
    const X = p[0], Z = p[2] - 440, d = Math.hypot(X, Z); if (d > 640) { const k = Math.min(40, (d - 640) * .5) * h; v[0] -= X / d * k; v[2] -= Z / d * k; b.far = 1; } }

  // ---- the picture
  const u = { ...U };
  const skin = `uniform sampler2D tCol;uniform highp sampler2D tDep;uniform mat4 uVP;uniform vec2 uRes,uNF;
   const vec3 WARM=vec3(1.,.66,.24);
   vec3 light(){return uSun*.30+amb(vec3(0,1,0));}
   // N the skin, V to the eye, th how much water is behind this point
   vec3 liquid(vec3 p,vec3 N,vec3 V,float th,float sh){vec3 n=mat3(viewMatrix)*N;float nv=sat(dot(N,V));vec2 uv=gl_FragCoord.xy/uRes-n.xy*vec2(uRes.y/uRes.x,1.)*(.05+.20*(1.-nv))*min(1.,th*1.6)*min(1.4,2.2/distance(p,uEye));vec3 bg=min(texture(tCol,clamp(uv,.002,.998)).rgb,vec3(25));
    vec3 E=uSun*.3183*sh*(.35+.65*sat(dot(N,uL)*.6+.4))+amb(vec3(0,1,0));vec3 T=exp(-vec3(1.15,.20,.15)*th);vec3 L=bg*T+vec3(.035,.30,.34)*E*(1.-exp(-th*1.5))*.85;float f=.02+.98*pow(1.-nv,5.);vec3 r=reflect(-V,N);L=mix(L,skyAt(vec3(r.x,abs(r.y)*.9+.02,r.z),1.5)*(r.y<0.?.35:1.),f*.9);
    L+=uSun*sh*(pow(sat(dot(r,uL)),260.)*2.4+pow(sat(dot(r,uL)),24.)*.05);L+=vec3(.25,.85,.80)*E*pow(sat(dot(-N,uL)*.7+.3),3.)*.30*sh*(1.-exp(-th*2.));return L+vec3(.10,.42,.44)*E*pow(1.-nv,2.5)*.35;}`;
  const here0 = () => { const w = near(b.p[0], b.p[2]); return w && w.h > .4; }; let drip = 0; const body = makeRibbon({ U, skin, near, scene, over, shadow: shadow[0], phone });
  // thrown and gathered water, and spray
  const cap = 128, ball = new THREE.IcosahedronGeometry(1, 3), gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', ball.attributes.position); const gA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), gB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); gA.setUsage(THREE.DynamicDrawUsage); gB.setUsage(THREE.DynamicDrawUsage); gg.setAttribute('aA', gA); gg.setAttribute('aB', gB); gg.instanceCount = 0;
  { const m = new THREE.Mesh(gg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: `in vec4 aA,aB;out vec3 vP,vN;out float vR;uniform float uTime;void main(){float s=length(aB.xyz),k=1.+min(1.6,s*.075);vec3 d=s>.1?aB.xyz/s:vec3(0,1,0),n=position;float w=1.+.16*sin(n.x*4.+uTime*19.+aB.w*9.)*sin(n.y*5.-uTime*15.+aB.w*5.);float a=dot(n,d);vec3 v=(n+d*a*(k-1.))*w/sqrt(k);vP=aA.xyz+v*aA.w;vN=normalize(n-d*a*(1.-1./k)*.8);vR=aA.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`,
      fragmentShader: `${common}${landGLSL}${skin}in vec3 vP,vN;in float vR;out vec4 o;void main(){vec3 N=normalize(vN),V=normalize(uEye-vP);o=vec4(air(liquid(vP,N,V,vR*1.8*sat(dot(N,V))+.04,shadeFar(vP)),vP),1);}` })); m.frustumCulled = false; m.renderOrder = 4.6; over.add(m); }
  function draw() {
    let c = 0; for (const g of gobs) { if (c >= cap) break; gA.setXYZW(c, g.p[0], g.p[1], g.p[2], g.kind === 2 ? g.r * (1 - g.t / 1.1) : g.r); gB.setXYZW(c, g.v[0], g.v[1], g.v[2], c * .37); c++; } gg.instanceCount = c; gA.needsUpdate = gB.needsUpdate = true;
  }
  return Object.assign(b, { gobs, step, START, MOST, LEAST, see(v) { body.see(v && b.form < .93); },
    put(x, z, vol = b.vol) { const g = at(x, z), w = near(x, z), e = w && w.h > .1 ? w.y : g < 0 ? 0 : -99; b.vol = vol; b.r = radius(vol); b.p = [x, Math.max(g + b.r + .5, e + .1), z]; b.last = [...b.p]; b.v = [0, 0, 0]; b.hug = 0; b.wall = [0, 0, 0]; squash = squashV = jig = 0; turnV = airT = holdT = deepest = sank = 0; steep = 0; armed = wasIn = stuck = false; mode = ''; leapT = 0; inT = 9; flung = clean = wasJ = wasD = false; buf = plunge = regrip = b.grip = 0; rock.warm(x, z); b.etaS = undefined; b.chain = b.glow = b.heavy = 0; surfing = false; b.surf = b.lean = b.glide = 0; water.u.uWaveK.value.w = 0; load = -1; slam = wasG = false; fuse = b.boom = b.jet = 0; for (const d of due) water.give(d.p[0], d.p[2], 1, d.vol); due = []; gey.clear(); cr.A = 0; b.size = b.form = b.rise = 0; b.pull = 0; b.on = false; body.put(b.p); draw(); } });
}
