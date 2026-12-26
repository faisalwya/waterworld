// You: a body of water. A stand-in, drawn just well enough to read, but it plays by the valley's rules. It weighs what it
// holds, it takes that water out of the pools and gives it back, and what it throws lands in the same simulation.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL, stuffGLSL } from './ground.js';
import { makeGeyser, makeSheets } from './geyser.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const radius = v => Math.cbrt(v * 3 / (4 * Math.PI)), LEAST = .07, START = .42, MOST = 5.2; // cubic metres held: 26 cm, 46 cm and 107 cm across the half
const GRAV = 18, DROP = 14, SPEED = 17; // a little heavier than the world, so jumps are quick; how thrown water falls, and how fast it leaves

export function makeBlob({ U, water, ground, drift, scene, over, shadow, phone, onPlop, onGush = () => {} }) {
  const at = ground.at, b = { p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], vol: START, r: radius(START), m: START * 1000, I: 1, state: 2, big: true, set: { p: [0, 0, 0] }, ground: false, wet: 0, deep: 0, eta: -99, climb: 0, full: false, thirst: 0, surf: 0, head: 0, lean: 0, U: 0, touch: false, glide: 0, charge: 0, boom: 0, jet: 0, pull: 0, on: false, spin: 0 };
  const gobs = [], path = []; let coyote = 0, want = 0, held = false, rising = false, squash = 0, squashV = 0, jig = 0, gap = 0, sip = 0, stretch = 0, wasWet = 0, still = 0, surfing = false, spent = false, veer = 0, dry = 0, up = 0, fan = 0, air = 0;
  const near = (x, z) => water.near(x, z);
  // ---- the lie of the land against a ball: the floor under it, and walls beside it
  const DIR = [...Array(12)].map((_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
  function hold(o, r, hit) {
    for (let pass = 0; pass < 3; pass++) { let pen = 0, n = null; const [x, y, z] = o.p, mid = at(x, z);
      if (mid > y - r * .2) { if (mid - y > r + 1.2) { o.p = [...o.last]; o.v = [0, 0, 0]; return; } o.p[1] = Math.min(mid + r, y + .25); hit([0, 1, 0]); continue; }
      const test = (ox, oz) => { const g = at(x + ox, z + oz); if (g > y) return; const d = Math.hypot(ox, g - y, oz), k = r - d; if (k > pen) { pen = k; n = [-ox / d, (y - g) / d, -oz / d]; } };
      test(0, 0); for (const [c, s] of DIR) { test(c * r * .4, s * r * .4); test(c * r * .75, s * r * .75); }
      for (const [c, s] of DIR) if (at(x + c * r, z + s * r) > y) { let a = 0, e = r; for (let i = 0; i < 5; i++) { const m = (a + e) / 2; if (at(x + c * m, z + s * m) > y) e = m; else a = m; } if (r - e > pen) { pen = r - e; n = [-c, 0, -s]; } }
      if (!n || pen < .001) break; for (let i = 0; i < 3; i++) o.p[i] += n[i] * pen; const vn = dot(o.v, n); if (vn < 0) for (let i = 0; i < 3; i++) o.v[i] -= n[i] * vn; hit(n, -vn); } }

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
  // two sheets of water peel off its sides
  const sheets = makeSheets({ U, over, phone });
  function begin(inp) { if (!inp.surf) { spent = surfing = false; b.pull = 0; return; } if (spent || surfing) return; const f = Math.hypot(b.v[0], b.v[2]); b.head = Math.hypot(inp.x, inp.z) > .2 ? Math.atan2(inp.x, -inp.z) : f > 3 ? Math.atan2(b.v[0], -b.v[2]) : Math.atan2(inp.lx, -inp.lz); b.U = Math.max(5, b.v[0] * Math.sin(b.head) - b.v[2] * Math.cos(b.head)); veer = 0; surfing = true; squashV += 4; jig = Math.min(1, jig + .3); onPlop(2, b.p); }
  function wave(dt, inp) {
    b.surf += ((surfing ? 1 : 0) - b.surf) * (1 - Math.exp(-dt * (surfing ? 5 : 3.5))); b.lean += ((surfing ? clamp(b.spin * .42, -.9, .9) : 0) - b.lean) * (1 - Math.exp(-dt * 7)); const K = water.u.uWaveK.value; b.on = surfing; { const hard = clamp((b.U - 6) / 9, 0, 1), y = b.eta > -90 ? b.eta : b.p[1] - b.r * .7, hx = Math.sin(b.head), hz = -Math.cos(b.head); sheets.feed(dt, surfing && b.touch && hard > .02, o => { const out = Math.max(0, -o * b.lean), k = (1.6 + 1.1 * b.r + 3.6 * out) * hard, q = b.r * .62; return { p: [b.p[0] - hz * o * q + hx * b.r * .5, y, b.p[2] + hx * o * q + hz * b.r * .5], v: [hx * b.U * .30 - hz * o * k, 0, hz * b.U * .30 + hx * o * k], up: (3.5 + 1.6 * b.r + 4.4 * out) * hard * (1 - .55 * Math.max(0, o * b.lean)) }; }); sheets.step(dt); } if (!surfing) { K.w = 0; return; }
    const dx = Math.sin(b.head), dz = -Math.cos(b.head), x = b.p[0], z = b.p[2], d = 3.6 + b.r * 2, a = near(x + dx * d, z + dz * d), low = b.p[1] - at(x, z) < 2.6 + b.r; if (a) dry = a.h < .05 ? dry + dt : a.h > .15 ? 0 : dry;
    if (dry > .08 && low && !b.climb) { const c = Math.min(b.vol - LEAST, (.14 + .13 * b.vol) * dt); b.vol -= c; water.give(x, z, 1, c); if (b.vol < LEAST + .004) { spent = true; surfing = false; b.thirst = 3; } }
    else if (a && a.h > .3 && b.touch && b.vol < 1.05) { const v = Math.min(1.05 - b.vol, .26 * dt); b.vol += v; water.give(x - dx * 2.2, z - dz * 2.2, 1.2, -v); }
    if (b.climb && !up) { onPlop(6, b.p); jig = 1; for (let i = 0; i < (phone ? 45 : 110); i++) { const o = (Math.random() * 2 - 1) * (1.5 + 2.4 * b.r), k = Math.random(); puff([x - dz * o + dx * .3 * b.r, b.p[1] - .8 + 1.6 * k, z + dx * o + dz * .3 * b.r], [-dx * (1 + 3 * Math.random()) - dz * o * 1.2, 2 + 7 * Math.random(), -dz * (1 + 3 * Math.random()) + dx * o * 1.2], .6 + 1.1 * Math.random()); } } // it bursts against a wall
    up = b.climb ? .5 : Math.max(0, up - dt); air = b.touch || b.ground ? 0 : air + dt; water.u.uWave.value.set(x + dx * b.U * .05, z + dz * b.U * .05, dx, dz); K.set(.95 + 1.25 * b.r, 1.9 + 1.3 * b.r, 1.7 + 2.2 * b.r, air > .18 || b.climb ? 0 : b.U * b.surf * (1 - ease(.9, 2.4, Math.max(at(x + dx * 3, z + dz * 3), at(x + dx * 5, z + dz * 5), at(x + dx * 7, z + dz * 7)) - b.p[1])));  // it dies down before a cliff
    // water thrown off the shoulders, most of all on the outside of a turn
    if (b.touch && b.U > 7) { fan += dt * (18 + 24 * Math.min(1, Math.abs(b.lean) * 1.6)); while (fan > 1) { fan--; const o = Math.random() < .5 + b.lean * .55 ? -1 : 1, q = b.r * (.9 + Math.random() * .8), k = 1.5 + 3 * Math.random() + (o * b.lean < 0 ? Math.abs(b.lean) * 4 : 0), y = b.eta > -90 ? b.eta : b.p[1]; gob(2, [x - dz * o * q - dx * .3, y + .1, z + dx * o * q - dz * .3], [dx * b.U * .55 - dz * o * k, 1.6 + 2.6 * Math.random() + Math.abs(b.lean) * 2, dz * b.U * .55 + dx * o * k], 0, (.0004 + .0022 * Math.random() ** 2) * (1 + b.r)); } }
  }
  // ---- the geyser. Hold to draw the water in under you, let go and it throws you up. In the air it first drives you down, and the
  // further you fell the higher you go. In a pool the water is the pool's; on dry land it is yours. All of it comes down again somewhere
  const gey = makeGeyser({ U, over, phone }), HIGH = 27; let load = -1, wasG = false, slam = false, fuse = 0, power = 0, peak = 0, due = [];
  function gush(dt, inp) {
    const was = b.v[1], on = !!inp.geyser, press = on && !wasG; wasG = on; const down = b.ground || coyote > 0 || b.wet > .25 || (surfing && b.touch) || b.climb; if (down && !slam && fuse <= 0) peak = b.p[1]; else peak = Math.max(peak, b.p[1]);
    b.jet = Math.max(0, b.jet - dt); b.boom *= Math.exp(-dt * 3.2);
    if (press && fuse <= 0 && load < 0) { if (down) load = 0; else if (!slam) { slam = true; b.v[0] *= .35; b.v[2] *= .35; b.v[1] = Math.min(b.v[1], -13); squashV -= 3; onGush(.25, b.p); } }
    if (load >= 0) { load = Math.min(1, load + dt / .75); squashV -= 34 * dt * (.5 + load); jig = Math.max(jig, load * .75); if (!on) { power = 8 + 9 * load; fuse = .05; load = -1; } }
    if (slam) { b.v[1] += (-31 - b.v[1]) * (1 - Math.exp(-dt * 13)); if (down || b.wet > .02) { slam = false; power = clamp(8 + .8 * (peak - b.p[1]), 8, HIGH); fuse = .07; b.v = [0, 0, 0]; squashV -= 9; jig = 1; crown(power, 0); } }
    b.charge = Math.max(0, load); const P = water.u.uPoke.value[1], V = water.u.uPokeV.value[1];
    if (load > .1 && b.wet > .1) { P.set(b.p[0], b.p[2], 1.5 + b.r, .8 * load); V.set(0, 0, 0, 0); stir = .05; } // it heaps up under you while you wait
    if (fuse > 0) { fuse -= dt; if (fuse <= 0) burst(power, inp); }
    due = due.filter(d => { if ((d.t -= dt) > 0) return true; gob(0, d.p, d.v, d.vol, d.vol * .06); return false; });
    if (b.v[1] !== was) for (const o of jel) o.v[1] += (b.v[1] - was) * .9; // the whole body goes, not only its middle
    // while it is fed it throws up spray all the way along
    for (const o of gey.live) { const A = o.v / 18; o.puffs = (o.puffs || 0) + dt * (phone ? 90 : 230) * Math.max(0, 1 - .5 * o.t / A); while (o.puffs > 1) { o.puffs--; const s = Math.random() * Math.min(o.t, o.feed), [y, v, age, v0] = gey.at(o, s); if (y < -.1 || age * 18 > v0 * 1.7) continue; const a = Math.random() * 6.283, old = age * 18 / v0, q = o.R * (.75 + .45 * Math.random() + .8 * Math.max(0, old - .6)), k = .5 + 1.5 * Math.random() + old * 1.4, at3 = [o.x + o.dx * age + Math.cos(a) * q, o.y + y, o.z + o.dz * age + Math.sin(a) * q]; puff(at3, [o.dx + Math.cos(a) * k, v * .85, o.dz + Math.sin(a) * k], (.22 + .75 * Math.random() ** 3) * (.7 + .5 * o.R), .45, 14, .30 + .45 * Math.random()); if (Math.random() < .4) gob(2, at3, [o.dx + Math.cos(a) * k * 1.3, v * .9 + 1, o.dz + Math.sin(a) * k * 1.3], 0, .0002 + .003 * Math.random() ** 4); } }
    gey.step(dt);
  }
  // a ring of water thrown outwards
  function crown(h, rise) { const y = b.eta > -90 && b.wet > 0 ? b.eta : b.p[1] - b.r * .8, n = phone ? 24 : 60, s = 2.5 + h * .26; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = s * (.6 + .7 * Math.random()), q = b.r * (.6 + .6 * Math.random()); puff([b.p[0] + Math.cos(a) * q, y + .1, b.p[2] + Math.sin(a) * q], [Math.cos(a) * k, (1.5 + 3.5 * Math.random()) * (1 + rise), Math.sin(a) * k], .3 + .7 * Math.random() ** 2, 1.4, 9, .35 + .5 * Math.random()); }
    for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, k = s * (.5 + .8 * Math.random()); gob(2, [b.p[0] + Math.cos(a) * b.r, y + .15, b.p[2] + Math.sin(a) * b.r], [Math.cos(a) * k, 2.5 + 4 * Math.random(), Math.sin(a) * k], 0, .0006 + .004 * Math.random() ** 2); } }
  function burst(h, inp) {
    const w = near(b.p[0], b.p[2]), pool = w && w.h > .28, x = b.p[0], z = b.p[2], y = pool ? w.y : at(x, z), rad = 1.5; h = Math.min(HIGH, h * (radius(START) / b.r) ** .2); let vol;
    if (pool) { vol = Math.min(6.3 * rad * rad * w.h * .45, 1 + .13 * h); water.give(x, z, rad, -vol); } else { vol = Math.min(b.vol - LEAST, (.05 + .085 * b.vol) * (.6 + h / 20)); if (vol < .02) { b.thirst = 4; h = 3; vol = Math.max(0, vol); } b.vol -= vol; }
    const v = Math.sqrt(36 * h), L = Math.hypot(inp.x, inp.z), go = surfing ? 0 : 1.5 + h * .16; b.v[1] = v; if (L > .2) { b.v[0] += inp.x / L * go; b.v[2] += inp.z / L * go; } if (pool) b.p[1] = Math.max(b.p[1], y - b.r * .3); b.ground = false; coyote = want = 0; rising = false; b.jet = .4; b.glide = 0; b.boom = Math.min(1, .35 + h / 30); squashV += 10; jig = 1; peak = b.p[1];
    const R = Math.min(pool ? .42 + .013 * h : .34 + .010 * h, .8), o = gey.fire(x, y, z, h * (pool ? .84 : .68), R, b.v[0] * .10, b.v[2] * .10); if (h < 4) gey.live.pop(); crown(h, .6); onGush(Math.min(1, .3 + h / 26), b.p);
    const n = phone ? 8 : 18; for (let i = 0; i < n && vol > 0; i++) { const a = i * 2.39996, s = .8 * (i + .5) / n * o.feed, v0 = o.v * (1 - .88 * (s / o.feed) ** 1.5), age = v0 / 18 * (.55 + .7 * Math.random()), k = .6 + 2.2 * Math.random(); due.push({ t: s + age, vol: vol / n, p: [x + Math.cos(a) * R, y + Math.max(.3, v0 * age - 9 * age * age), z + Math.sin(a) * R], v: [o.dx + Math.cos(a) * k, (v0 - 18 * age) * .8, o.dz + Math.sin(a) * k] }); }
    const P = water.u.uPoke.value[1]; if (w && w.h > .05) { P.set(x, z, 1.9, -Math.min(7, 2 + h * .25, w.h * 5)); water.u.uPokeV.value[1].set(0, 0, 0, 0); stir = .16; } } // and a ring runs out across the water
  // fine spray, too small to be drops
  const MN = phone ? 260 : 900, mp = new Float32Array(MN * 3), mv = new Float32Array(MN * 3), ma = new Float32Array(MN * 2).fill(9), md = new Float32Array(MN * 3), mo = new Float32Array(MN); let mi = 0;
  function puff(p, v, size, drag = 1.7, pull = 6.5, thick = 1) { md[mi * 3] = drag; md[mi * 3 + 1] = pull; mo[mi] = thick; mp.set(p, mi * 3); mv.set(v, mi * 3); ma[mi * 2] = 0; ma[mi * 2 + 1] = size; mi = (mi + 1) % MN; }
  function drift2(dt) { for (let i = 0; i < MN; i++) { if (ma[i * 2] > 1) continue; const k = Math.exp(-dt * md[i * 3]); ma[i * 2] += dt / 1.05; mv[i * 3] *= k; mv[i * 3 + 2] *= k; mv[i * 3 + 1] = mv[i * 3 + 1] * k - md[i * 3 + 1] * dt; for (let j = 0; j < 3; j++) mp[i * 3 + j] += mv[i * 3 + j] * dt; } mG.attributes.position.needsUpdate = mG.attributes.aM.needsUpdate = mG.attributes.aO.needsUpdate = true; }
  const mG = new THREE.BufferGeometry(); mG.setAttribute('position', new THREE.BufferAttribute(mp, 3).setUsage(THREE.DynamicDrawUsage)); mG.setAttribute('aO', new THREE.BufferAttribute(mo, 1).setUsage(THREE.DynamicDrawUsage)); mG.setAttribute('aM', new THREE.BufferAttribute(ma, 2).setUsage(THREE.DynamicDrawUsage));
  { const m = new THREE.Points(mG, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U }, transparent: true, depthWrite: false, vertexShader: `${common}in vec2 aM;in float aO;uniform vec2 uRes;out vec3 vL;out vec2 vS;out float vA,vR;void main(){vec3 vP=position;vec4 p=projectionMatrix*viewMatrix*vec4(vP,1);gl_Position=p;vR=float(gl_VertexID)*2.39;float t=aM.x;vA=t>=1.?0.:smoothstep(0.,.06,t)*pow(1.-t,1.4)*smoothstep(1.2,3.,p.w)*aO;vS=(mat3(viewMatrix)*normalize(uL+vec3(0,.6,0))).xy*vec2(1,-1);gl_PointSize=vA<=0.?0.:min(uRes.y*.22,aM.y*(.8+2.6*t)*projectionMatrix[1][1]*uRes.y/p.w*.5);if(vA<=0.)gl_Position=vec4(2,2,2,1);else{vec3 V=normalize(vP-uEye);float c=dot(V,uL);vL=air((uSun*.3183*shadeFar(vP)*(1.05+1.6*pow(sat(c),6.))+amb(vec3(0,1,0)))*.92,vP);}}`,
      fragmentShader: `precision highp float;uniform sampler2D tFoam;in vec3 vL;in vec2 vS;in float vA,vR;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;float c=cos(vR),s=sin(vR);vec3 f=texture(tFoam,mat2(c,s,-s,c)*q*.17+vR*.137).rgb;float a=vA*smoothstep(1.,.05,r+.55*(f.b-.5))*(.12+.62*f.r+.25*f.g);if(a<.01)discard;o=vec4(vL*(.80+.34*dot(q,vS)+.5*(f.b-.5)),min(a,.9));}` })); m.frustumCulled = false; m.renderOrder = 6; over.add(m); }
  function ride(h, inp, w, g, L) {
    const slow = inp.slow || 0, tug = b.pull * (1 - Math.exp(-h * 6)); b.pull -= tug; veer += ((inp.steer || 0) * (1.8 + .9 * slow) - veer) * (1 - Math.exp(-h * 7)); b.head += veer * h + tug; b.spin = veer + tug / h;  const dx = Math.sin(b.head), dz = -Math.cos(b.head), x = b.p[0], z = b.p[2], wet = w && w.h > .05, y = wet ? w.y : g, rise = (at(x + dx, z + dz) - at(x - dx, z - dz)) / 2;
    let top = (dry > .15 ? DRY : TOP) * (1 - .5 * slow); if (!b.climb && !wet) top *= 1 - clamp(rise, -.8, .6) * .5; b.U += (top - b.U) * (1 - Math.exp(-h * (b.U < top ? 1.7 : .8)));
    const q = 1 - Math.exp(-h * (b.touch || b.ground ? 9 : 2.5)); b.v[0] += (dx * b.U - b.v[0]) * q; b.v[2] += (dz * b.U - b.v[2]) * q;
    const e = y + b.r * (wet ? -.42 : .8) - b.p[1]; b.touch = wet && e > -.22 && b.jet <= 0; if (b.touch) { b.v[1] += (clamp(e, -.4, 2.4) * 95 - b.v[1] * 12) * h; coyote = .12; } else b.v[1] -= GRAV * (b.v[1] < 0 ? 1.1 : .9) * h; if (b.v[1] < 0) rising = false; }

  // ---- one step. input: x z where to go (0..1), jump, dive, gather, throwing (a point or null), look x z
  function step(dt, inp) {
    stir -= dt; if (stir <= 0) water.u.uPoke.value[1].z = 0;
    // size follows what it holds
    b.r += (radius(b.vol) - b.r) * (1 - Math.exp(-dt * 9)); b.m = b.vol * 1000; b.I = .4 * b.m * b.r * b.r; b.full = b.vol >= MOST - .02;
    b.thirst = 0; begin(inp); const press = inp.jump && !held; held = inp.jump; gush(dt, inp); if (press) want = .13; else want -= dt;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) sub(h, inp);
    const sp = Math.hypot(...b.v); wave(dt, inp);
    // gather
    if (inp.gather && !b.full) { const s = source(inp.lx, inp.lz); if (!s) b.thirst = 1; else { sip += dt; const every = 1 / 15; while (sip > every) { sip -= every; const v = Math.min(MOST - b.vol, (.38 + .50 * Math.sqrt(b.vol)) * every * clamp(s[3] / .22, .15, 1) * (s[4] ? 1.7 : 1)), a = Math.random() * 6.283, q = s[4] ? b.r * 1.5 + .3 : .5; if (v <= 0) break; water.give(s[0], s[2], .8, -v); gob(1, [s[0] + Math.cos(a) * q, s[1], s[2] + Math.sin(a) * q], [Math.cos(a) * 1.5, 3.5 + Math.random() * 2, Math.sin(a) * 1.5], v, v * .5); } } } else sip = 0;
    // throw: a good handful at once, then a jet for as long as it is held
    if (inp.throwing) { if (still <= 0 || inp.afresh) { still = 1; gap = .22; if (!toss(inp.throwing, Math.min(Math.max(.035, b.vol * .13), .5), .2)) b.thirst = 2; } gap -= dt; while (gap <= 0) { gap += 1 / 15; if (!toss(inp.throwing, Math.max(.007, b.vol * .021), .8)) { b.thirst = 2; break; } } } else still = 0;
    fly(dt); drift2(dt);
    // shape: a round drop at rest, drawn out along its path when it moves fast or swims
    const k = 260, c = 15; squashV += (-squash * k - squashV * c) * dt; squash = clamp(squash + squashV * dt, -.42, .35); jig *= Math.exp(-dt * 2.6); stretch += ((1 - b.surf) * Math.max(b.wet * ease(1.5, 6, sp), ease(1.5, 11, sp) * .9 * (b.ground ? 1 : .8)) - stretch) * (1 - Math.exp(-dt * 5));
    const l = path[0]; if (!l || Math.hypot(l[0] - b.p[0], l[1] - b.p[1], l[2] - b.p[2]) > .06) { path.unshift([...b.p]); if (path.length > 160) path.pop(); }
    // water already here is pushed aside
    const p = water.u.uPoke.value[0], w = water.u.uPokeV.value[0], here = near(b.p[0], b.p[2]); if (here && b.wet > .05 && here.h > .05 && !surfing) { const e = [b.v[0] - here.x, b.v[2] - here.z], f = Math.hypot(...e), s = b.wet * Math.exp(-Math.max(0, b.deep - b.r) * 1.2); if (f > .5) { p.set(b.p[0], b.p[2], Math.max(.7, b.r * 1.3), -.42 * Math.min(f, 9) * s); w.set(e[0] * 4 * s, e[1] * 4 * s, 0, 0); } else p.z = 0; } else p.z = 0;
    if (b.wet > .25 && wasWet < .05 && !(surfing && b.v[1] > -4) && b.v[1] < -2.5) { const f = Math.min(9, -b.v[1]); spray([b.p[0], b.eta, b.p[2]], 8 + f * 2 | 0, 2 + f * .45, b.vol * .003 + .0004); onPlop(f * (.5 + b.r), b.p); if (b.v[1] < -11) crown(-b.v[1] * .7, .5); p.set(b.p[0], b.p[2], b.r * 1.6 + .4, -Math.min(6, f * .8)); } wasWet = b.wet; for (let i = 0; i < 2; i++) sway(dt / 2); draw(sp);
  }
  function sub(h, inp) {
    const w = near(b.p[0], b.p[2]), x = b.p[0], z = b.p[2], g = at(x, z); let cx = 0, cz = 0, s = 0, dep = 0; if (w && w.h > .02) { dep = w.h; b.eta = w.y; cx = w.x; cz = w.z; } else if (!w && g < -.2) { dep = -g; b.eta = 0; } else b.eta = -99;
    if (dep) s = clamp((b.eta - b.p[1] + b.r) / (2 * b.r), 0, 1); b.wet = s; b.deep = dep ? Math.max(0, b.eta - b.p[1]) : 0; const floats = s > .22 && dep > b.r * .75 && b.jet <= 0 && !slam, L = Math.hypot(inp.x, inp.z), small = (radius(START) / b.r) ** .22; b.last = [...b.p]; coyote -= h; b.glide = surfing ? 1.6 : inp.dive ? 0 : Math.max(0, b.glide - h); if (!surfing) b.touch = false;
    let top = (floats ? 9.5 : 8.2) * small, ax = inp.x * top, az = inp.z * top, k;
    if (surfing) ride(h, inp, w, g, L);
    else if (floats) { // the current carries you, and you swim through it
      const q = 1 - Math.exp(-h * (L ? 3.2 : 1.6) * (.4 + .6 * s)); b.v[0] += (ax + cx - b.v[0]) * q; b.v[2] += (az + cz - b.v[2]) * q;
      const rise = inp.jump && s > .92, sink = inp.dive; let ay = -GRAV + GRAV * Math.min(s / .66, 1 + .5 + Math.min(.9, b.deep * .8)); if (sink) { b.v[1] += (-6.5 - b.v[1]) * (1 - Math.exp(-h * 4)); } else if (rise) { b.v[1] += (9.5 - b.v[1]) * (1 - Math.exp(-h * 3.4)); want = 0; } else b.v[1] += ay * h; b.v[1] *= Math.exp(-h * (sink || rise ? 0 : (7.5 - 4.5 * ease(3, 8, Math.abs(b.v[1]))) * s));
      if (b.glide > 0 && b.eta - b.p[1] > b.r * .4) b.v[1] += clamp(b.eta - b.p[1] - b.r * .4, 0, 2.4) * 80 * Math.min(1, b.glide * 2) * h; // let go, it stays up on the wave as that rolls on, and is not swallowed by it
      if (want > 0 && s < .95) { b.v[1] = Math.max(b.v[1], 0) + 7.6 * small + .22 * Math.hypot(b.v[0], b.v[2]); b.v[0] *= 1.08; b.v[2] *= 1.08; want = 0; rising = false; squashV += 5; onPlop(1.4, b.p); } }
    else { // on land and in the air
      if (dep) { const q = 1 - Math.exp(-h * 2.2 * Math.min(1, dep / b.r)); b.v[0] += cx * q * .8; b.v[2] += cz * q * .8; }
      const f = L ? (b.v[0] * inp.x + b.v[2] * inp.z) / L : 0; if (L) { if (b.ground) { const gx = (at(x + inp.x / L * .6, z + inp.z / L * .6) - at(x - inp.x / L * .6, z - inp.z / L * .6)) / 1.2; top *= 1 - clamp(gx, -.9, .45) * .8; } const fast = Math.max(top * L, f > top * L ? f - h * (b.ground ? 4 : 1) : 0); ax = inp.x / L * fast; az = inp.z / L * fast; k = b.ground ? 7.5 : 3.0; } else k = b.ground ? 3.6 : .15;
      const q = 1 - Math.exp(-h * k); b.v[0] += (ax - b.v[0]) * q; b.v[2] += (az - b.v[2]) * q; b.v[1] -= GRAV * (b.v[1] < 0 ? 1.28 : 1) * (peak - b.p[1] < 4 && b.jet <= 0 && b.p[1] - g > 5 && Math.abs(b.v[1]) < 4 ? .7 : 1) * h; if (b.v[1] < 0) rising = false; if (!inp.jump && b.v[1] > 2 && rising) b.v[1] *= Math.exp(-h * 11); }
    if (want > 0 && coyote > 0) { const H = clamp(2.95 - 1.5 * (b.r - .46), 1.7, 3.2); b.v[1] = Math.sqrt(2 * GRAV * H * (surfing ? 1.5 : 1)) + Math.max(0, b.v[1] * .3); if (surfing) { b.jet = .15; spray([b.p[0], b.p[1] - b.r * .5, b.p[2]], 12, 4, .002); } want = coyote = 0; b.ground = false; rising = true; squashV += 7; onPlop(.8, b.p); }
    // up a wall, wherever water runs down it
    const ix = surfing ? Math.sin(b.head) : inp.x, iz = surfing ? -Math.cos(b.head) : inp.z, il = surfing ? 1 : L; b.climb = 0; if (il > .3 && b.hug > 0 && !b.ground) { const n = b.wall, fx = -n[0], fz = -n[2]; if (ix * fx + iz * fz > .3 * il) for (const d of [.5, 1.1, 1.8]) { const a = near(x + fx * (b.r + d), z + fz * (b.r + d)); if (a && a.h > .02 && Math.hypot(a.x, a.z) > .15) { b.climb = 1; b.v[1] += ((surfing ? 12.5 : 6.2) - b.v[1]) * (1 - Math.exp(-h * 9)); break; } } } b.hug -= h;
    const f = Math.hypot(...b.v), lim = 32; if (f > lim) for (let i = 0; i < 3; i++) b.v[i] *= lim / f; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * h; b.p[0] = clamp(b.p[0], -248, 248); b.p[2] = clamp(b.p[2], -248, 248);
    const was = b.ground; b.ground = false; const hit = (n, f = 0) => { if (n[1] > .5) { b.ground = true; coyote = .11; if (f > 2.2) { squashV -= Math.min(9, f * .75); jig = Math.min(1, jig + f * .06); if (!was && f > 5) { b.v[1] += f * .10; spray([b.p[0], b.p[1] - b.r, b.p[2]], 4, 1 + f * .15, b.vol * .001 + .0003); onPlop(f * .16, b.p); } } } else if (n[1] < .45) { b.wall = n; b.hug = .14; } };
    hold(b, b.r * .94, hit); drift.touch(b, hit, h); b.w = [0, 0, 0]; if (!b.ground && was && coyote > .06 && !rising && !surfing && Math.abs(b.v[1]) < .8) b.ground = true; if (surfing && !b.climb) { const f = b.v[0] * Math.sin(b.head) - b.v[2] * Math.cos(b.head); b.U = clamp(Math.min(b.U, f + 4), 3, 30); }
    if (b.ground && !L && !surfing && Math.hypot(b.v[0], b.v[2]) < 1.2 && s < .1 && at(x + .3, z) - at(x - .3, z) < .3 && at(x, z + .3) - at(x, z - .3) < .3) { b.v[0] *= .9; b.v[2] *= .9; if (Math.hypot(b.v[0], b.v[2]) < .12) b.v = [0, 0, 0]; } }

  // ---- the picture. A handful of balls run together into one skin, looked for along each ray
  const N = phone ? 6 : 8, u = { ...U, uB: { value: [...Array(N)].map(() => new THREE.Vector4()) }, uC: { value: new THREE.Vector4() }, uSq: { value: new THREE.Vector3() }, uJig: { value: 0 }, uIn: { value: 0 }, uEta: { value: -99 }, uCore: { value: new THREE.Vector4() } };
  const skin = `uniform sampler2D tCol;uniform highp sampler2D tDep;uniform mat4 uVP;uniform vec2 uRes,uNF;
   const vec3 WARM=vec3(1.,.66,.24);
   vec3 light(){return uSun*.30+amb(vec3(0,1,0));}
   // N the skin, V to the eye, th how much water is behind this point
   vec3 liquid(vec3 p,vec3 N,vec3 V,float th,float sh){vec3 n=mat3(viewMatrix)*N;float nv=sat(dot(N,V));vec2 uv=gl_FragCoord.xy/uRes-n.xy*vec2(uRes.y/uRes.x,1.)*(.05+.20*(1.-nv))*min(1.,th*1.6)*min(1.4,2.2/distance(p,uEye));vec3 bg=min(texture(tCol,clamp(uv,.002,.998)).rgb,vec3(25));
    vec3 E=uSun*.3183*sh*(.35+.65*sat(dot(N,uL)*.6+.4))+amb(vec3(0,1,0));vec3 T=exp(-vec3(1.15,.20,.15)*th);vec3 L=bg*T+vec3(.035,.30,.34)*E*(1.-exp(-th*1.5))*.85;float f=.02+.98*pow(1.-nv,5.);vec3 r=reflect(-V,N);L=mix(L,skyAt(vec3(r.x,abs(r.y)*.9+.02,r.z),1.5)*(r.y<0.?.35:1.),f*.9);
    L+=uSun*sh*(pow(sat(dot(r,uL)),260.)*2.4+pow(sat(dot(r,uL)),24.)*.05);L+=vec3(.25,.85,.80)*E*pow(sat(dot(-N,uL)*.7+.3),3.)*.30*sh*(1.-exp(-th*2.));return L+vec3(.10,.42,.44)*E*pow(1.-nv,2.5)*.35;}`;
  const field = `${common}${landGLSL}${skin}uniform vec4 uB[${N}],uC,uCore;uniform vec3 uSq;uniform float uJig,uIn,uEta;in vec3 vB;out vec4 o;
   float map(vec3 p){vec3 q=(p-uC.xyz);q.y=(q.y+uC.w)/uSq.y-uC.w;q.xz/=uSq.x;float d=1e3,k=uC.w*.64;for(int i=0;i<${N};i++){if(uB[i].w<=0.)continue;float e=length(q-uB[i].xyz)-uB[i].w,h=max(k-abs(d-e),0.)/k;d=min(d,e)-h*h*k*.25;}
    vec3 a=q/uC.w;return d*min(uSq.x,uSq.y)+uC.w*(.006+.060*uJig)*(sin(a.x*3.1+uTime*7.)*sin(a.y*3.7-uTime*6.1)+sin(a.z*3.4+uTime*5.3)*.7);}
   vec3 nor(vec3 p){vec2 e=vec2(1,-1)*uC.w*.02;return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}`;
  const main = under => `void main(){vec3 d=normalize(vB-uEye),m=vC-uEye;float R=uSq.z,b=dot(m,d),q=R*R-dot(m,m)+b*b;if(q<0.)discard;q=sqrt(q);float t=max(.05,b-q),e=b+q;bool hit=false;for(int i=0;i<${phone ? 30 : 44};i++){float s=map(uEye+d*t);if(s<.0015*t){hit=true;break;}t+=s*.92;if(t>e)break;}if(!hit)discard;vec3 p=uEye+d*t;
    ${under ? 'if(uIn<.5||p.y>uEta+.12)discard;' : ''}vec4 cp=uVP*vec4(p${under ? '' : '-d*.03'},1);gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,1.);vec3 N=nor(p),V=-d,r=refract(d,N,.80);if(r==vec3(0))r=d;float th=0.,s=uC.w*.24;vec3 x=p+r*s*.3;for(int i=0;i<9;i++){if(map(x)>0.)break;th+=s;x+=r*s;}
    vec3 k=uCore.xyz-p;float a=max(0.,dot(k,r)),D=length(k-r*a),g=exp(-pow(D/uCore.w,2.)*2.2)+.28*exp(-D/uCore.w*.9);float sh=shade(p,N,ign(gl_FragCoord.xy));vec3 G=WARM*g*(dot(light(),vec3(.3,.5,.2))*1.25+.05+.25*uNight);
    ${under ? 'vec3 E=uSun*.3183*sh*(.4+.6*sat(N.y))+amb(vec3(0,1,0));float w=max(0.,uEta-p.y);vec3 L=(vec3(.06,.40,.42)*E*(.55+.45*sat(N.y))+vec3(.2,.7,.7)*E*pow(1.-sat(dot(N,V)),2.)*.4)*exp(-vec3(.36,.062,.043)*w*.8)+G*1.5;' : 'vec3 L=liquid(p,N,V,th+.05,sh)+G;'}o=vec4(air(L,p),1);}`;
  const cube = new THREE.BoxGeometry(2, 2, 2), bound = { value: new THREE.Vector4(0, 0, 0, 1) }; u.uBox = bound;
  for (const [s, under] of [[scene, true], [over, false]]) { const m = new THREE.Mesh(cube, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, side: THREE.BackSide, vertexShader: `uniform vec4 uBox;out vec3 vB;flat out vec3 vC;void main(){vC=uBox.xyz;vB=uBox.xyz+position*uBox.w;gl_Position=projectionMatrix*viewMatrix*vec4(vB,1);}`, fragmentShader: field.replace('in vec3 vB;', 'in vec3 vB;flat in vec3 vC;') + main(under) })); m.frustumCulled = false; m.renderOrder = 4.5; s.add(m); b['mesh' + (under ? 'In' : '')] = m; }
  // thrown and gathered water, and spray
  const cap = 128, ball = new THREE.IcosahedronGeometry(1, 3), gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', ball.attributes.position); const gA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), gB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); gA.setUsage(THREE.DynamicDrawUsage); gB.setUsage(THREE.DynamicDrawUsage); gg.setAttribute('aA', gA); gg.setAttribute('aB', gB); gg.instanceCount = 0;
  { const m = new THREE.Mesh(gg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: `in vec4 aA,aB;out vec3 vP,vN;out float vR;uniform float uTime;void main(){float s=length(aB.xyz),k=1.+min(1.6,s*.075);vec3 d=s>.1?aB.xyz/s:vec3(0,1,0),n=position;float w=1.+.16*sin(n.x*4.+uTime*19.+aB.w*9.)*sin(n.y*5.-uTime*15.+aB.w*5.);float a=dot(n,d);vec3 v=(n+d*a*(k-1.))*w/sqrt(k);vP=aA.xyz+v*aA.w;vN=normalize(n-d*a*(1.-1./k)*.8);vR=aA.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`,
      fragmentShader: `${common}${landGLSL}${skin}in vec3 vP,vN;in float vR;out vec4 o;void main(){vec3 N=normalize(vN),V=normalize(uEye-vP);o=vec4(air(liquid(vP,N,V,vR*1.8*sat(dot(N,V))+.04,shadeFar(vP)),vP),1);}` })); m.frustumCulled = false; m.renderOrder = 4.6; over.add(m); }
  // what the sun sees of all this
  { const vs = `in vec4 aA;void main(){gl_Position=projectionMatrix*viewMatrix*vec4(aA.xyz+position*aA.w,1);}`, fs = `precision highp float;out vec4 o;void main(){o=vec4(1);}`, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', ball.attributes.position); const A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', A); g.instanceCount = N; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs })); m.frustumCulled = false; shadow[0].add(m); b.sh = A; }
  // the body is a loose bunch of balls on springs round the middle. They lag when it darts off, swing past when it stops, drape over
  // edges and splay out when it lands, and the skin is drawn over whatever shape they make
  const jel = [...Array(N)].map((_, i) => { const y = i ? 1 - 2 * (i - .5) / (N - 1) : 0, a = i * 2.39996, c = i ? Math.sqrt(1 - y * y) : 0; return { d: [Math.cos(a) * c, y * .72 - .06, Math.sin(a) * c], p: [0, 0, 0], v: [0, 0, 0], s: .4 }; });
  const POSE = [[0, 0, .66], [.72, 0, .55], [-.72, 0, .60], [1.32, 0, .38], [-1.45, 0, .48], [-2.1, 0, .35], [-2.7, 0, .24], [-3.2, 0, .15]]; // forward, sideways, size: long and sleek like a seal, nose first, thinning to a tail
  const back = d => { let q = b.p, l = 0; for (const p of path) { const s = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (l + s >= d) { const t = (d - l) / (s || 1); return [mix(q[0], p[0], t), mix(q[1], p[1], t), mix(q[2], p[2], t)]; } l += s; q = p; } return q; };
  const calm = () => jel.forEach(o => { o.p = b.p.map((q, i) => q + o.d[i] * b.r * .4); o.v = [0, 0, 0]; o.s = b.r * .7; });
  let roll = 0, pace = 0, firm = 0; // firm: how settled it is on the ground, eased so the shape never snaps
  function sway(h) {
    const r = b.r, K = 105 * Math.pow(.46 / r, .9), C = .42 * Math.sqrt(K), T = U.uTime.value, f = b.surf, sh = Math.sin(b.head), ch = -Math.cos(b.head), cl = Math.cos(b.lean), sl = Math.sin(b.lean), gapd = r * .66 * stretch, shrink = 1 / Math.cbrt(1 + stretch * 1.7); let wide = 0; const vx = b.v[0], vz = b.v[2], sv = Math.hypot(vx, vz), go = b.ground ? (1 - f) * ease(.4, 5, sv) : 0, hx = vx / (sv || 1), hz = vz / (sv || 1); if (b.ground) roll += sv / (r * 1.5) * h; pace += (go - pace) * (1 - Math.exp(-h * 9)); firm += ((b.ground ? 1 : 0) - firm) * (1 - Math.exp(-h * 7));
    const cr = Math.cos(roll), sr = Math.sin(roll), tip = d => { const a = d[0] * hx + d[2] * hz, y = d[1], s = -d[0] * hz + d[2] * hx, A = a * cr + y * sr, Y = y * cr - a * sr; return [mix(d[0], hx * A - hz * s, go), mix(y, Y, go), mix(d[2], hz * A + hx * s, go)]; }; // it rolls, lumps and all
    jel.forEach((o, i) => { const t = i / (N - 1), a = T * .9 + i * 2.1, e = r * (i % 2 ? .66 : .50), w = r * mix(.14, .05, firm), P = POSE[i], tr = back(gapd * i); const dd = tip(o.d), c = [dd[0] * e + Math.cos(a) * w, dd[1] * e + Math.sin(a * 1.3) * w * .6, dd[2] * e + Math.sin(a) * w], z = P[0] * r, y = P[1] * r + clamp(veer * .16, -.4, .4) * z * z / r * .55, u = [sh * z - ch * y * cl, -y * sl, ch * z + sh * y * cl]; const G = []; for (let k = 0; k < 3; k++) G[k] = b.p[k] + mix(mix(i ? c[k] : 0, tr[k] - b.p[k], stretch), u[k], f);
      if (f > .02 && b.touch && i) { const w = near(G[0], G[2]); if (w && w.h > .1) G[1] += (clamp(w.y - r * (.40 - .07 * Math.max(0, -P[0])), b.p[1] - 1.8 * r, b.p[1] + 1.2 * r) - G[1]) * f; } // it lies along the water, whatever shape that is
      const kk = i ? 1 : 5; let D = 0; for (let k = 0; k < 3; k++) { o.v[k] += ((G[k] - o.p[k]) * K * kk - (o.v[k] - b.v[k]) * C * (i ? 1 : 2.4)) * h; o.p[k] += o.v[k] * h; D += (o.p[k] - b.p[k]) ** 2; }
      D = Math.sqrt(D); const lim = r * (i ? 1.15 + 3.3 * stretch + 2.9 * f : .35); if (D > lim) { for (let k = 0; k < 3; k++) { const n = (o.p[k] - b.p[k]) / D; o.p[k] = b.p[k] + n * lim; const q = (o.v[k] - b.v[k]); o.v[k] = b.v[k] + q * .8; } D = lim; } wide += D / r;
      o.t = mix(mix(i ? .46 : .80, shrink * (1 - .80 * t), stretch), P[2], f);
      const g = at(o.p[0], o.p[2]) + o.t * r * .62; const by = (g - o.p[1]) * (1 - ease(.25, .8, (g - b.p[1]) / r)); if (by > 0) { o.p[1] += by * (1 - Math.exp(-h * 45)); if (o.v[1] < 0) { const k = -o.v[1] * .55 / (D || 1); o.v[0] += (o.p[0] - b.p[0]) * k; o.v[2] += (o.p[2] - b.p[2]) * k; o.v[1] = 0; } } });
    // what spreads out gets thinner, so it never looks like more water than it is
    const k = Math.cbrt(1 / (1 + Math.max(0, wide / N - .42) * 1.1 * (1 - f) * (1 - stretch))); for (const o of jel) o.s += (o.t * k * r - o.s) * (1 - Math.exp(-h * 14)); }
  function draw() {
    const r = b.r, sag = .10 * firm * (1 - pace), y = clamp(1 - sag + pace * .13 * Math.sin(roll * 2) + squash + Math.min(.12, Math.max(0, b.v[1]) * .012), .58, 1.4), xz = 1 / Math.sqrt(y); u.uC.value.set(b.p[0], b.p[1], b.p[2], r); u.uSq.value.set(xz, y, 0); u.uJig.value = jig; u.uIn.value = b.wet > .02 ? 1 : 0; u.uEta.value = b.eta;
    let far = r; jel.forEach((o, i) => { const q = o.p.map((v, k) => v - b.p[k]); u.uB.value[i].set(q[0], q[1], q[2], o.s); far = Math.max(far, Math.hypot(...q) + o.s); b.sh.setXYZW(i, o.p[0], o.p[1], o.p[2], o.s * .92); });
    b.sh.needsUpdate = true; far = far * 1.45 + .1; u.uSq.value.z = far; bound.value.set(b.p[0], b.p[1], b.p[2], far); const f = Math.hypot(...b.v) || 1, l = r * .16 * Math.min(1, f / 6); u.uCore.value.set(b.p[0] + b.v[0] / f * l, b.p[1] + b.v[1] / f * l + r * .05, b.p[2] + b.v[2] / f * l, Math.max(.075, r * .22));
    let c = 0; for (const g of gobs) { if (c >= cap) break; gA.setXYZW(c, g.p[0], g.p[1], g.p[2], g.kind === 2 ? g.r * (1 - g.t / 1.1) : g.r); gB.setXYZW(c, g.v[0], g.v[1], g.v[2], c * .37); c++; } gg.instanceCount = c; gA.needsUpdate = gB.needsUpdate = true;
  }
  return Object.assign(b, { gobs, step, START, MOST, LEAST, see(v) { b.mesh.visible = v; b.meshIn.visible = v; },
    put(x, z, vol = b.vol) { const g = at(x, z), w = near(x, z), e = w && w.h > .1 ? w.y : g < 0 ? 0 : -99; b.vol = vol; b.r = radius(vol); b.p = [x, Math.max(g + b.r + .5, e + .1), z]; b.last = [...b.p]; b.v = [0, 0, 0]; b.hug = 0; b.wall = [0, 0, 0]; path.length = 0; squash = squashV = jig = stretch = 0; surfing = false; b.surf = b.lean = b.glide = 0; water.u.uWaveK.value.w = 0; load = -1; slam = wasG = false; fuse = b.boom = b.jet = 0; for (const d of due) water.give(d.p[0], d.p[2], 1, d.vol); due = []; gey.clear(); sheets.clear(); b.pull = 0; b.on = false; calm(); draw(); } });
}
