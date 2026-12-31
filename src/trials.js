// Three rough ideas for what the game could be, picked from a menu at the start. Test page only.
// The Cycle: you fall as rain, run down to the sea, rise as mist, drift home and fall again; four rounds make a day.
// The Run: from the top of the river, over the fall and out among the sea stacks, against the clock and your own ghost.
// The Chase: a pod of dolphins crosses the bay. Keep with them and leap when they leap.
import * as THREE from 'three';
import { common } from './light.js';
import { makePod } from './dolphins.js';

const { sin, cos, PI, hypot, max, min, exp, floor, atan2, abs } = Math, clamp = (v, a, b) => min(b, max(a, v)), wrap = a => atan2(sin(a), cos(a)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const $ = id => document.getElementById(id), clock = t => `${floor(t / 60)}:${String(floor(t % 60)).padStart(2, '0')}.${floor(t * 10 % 10)}`;
// the line every idea shares: down the high river, over the fall, down the terraces, through the lagoon and out past the bar
const SPINE = [[-15, -236], [-14, -222], [-12, -204], [-9, -190], [-7, -178], [2, -158], [14, -140], [10, -122], [18, -104], [22, -84], [14, -66], [2, -48], [-14, -30], [-30, -12], [-35, 6], [-32, 26], [-14, 50], [14, 78], [40, 104], [55, 130], [52, 158], [36, 186], [28, 214]];
const curve = (w, per) => { const o = []; for (let i = 0; i < w.length - 1; i++) for (let j = 0; j < per; j++) { const t = j / per, q = k => w[clamp(k, 0, w.length - 1)]; o.push([0, 1].map(k => { const a = q(i - 1)[k], b = q(i)[k], c = q(i + 1)[k], d = q(i + 2)[k]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); })); } o.push([...w.at(-1)]); return o; };
const even = (w, gap) => { const f = curve(w, 24), o = [f[0]]; let a = 0; for (let i = 1; i < f.length; i++) { a += hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]); if (a >= gap) { a = 0; o.push(f[i]); } } return o; };

export function makeTrials({ U, G, water, blob, me, view, scene, over, shadow, note, sound, pad, phone, top0, setTime, getTime, go, weather, rain, ring, keys }) {
  // ---- lights in the air and in the water: x y z size, and r g b strength
  const N = phone ? 260 : 520, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
  const attr = (geo, n, name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; }, aM = attr(g, N, 'aM'), aC = attr(g, N, 'aC'); let n = 0;
  const VS = `in vec4 aM,aC;out vec2 vQ;out vec4 vC;out float vZ,vR;out vec3 vW;void main(){vec4 e=viewMatrix*vec4(aM.xyz,1);vZ=-e.z;vR=aM.w;e.xy+=position.xy*aM.w;vQ=position.xy;vC=aC;vW=aM.xyz;gl_Position=projectionMatrix*e;}`, DEEP = `float z=texture(tDep,gl_FragCoord.xy/uRes).r*2.-1.;z=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));`;
  const lights = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: VS,
    fragmentShader: `${common}uniform highp sampler2D tDep;uniform vec2 uRes,uNF;in vec2 vQ;in vec4 vC;in float vZ,vR;in vec3 vW;out vec4 o;void main(){float d=dot(vQ,vQ);if(d>1.)discard;${DEEP}float a=smoothstep(-.7*vR,.5*vR,z-vZ+.5*vR)*smoothstep(.2,1.2,vZ);float g=pow(1.-sqrt(d),3.)*.55+exp(-d*38.)*2.2;vec3 L=max(vec3(.35),uSun*.10+uSH[0]*.8);o=vec4(vC.rgb*L*g*a*vC.a*1.6,0.);}` })); lights.frustumCulled = false; lights.renderOrder = 9; over.add(lights);
  const GOLD = [1, .78, .40], BLUE = [.35, .85, 1], WHITE = [.9, .95, 1], ROSE = [1, .5, .55], put = (x, y, z, s, c, a) => { if (n >= N || a < .01 || s < .01) return; aM.array.set([x, y, z, s], n * 4); aC.array.set([...c, a], n * 4); n++; };
  // ---- mist: soft lit puffs, for when you are a cloud
  const NC = phone ? 26 : 54, cg = new THREE.InstancedBufferGeometry(); cg.setAttribute('position', g.getAttribute('position')); cg.setIndex(g.getIndex()); const cM = attr(cg, NC, 'aM'), cC = attr(cg, NC, 'aC'), tufts = [...Array(NC)].map((_, i) => { const a = i * 2.4, r = Math.sqrt((i + .5) / NC); return { x: cos(a) * r, z: sin(a) * r, y: (Math.random() - .3) * (1 - r * .7), s: .55 + .6 * Math.random(), k: Math.random() * 9, p: null }; });
  const mist = new THREE.Mesh(cg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VS,
    fragmentShader: `${common}uniform highp sampler2D tDep;uniform vec2 uRes,uNF;in vec2 vQ;in vec4 vC;in float vZ,vR;in vec3 vW;out vec4 o;void main(){float d=length(vQ);if(d>1.)discard;${DEEP}float n=fbm(vQ*1.7+vC.x*17.+uTime*.05)*.9+.1*fbm(vQ*5.+vC.x*9.),a=smoothstep(1.,.1,d+(.62-n)*.9)*smoothstep(0.,vR*.8,z-vZ+vR*.3)*smoothstep(.6,3.,vZ)*vC.a;vec3 V=normalize(uEye-vW);vec3 N=normalize(vec3(vQ.x,vQ.y+.25,.6));vec3 L=uSun*(.05+.24*sat(vC.y+vQ.y*.5)+.25*pow(sat(dot(-V,uL)),6.))+amb(vec3(0,1,0))*(.75+.35*vC.y);o=vec4(air(L,vW)*a,a)*.999;}` })); mist.frustumCulled = false; mist.visible = false; mist.renderOrder = 8.5; over.add(mist);
  const pod = makePod({ U, G, scene, shadow, phone, ring, blob, puff: blob.puff, sound, me });

  let on = '', t = 0, going = false, cloud = 0, cold = 0;
  const here = (x, z) => { const w = water.near(x, z); return w && w.h > .1 ? w.y : G.feet(x, z) < -.3 ? 0 : max(top0(x, z), G.feet(x, z)); };
  const say = (a, b = '', s = 3) => { $('bigA').textContent = a; $('bigB').textContent = b; $('big').className = 'on'; clearTimeout(say.t); say.t = setTimeout(() => $('big').className = '', s * 1000); };
  const hud = (a, b = '') => { if (hud.a !== a) $('runA').textContent = hud.a = a; if (hud.b !== b) $('runB').textContent = hud.b = b; };
  const at = (x, z, yaw, V = blob.START) => { blob.free = null; cloud = 0; blob.put(x, z, V); view.aim = [...blob.p]; view.look = 1.2; view.dist = 7; me.yaw = yaw; me.pitch = -.22; };
  const read = k => { try { return JSON.parse(localStorage.getItem('valley.' + k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem('valley.' + k, JSON.stringify(v)); } catch { /* not kept here */ } }, best = { run: read('run'), day: read('day') };
  const speed = () => hypot(...blob.v), dist = q => hypot(q[0] - blob.p[0], q[1] - blob.p[1], q[2] - blob.p[2]);

  // ---- The Cycle
  const cyc = { lap: 0, stage: '', got: 0, all: 0, total: 0, drops: [], T: 0, h: 0, from: 0 }, HOURS = [6.6, 11.5, 17.2, 21.5, 30.6], NAMES = ['Dawn', 'Noon', 'Sunset', 'Night'];
  const SUNPOOL = [28, 214], PEAK = [-15, -232];
  function sow(lap) { const base = even(SPINE, phone ? 9 : 6.5), o = []; let side = 0; base.forEach((q, i) => { if (i < 3) return; const p = base[i - 1], dx = q[0] - p[0], dz = q[1] - p[1], l = hypot(dx, dz) || 1, w = sin(i * (.42 + .07 * lap) + lap * 1.7) * (q[1] > 40 ? 6 : q[1] > -160 ? 4.5 : 2.2), x = q[0] - dz / l * w, z = q[1] + dx / l * w, g = G.feet(x, z), y0 = here(x, z), hop = (i % 13) < 5 && q[1] > -170 ? sin(((i % 13) + .5) / 5 * PI) * (q[1] > 40 ? 4.2 : 2.4) : 0; if (G.at(x, z) > max(y0, g) + .3) return; o.push({ p: [x, y0 + .75 + hop, z], a: 1, k: i * .7, got: 0 }); }); return o; }
  function startCycle() { cyc.lap = 0; cyc.total = cyc.all = 0; cyc.T = 0; fallAgain(); }
  function fallAgain() { cyc.drops = sow(cyc.lap); cyc.got = 0; cyc.all += cyc.drops.length; cyc.stage = 'rain'; cyc.t = 0; setTime(HOURS[cyc.lap]); at(PEAK[0], PEAK[1], 3.0, .16); blob.p[1] = 88; blob.v = [0, -2, 3]; view.aim = [...blob.p]; cloud = 1; blob.free = descend; say(NAMES[cyc.lap], cyc.lap ? '' : 'You are rain. Follow the light to the sea.', 4); }
  // falling: a drop among drops. You can steer, and it lands you in the river
  function descend(h, inp) { const v = blob.v, p = blob.p; v[1] = max(-16, v[1] - 9 * h); v[0] += (inp.x * 5 + (PEAK[0] - p[0]) * .8 - v[0]) * 2 * h; v[2] += (inp.z * 5 + (PEAK[1] - p[2]) * .8 - v[2]) * 2 * h; for (let i = 0; i < 3; i++) p[i] += v[i] * h; if (p[1] < here(p[0], p[2]) + .6) { blob.free = null; blob.v = [0, -5, 6]; cyc.stage = 'river'; sound.plop(5, 1); pad.shake(.5, .6, 160); ring(p[0], p[2], .7); burst(p, 40, 4); } }
  const burst = (p, k, s) => { for (let i = 0; i < (phone ? k >> 1 : k); i++) { const a = Math.random() * 6.283, q = Math.random(); blob.puff([p[0], p[1] + .1, p[2]], [cos(a) * s * q, s * (.6 + Math.random()), sin(a) * s * q], .03 + .09 * Math.random() ** 2, 1.2, 10, .8); } };
  // rising and drifting: you steer, the wind does the rest
  function drift(h, inp) { const v = blob.v, p = blob.p, dx = PEAK[0] - p[0], dz = PEAK[1] - p[2], d = hypot(dx, dz) || 1, up = cyc.t < 2.6, high = max(64, G.feet(p[0], p[2]) + 24, 84); const wind = up ? 1.5 : 35 * ease(0, 3, cyc.t - 2.6), tx = dx / d * wind + inp.x * 17, tz = dz / d * wind + inp.z * (inp.z * dz > 0 ? 10 : 5), k = 1 - exp(-h * 1.5); v[0] += (tx - v[0]) * k; v[2] += (tz - v[2]) * k; v[1] += (clamp((high - p[1]) * .6, -8, 24) - v[1]) * k; for (let i = 0; i < 3; i++) p[i] += v[i] * h; if (d < 16 && cyc.t > 5) cyc.stage = 'home'; }
  function cycle(dt) {
    cyc.t += dt; cyc.T += dt; const p = blob.p, R = 1.7 + blob.r;
    if (cyc.stage === 'river' || cyc.stage === 'sea') {
      for (const q of cyc.drops) { if (q.got) continue; const d = dist(q.p); if (d < R + 3.4) { const k = min(1, (6 + speed() * .9) * dt / max(d, .01)); for (let i = 0; i < 3; i++) q.p[i] += (p[i] - q.p[i]) * k; } if (d < R) { q.got = 1; cyc.got++; cyc.total++; cyc.run = cyc.last > cyc.T - 1.3 ? cyc.run + 1 : 1; cyc.last = cyc.T; blob.vol = min(1.5, blob.vol + 1.15 / cyc.drops.length); blob.glow = max(blob.glow, .8); sound.chime(min(15, cyc.run), cyc.run > 5); pad.shake(.12, .3, 50); } }
      const s = [SUNPOOL[0] - p[0], SUNPOOL[1] - p[2]], d = hypot(...s); if (p[2] > 60 && cyc.stage === 'river') { cyc.stage = 'sea'; say('The sea', 'Swim into the column of light.', 3.5); }
      if (d < 26 && cyc.stage === 'sea') { const k = (1 - d / 26) * 26 * dt; blob.v[0] += s[0] / d * k; blob.v[2] += s[1] / d * k; } /* it draws you in */ if (d < 13 && cyc.stage === 'sea') { cyc.stage = 'rise'; cyc.t = 0; cyc.h = getTime(); cyc.v = blob.vol; cloud = 1; blob.free = drift; blob.v = [blob.v[0] * .4, 9, blob.v[2] * .4]; for (const f of tufts) f.p = null; cyc.sky = []; for (let i = 0; i < 26; i++) { const q = .16 + .74 * i / 25, w = 34 * sin(i * .52 + cyc.lap * 2.1); cyc.sky.push({ p: [mix(SUNPOOL[0], PEAK[0], q) + w, 84 + 3 * sin(i * .9), mix(SUNPOOL[1], PEAK[1], q)], got: 0 }); } cyc.all += 26; cyc.turn = wrap(atan2(PEAK[0] - p[0], p[2] - PEAK[1]) - me.yaw); burst(p, 120, 7); ring(p[0], p[2], 1); sound.chime(8, true); sound.swell?.(); pad.shake(.6, .8, 420); say('You are mist', cyc.lap < 3 ? 'The wind takes you home. Lean to steer.' : 'Home, for the last time.', 4); }
    } else if (cyc.stage === 'rise') { const a = HOURS[cyc.lap], b = HOURS[cyc.lap + 1]; setTime(mix(a, b, ease(1, 13, cyc.t)) % 24); blob.vol = max(.16, blob.vol - dt * .06);
      // the air turns as it rises, and you with it, until you face home
      const w = cyc.turn * (1 - exp(-dt * 1.25)) * ease(0, 1.2, cyc.t); me.yaw += w; cyc.turn -= w; view.look = max(view.look, .5);
      for (const q of cyc.sky) { if (!q.got && hypot(q.p[0] - p[0], q.p[2] - p[2]) < 9) { q.got = 1; cyc.got++; cyc.total++; cyc.run = cyc.last > cyc.T - 1.3 ? cyc.run + 1 : 1; cyc.last = cyc.T; sound.chime(min(15, cyc.run), cyc.run > 5); pad.shake(.1, .25, 50); } if (!q.got) put(q.p[0], q.p[1], q.p[2], 2.6, GOLD, 1.3); } }
    else if (cyc.stage === 'home') { if (++cyc.lap > 3) { finish(); return; } fallAgain(); }
    // what to see
    for (const q of cyc.drops) if (!q.got) put(q.p[0], q.p[1] + .15 * sin(t * 2.2 + q.k), q.p[2], .78, GOLD, .95 * clamp((95 - hypot(q.p[0] - me.x, q.p[2] - me.z)) / 25, 0, 1));
    if (cyc.stage === 'river' || cyc.stage === 'sea') { const f = clamp((260 - hypot(SUNPOOL[0] - me.x, SUNPOOL[1] - me.z)) / 60, 0, 1); for (let i = 0; i < 90; i++) { const q = (i / 90 + t * .03) % 1, a = i * 2.4 + t * .6, R = 11 - 6 * q; put(SUNPOOL[0] + cos(a) * R, q * 60, SUNPOOL[1] + sin(a) * R, 1.8 + 2.2 * q, GOLD, f * (1 - q) ** .7 * 1.5); } for (let i = 0; i < 14; i++) put(SUNPOOL[0], 3 + i * 5, SUNPOOL[1], 11 - i * .4, GOLD, f * .16 * (1 - i / 14)); }
    if (cyc.stage === 'rain') for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 1.5 + i * .16, y = ((i * .377 - t * .25) % 1 + 1) % 1; put(p[0] + cos(a) * r, p[1] - 9 + 18 * y, p[2] + sin(a) * r, .16, WHITE, .8); }
    hud(`${cyc.got}`, `${NAMES[cyc.lap]}`);
  }
  function finish() { const s = `${cyc.total} of ${cyc.all} lights, in ${clock(cyc.T)}`; const b = best.day; if (!b || cyc.total > b) { best.day = cyc.total; write('day', cyc.total); } stop(); at(PEAK[0], PEAK[1], 3.0); say('A day, all the way round', s, 7); setTimeout(() => menu(true), 7000); }

  // ---- The Run
  // [x, z, how high over the water its middle is]. A high one wants a leap. Miss one and it costs two seconds, never a way back
  const HIGH = 5.6, LINE = [[-12.5, -208, 2.2], [-6, -174, 0], [12, -138, 2.6], [18, -100, 2.6], [8, -56, 2.6], [-31, -8, 2.2], [-20, 42, 2.2], [36, 98, 2.4], [55, 138, HIGH]], OUT = [.02, .10, .18, .27, .35].map((f, i) => { const q = pod.way[floor(f * pod.way.length)]; return [q[0], q[1], i % 2 ? HIGH : 2.4]; });
  const gates = [...LINE, ...OUT].map(([x, z, h], i, a) => { const p = a[i - 1] || [-15, -232], e = a[i + 1] || a[i], l = hypot(e[0] - p[0], e[1] - p[1]) || 1; return { x, z, h, n: [(e[0] - p[0]) / l, (e[1] - p[1]) / l], last: i === a.length - 1 }; });
  const run = { i: 0, T: 0, live: false, path: [], split: [], ghost: null };
  function startRun() { for (const q of gates) q.y = q.h ? max(here(q.x, q.z), G.at(q.x, q.z)) + q.h : 53; run.i = 0; run.miss = 0; setTime(9.4); run.T = 0; run.live = false; run.path = []; run.split = []; run.ghost = best.run; at(-15, -234, 3.0); say('The Run', best.run ? `Source to sea. Beat ${clock(best.run.T)}.` : 'Source to sea, through the rings. The clock starts when you do.', 4); }
  function race(dt) {
    const p = blob.p; if (!run.live && speed() > 2.5) run.live = true; if (run.live) { run.T += dt; const k = floor(run.T * 10); while (run.path.length <= k) run.path.push(p.map(q => +q.toFixed(1))); }
    const q = gates[run.i]; if (q) { const dx = p[0] - q.x, dz = p[2] - q.z, d = hypot(dx, p[1] - q.y, dz), past = dx * q.n[0] + dz * q.n[1], side = abs(dx * q.n[1] - dz * q.n[0]); if (d < 5.6 || past > 1.5 && past < 30 && side < 45) { if (d >= 5.6) { run.T += 2; run.miss++; say('+2', '', 1); } const s = run.ghost?.split?.[run.i]; run.split.push(run.T); if (d < 5.6) { sound.chime(run.i + 1, true); pad.shake(.3, .6, 110); blob.glow = 1.2; burst([p[0], p[1], p[2]], 26, 5); } if (s != null && d < 5.6) say(`${run.T <= s ? '−' : '+'}${abs(run.T - s).toFixed(1)}`, '', 1.1); run.i++; if (run.i === gates.length) { const T = run.T, old = best.run?.T; if (!old || T < old) { best.run = { T, split: run.split, path: run.path }; write('run', best.run); } run.live = false; say(clock(T), !old ? 'Your first time. Your ghost will be waiting.' : T < old ? `A new best, by ${(old - T).toFixed(1)} s` : `${(T - old).toFixed(1)} s behind your best`, 6); setTimeout(() => on === 'run' && run.i === gates.length && startRun(), 6500); } } }
    for (let j = run.i; j < min(gates.length, run.i + 3); j++) { const q = gates[j], first = j === run.i, M = phone ? 18 : 34; for (let i = 0; i < M; i++) { const a = i / M * 2 * PI + t * (first ? .6 : .2), r = 4.1; put(q.x - q.n[1] * cos(a) * r, q.y + sin(a) * r, q.z + q.n[0] * cos(a) * r, first ? 1.05 : .6, first ? q.last || q.h === HIGH ? ROSE : GOLD : BLUE, first ? 1.1 : .55); } }
    if (run.ghost && run.live) { const k = run.T * 10, a = run.ghost.path; for (let i = 0; i < 16; i++) { const e = k - i * .55; if (e < 0 || e >= a.length - 1) continue; const u = floor(e), f = e - u, x = a[u], y = a[u + 1]; put(mix(x[0], y[0], f), mix(x[1], y[1], f), mix(x[2], y[2], f), 1.5 * (1 - i / 18), BLUE, .8 * (1 - i / 16)); } }
    hud(clock(run.T), run.ghost ? `best ${clock(run.ghost.T)}` : `${run.i} of ${gates.length}`);
  }

  // ---- The Chase
  const ch = { bond: 0, T: 0, best: 0, done: false };
  function startChase() { ch.bond = 0; ch.T = 0; ch.done = false; at(20, 176, PI, .6); pod.start(blob.p); say('The Chase', 'Stay with the dolphins. Leap when they leap.', 4.5); }
  function chase(dt) { ch.T += dt; const s = pod.step(dt, blob); if (!ch.done) { ch.bond = clamp(ch.bond + dt * (s.near < 15 ? .013 : s.near < 26 ? .002 : -.02) + (s.together ? .09 : 0), 0, 1); if (s.together) { sound.chime(4 + floor(ch.bond * 9), true); blob.glow = 1.3; say('Together', '', 1.1); pad.shake(.4, .8, 160); } if (ch.bond >= 1) { ch.done = true; pod.finale(); say('One of them', `The pod is yours after ${clock(ch.T)}`, 7); setTimeout(() => on === 'chase' && menu(true), 11000); } }
    if (s.near > 30 && s.p) for (let i = 0; i < 9; i++) put(s.p[0], 2 + i * 2.6 + sin(t * 3 + i), s.p[2], 1.4, BLUE, .8 * (1 - i / 9)); hud(`${floor(ch.bond * 100)}%`, s.near > 26 ? 'They are getting away' : 'with the pod'); }

  function stop() { on = ''; blob.free = null; cloud = 0; pod.stop(); document.body.classList.remove('trial'); run.live = false; if (cyc.lap && getTime() > 19.5) setTime(9.4); }
  function start(k) { stop(); menu(false); if (me.fly) return; blob.gobs.length = 0; t = 0; if (k) { on = k; document.body.classList.add('trial'); hud.a = hud.b = null; ({ cycle: startCycle, run: startRun, chase: startChase })[k](); } }
  let loud = true, heard = false; function menu(v) { $('pick').hidden = !v; document.body.classList.toggle('picking', !!v); if (v) { at(PEAK[0], PEAK[1], 3.0); $('how').textContent = pad.on ? 'Left stick moves, right stick looks. L2 boosts, × jumps, R2 dives.' : matchMedia('(pointer:coarse)').matches ? 'Thumb pad moves, drag to look. Boost, Jump and Dive are on the right.' : 'WASD and the mouse. Shift boosts, Space jumps, C dives.'; }  if (v) $('pick').querySelector('button').focus?.(); }
  $('pick').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'pickSnd') { loud = !loud; b.textContent = loud ? 'Sound is on' : 'Sound is off'; if (heard !== loud && heard) $('snd').click(), heard = false; return; } if (loud && !heard) { $('snd').click(); heard = true; } const k = b.dataset.k; if (k === 'free') { start(''); go('Meadow'); } else if (k === 'top') { start(''); setTime(9.4); at(PEAK[0], PEAK[1], 3.0); } else start(k); document.activeElement?.blur?.(); };
  $('leave').onclick = () => { stop(); menu(true); };

  function step(dt) {
    t += dt; n = 0; if (on === 'cycle') cycle(dt); else if (on === 'run') race(dt); else if (on === 'chase') chase(dt);
    if (keys.has('KeyT') && !cold && on) { cold = 1; start(on); } if (!keys.has('KeyT')) cold = 0;
    g.instanceCount = n; lights.visible = n > 0; if (n) for (const a of [aM, aC]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    const c = blob.free === drift; mist.visible = c; if (c) { const p = blob.p, S = 2.2 + 2.3 * Math.cbrt(cyc.v || .5) * ease(0, 3, cyc.t), rows = tufts.map(f => { const w = [p[0] + f.x * S * 1.5, p[1] + f.y * S * .8, p[2] + f.z * S * 1.5]; f.p = f.p ? f.p.map((q, i) => q + (w[i] - q) * (1 - exp(-dt * (2.2 + 2 * f.s)))) : [...p]; return { f, d: hypot(f.p[0] - me.x, f.p[1] - me.y, f.p[2] - me.z) }; }).sort((a, b) => b.d - a.d); rows.forEach(({ f }, i) => { cM.array.set([...f.p, S * f.s * (.9 + .1 * sin(t * .7 + f.k))], i * 4); cC.array.set([f.k / 9, clamp(.5 + (f.p[1] - p[1]) / S * .6, 0, 1), 0, .30 * ease(0, 1.4, cyc.t)], i * 4); }); cg.instanceCount = NC; cM.needsUpdate = cC.needsUpdate = true; }
  }
  return { step, start, stop, menu, cyc, run, ch, pod, gates, get on() { return on; }, get cloud() { return blob.free ? cloud : 0; }, best };
}
