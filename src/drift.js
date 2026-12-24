// Things the water moves: floating logs, and the walled-up spring. A log is a stiff rod. The water lifts it at three points,
// drags it along at the speed found there, and it knocks against the ground, other logs and you. It pushes back: the simulated
// water is held to the log's own speed round it, so a jam really does dam the stream.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL } from './ground.js';
import { bark } from './forest.js';

const G = 9.81, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), DENS = 620;
// where logs lie at the start: x, z, length, radius, turn
const LOGS = [[-52.6, -122.6, 3.9, .24, .9], [-50.2, -123.6, 3.4, .20, .5], [-49.4, -120.6, 3.7, .27, .75], [-53.2, -119.8, 3.0, .19, 1.4],
  [6, -62, 4.6, .27, .4], [14, -92, 3.8, .22, 2.0], [-2, -45, 4.2, .24, 1.2], [4, 60, 5.4, .31, .3], [-34, 66, 4.4, .25, 1.9], [43, 52, 5.0, .29, 2.7], [-20, 24, 4.0, .23, 1.3],
  [58, 34, 4.8, .27, .2], [-12, -226, 4.4, .25, 1.5], [-15, -170, 5.0, .28, .6], [20, 100, 4.6, .26, 2.2], [-58, 46, 5.2, .30, .4]];

export function makeDrift({ U, water, ground, info, solid, land, scene, shadow, phone }) {
  const n = phone ? 11 : LOGS.length, at = ground.at, N = info.n, P = water.probes, S = info.spring, logs = [];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const place = (l, [x, z, L, r, a], y) => { const m = DENS * Math.PI * r * r * L; Object.assign(l, { p: [x, y ?? at(x, z) + r + .05, z], d: [Math.sin(a), 0, Math.cos(a)], v: [0, 0, 0], w: [0, 0, 0], L, r, m, I: m * L * L / 12, roll: a * 3, turn: 0, gone: 0, seen: water.reads + 2, eta: [null, null, null], hit: 0, wet: 0 }); return l; };
  const lay = () => { for (let i = 0; i < n; i++) { const q = LOGS[i], k = (Math.floor((q[1] + 256) * 2) * N + Math.floor((q[0] + 256) * 2)) * 4, h = water.start.image.data[k]; logs[i] = place(logs[i] || {}, q, at(q[0], q[1]) + Math.max(q[3], h + .05)); } };

  // ---- one step of the logs. What the water is doing comes from points read back a frame or two late
  const NODE = [-.42, 0, .42], FEET = [-.5, -.25, 0, .25, .5], big = { v: 0, x: 0, z: 0 };
  const push = (l, r, j) => { for (let k = 0; k < 3; k++) l.v[k] += j[k] / l.m; const t = cr(r, j); for (let k = 0; k < 3; k++) l.w[k] += t[k] / l.I; };
  const velAt = (l, r) => { const c = cr(l.w, r); return [l.v[0] + c[0], l.v[1] + c[1], l.v[2] + c[2]]; };
  const meff = (l, r, nn) => { const c = cr(r, nn); return 1 / (1 / l.m + dot(c, c) / l.I); };
  function one(l, dt) {
    l.v[1] -= G * dt; let wet = 0;
    for (let k = 0; k < 3; k++) { const w = l.eta[k]; if (!w || w.h < .015 || l.gone) continue; const r = l.d.map(q => q * NODE[k] * l.L), y = l.p[1] + r[1], s = clamp((w.y - y + l.r) / (2 * l.r), 0, 1); if (s <= 0) continue; wet += s / 3; const v = velAt(l, r), rel = [w.x - v[0], -v[1], w.z - v[2]], along = dot(rel, l.d), fast = Math.hypot(...rel);
      if (l.dry && -rel[1] < 0 && v[1] < -2.4 && -v[1] > big.v) { big.v = -v[1]; big.x = l.p[0] + r[0]; big.z = l.p[2] + r[2]; }
      const c = l.m / 3 * s, side = 1 - Math.exp(-dt * (1.6 + 1.5 * fast)), len = 1 - Math.exp(-dt * (.5 + .4 * fast)), up = 1 - Math.exp(-dt * 5); // broadside grips the water harder than end on
      const j = rel.map((q, i) => { const a = along * l.d[i]; return ((q - a) * (i === 1 ? up : side) + a * len) * c; }); j[1] += l.m / 3 * G * dt * s / (DENS / 1000); push(l, r, j); l.turn += (rel[0] * l.d[2] - rel[2] * l.d[0]) * dt * s * .5; }
    l.dry = wet < .02; l.wet = wet;
    // the ground, and walls, which are only steep ground
    for (const f of FEET) { const r = l.d.map(q => q * f * l.L), x = l.p[0] + r[0], y = l.p[1] + r[1], z = l.p[2] + r[2], g = at(x, z); if (y - l.r > g + .02 && y - l.r > Math.max(at(x + .5, z), at(x - .5, z), at(x, z + .5), at(x, z - .5))) continue;
      let gx = at(x + .4, z) - at(x - .4, z), gz = at(x, z + .4) - at(x, z - .4); gx /= .8; gz /= .8; const q = 1 / Math.sqrt(1 + gx * gx + gz * gz), nn = [-gx * q, q, -gz * q], gap = (y - g) * q - l.r; if (gap > 0) continue;
      const v = velAt(l, r), vn = dot(v, nn), want = Math.min(1.6, -gap * 7), jn = Math.max(0, want - vn) * meff(l, r, nn) * .55; if (vn < -l.hit) l.hit = -vn; if (jn <= 0) continue; push(l, r, nn.map(q => q * jn)); const u = velAt(l, r), un = dot(u, nn), t = u.map((q, i) => q - un * nn[i]), s = Math.hypot(...t); if (s > 1e-4) { const jt = Math.min(.42 * jn, s * meff(l, r, t.map(q => q / s)) * .5); push(l, r, t.map(q => -q / s * jt)); } }
    const damp = Math.exp(-dt * (.15 + 1.1 * wet)); for (let k = 0; k < 3; k++) { l.w[k] = clamp(l.w[k] * damp, -7, 7); l.v[k] = clamp(l.v[k], -26, 26); l.p[k] += l.v[k] * dt; } l.v[0] *= 1 - .02 * dt; l.v[2] *= 1 - .02 * dt;
    const t = cr(l.w, l.d); for (let k = 0; k < 3; k++) l.d[k] += t[k] * dt; const e = Math.hypot(...l.d); for (let k = 0; k < 3; k++) l.d[k] /= e; const spin = dot(l.w, l.d); for (let k = 0; k < 3; k++) l.w[k] -= spin * l.d[k]; // rolling is only for show
    l.turn *= Math.exp(-dt * 1.2); l.roll += l.turn / l.r * dt * .6; if (Math.hypot(...l.v) < .05 && l.dry) for (let k = 0; k < 3; k++) { l.v[k] *= .9; l.w[k] *= .9; } }
  function near(a, b) { // closest points of two logs, as distances from their middles
    const r = [a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]], B = dot(a.d, b.d), c = dot(a.d, r), f = dot(b.d, r), D = 1 - B * B; let s = D > 1e-4 ? clamp((B * f - c) / D, -a.L / 2, a.L / 2) : 0, t = clamp(B * s + f, -b.L / 2, b.L / 2); s = clamp(B * t - c, -a.L / 2, a.L / 2); return [s, t]; }
  function pair(a, b) { const R = (a.L + b.L) / 2 + 1; if (Math.abs(a.p[0] - b.p[0]) > R || Math.abs(a.p[2] - b.p[2]) > R) return; const [s, t] = near(a, b), ra = a.d.map(q => q * s), rb = b.d.map(q => q * t), e = [0, 1, 2].map(k => a.p[k] + ra[k] - b.p[k] - rb[k]), D = Math.hypot(...e), gap = D - a.r - b.r; if (gap > 0) return; const nn = D > 1e-3 ? e.map(q => q / D) : [0, 1, 0], va = velAt(a, ra), vb = velAt(b, rb), vn = dot(va, nn) - dot(vb, nn), j = Math.max(0, Math.min(1.2, -gap * 6) - vn) / (1 / meff(a, ra, nn) + 1 / meff(b, rb, nn)); push(a, ra, nn.map(q => q * j)); push(b, rb, nn.map(q => -q * j)); }

  // ---- the spring: a pool behind gravel and wedged stones
  const [bi, bj, bw, bh] = S.box, shut = []; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) shut.push(land[(bj + j) * N + bi + i]);
  const [tx, tz] = S.dir, [gx, gz] = S.gate, home = [[-1.05, .1, .62], [.0, -.25, .78], [1.1, .15, .66], [-.55, .95, .5], [.6, .9, .54], [.05, .5, .46]].map(([l, s, r]) => { const x = gx + tx * s + tz * l, z = gz + tz * s - tx * l; return { x, z, y: at(x, z) + r * .30 + (r < .5 ? .5 : 0), s: r, a: l * 5 + s }; });
  const stones = home.map(h => ({ spot: Object.assign(ground.spots.find(s => s.dam === h.s), { x: h.x, y: h.y, z: h.z, a: h.a }), v: null, h })); let loose = 0, worn = 0, cut = 0, next = 0, open = false, told = false, tick = 0;
  function wear(e) { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const k = (bj + j) * N + bi + i, x = (bi + i + .5) / 2 - 256 - gx, z = (bj + j + .5) / 2 - 256 - gz, l = Math.abs(x * tz - z * tx), q = j * bw + i, y = Math.max(S.open[q], shut[q] - Math.max(0, e * 4.3 - l * .42)); land[k] = y; solid[k] = y; } water.edit(bi, bj, bw, bh, solid, land); cut = e; }
  const free = i => { const s = stones[i]; if (s.v) return; const q = (i * .618) % 1; s.v = [tx * (2.2 + q) + tz * (q - .5) * 1.6, 2.4 + q, tz * (2.2 + q) - tx * (q - .5) * 1.6]; s.spin = (q - .5) * 9; loose++; };
  const loosen = () => { const i = stones.findIndex(s => !s.v); if (i < 0) return false; free(i); next = 1.2; return true; };
  function spring(dt) {
    const run = P[4 * 5 + 0] * Math.hypot(P[4 * 5 + 1], P[4 * 5 + 2]); // how hard water runs through the notch
    if (loose && loose < stones.length) { next -= dt; if (next <= 0 && (loose >= 3 || run > .35)) { free(stones.findIndex(s => !s.v)); next = .7; } }
    const want = loose / stones.length; if (worn < want) { worn = Math.min(want, worn + dt * (.10 + .10 * worn)); tick += dt; if (tick > .1 || worn === want) { tick = 0; wear(worn); if (worn === 1) { ground.redo(); open = true; } } }
    let moved = false; for (const s of stones) if (s.v && s.v !== 1) { moved = true; const o = s.spot, r = o.s * .6; s.v[1] -= G * dt; o.x += s.v[0] * dt; o.y += s.v[1] * dt; o.z += s.v[2] * dt; o.a += s.spin * dt; const g = at(o.x, o.z) + r * .35; if (o.y < g) { const a = (at(o.x + .5, o.z) - at(o.x - .5, o.z)), b = (at(o.x, o.z + .5) - at(o.x, o.z - .5)); o.y = g; s.v[1] = Math.max(0, -s.v[1] * .22); const k = Math.exp(-dt * 2.6); s.v[0] = (s.v[0] - a * 7 * dt) * k; s.v[2] = (s.v[2] - b * 7 * dt) * k; s.spin = clamp(Math.hypot(s.v[0], s.v[2]) * 1.6 * Math.sign(s.spin || 1), -8, 8); s.still = Math.hypot(s.v[0], s.v[2]) < .25 ? (s.still || 0) + dt : 0; if (s.still > .6) s.v = 1; } }
    if (moved) ground.sync('boulder'); water.u.uRill.value[0].set(S.x, S.z, 0, 2.6 * clamp((worn - .45) / .5, 0, 1));
  }
  function wall(done) { if (done) { stones.forEach((s, i) => { s.v = 1; const t = 4 + i * 1.7; s.spot.x = gx + tx * t + tz * (i % 2 ? 2.6 : -2.4); s.spot.z = gz + tz * t - tx * (i % 2 ? 2.6 : -2.4); }); loose = stones.length; worn = 1; open = told = true; } else { stones.forEach(s => { s.v = null; Object.assign(s.spot, { x: s.h.x, y: s.h.y, z: s.h.z, a: s.h.a }); }); loose = worn = 0; open = told = false; }
    if (cut !== worn) { wear(worn); ground.redo(); } if (done) for (const s of stones) s.spot.y = at(s.spot.x, s.spot.z) + s.spot.s * .2; ground.sync('boulder'); }

  // ---- how a log looks
  { const S = 22, M = 18, p = [], nn = [], a = [], ix = [], ring = (x0, dir, side, L, r0, r1, m, cap) => { const o = p.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i <= S; i++) { const t = j / m, q = i / S * 6.2832, bump = 1 + .07 * Math.sin(q * 3 + t * 9) + .05 * Math.sin(q * 5 - t * 14), r = (r0 + (r1 - r0) * t) * bump, c = Math.cos(q) * r, s = Math.sin(q) * r; if (dir) { p.push(t - .5, c, s); nn.push(0, Math.cos(q), Math.sin(q)); } else { const h = .6 + L * t; p.push(x0 + (c + h * .5) * .11, side * h, s); nn.push(Math.cos(q), .1 * side, Math.sin(q)); } a.push(i / S, dir ? 0 : 0); }
      for (let j = 0; j < m; j++) for (let i = 0; i < S; i++) { const k = o + j * (S + 1) + i; ix.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); }
      for (const e of cap) { const j = e ? m : 0, c = p.length / 3, k = o + j * (S + 1); let mx = 0, my = 0, mz = 0; for (let i = 0; i < S; i++) { mx += p[(k + i) * 3] / S; my += p[(k + i) * 3 + 1] / S; mz += p[(k + i) * 3 + 2] / S; } const u = dir ? [e ? 1 : -1, 0, 0] : [0, side, 0]; p.push(mx, my, mz); nn.push(...u); a.push(0, 1); for (let i = 0; i <= S; i++) { p.push(p[(k + i) * 3], p[(k + i) * 3 + 1], p[(k + i) * 3 + 2]); nn.push(...u); a.push(1, 1); } for (let i = 0; i < S; i++) ix.push(c, c + 1 + i, c + 2 + i); } };
    ring(0, 1, 1, 0, 1.06, .84, M, [0, 1]); ring(.17, 0, 1, 1.5, .26, .16, 3, [1]); ring(-.24, 0, -1, 1.0, .30, .22, 3, [1]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(a, 2)); g.setIndex(ix); g.instanceCount = n;
    var iP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), iD = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), iR = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); for (const b of [iP, iD, iR]) b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', iP); g.setAttribute('aD', iD); g.setAttribute('aR', iR);
    const vs = `in vec4 aP,aD;in vec2 aR,aE;vec3 lP,lN,lQ;void put(){vec3 d=aD.xyz,e=normalize(cross(d,abs(d.y)>.9?vec3(1,0,0):vec3(0,1,0))),f=cross(e,d);float c=cos(aR.x),s=sin(aR.x);vec3 a=e*c+f*s,b=f*c-e*s;lP=aP.xyz+d*position.x*aP.w+(a*position.y+b*position.z)*aD.w;lN=normalize(d*normal.x+a*normal.y+b*normal.z);lQ=vec3(position.y*aD.w,position.x*aP.w+aR.y*20.,position.z*aD.w);}`;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, side: THREE.DoubleSide, vertexShader: `${common}${vs}out vec3 vP,vN,vQ;out vec3 vE;void main(){put();vP=lP;vN=lN;vQ=lQ;vE=vec3(aE,aD.w);gl_Position=projectionMatrix*viewMatrix*vec4(lP,1);}`,
      fragmentShader: `${common}${landGLSL}${bark}in vec3 vP,vN,vQ,vE;out vec4 o;void main(){vec3 N=normalize(vN),V=normalize(uEye-vP);if(!gl_FrontFacing&&vE.y>.5)N=-N;float D=distance(vP,uEye),h=0.;vec3 c;
       if(vE.y>.5){float r=vE.x*7.+.5*vn(vQ.xz*9.);c=mix(vec3(.30,.20,.11),vec3(.46,.34,.20),smoothstep(.2,.8,abs(fract(r)-.5)*2.))*(.75+.4*vn(vQ.xz*30.));}
       else{vec2 u=vec2(atan(vQ.z,vQ.x)/6.2832+.5,vQ.y);h=barkH(u,vQ.xyz+vec3(0,3,0),0.);c=mix(bark(u,vQ.xyz+vec3(0,3,0),0.),vec3(.34,.30,.25)*(.5+.6*h),.35);
       // weathered grain, split along its length
       float R=6.2832*u.x*vE.z,fade=exp(-D/7.),g1=vn(vec2(R*46.+vn(vec2(R*9.,u.y*1.7))*3.,u.y*2.3)),g2=vn(vec2(R*150.,u.y*7.)),crack=smoothstep(.30,.12,vn(vec2(R*22.+7.,u.y*.9)+.35*vn(vec2(R*30.,u.y*6.))));c*=mix(1.,(.62+.62*g1)*(.80+.40*g2),fade)*(1.-.62*crack);h=h*.4+fade*(.9*g1+.35*g2-1.1*crack);vec3 a=dFdx(vP),b=dFdy(vP),r=cross(b,N),q=cross(N,a);float d=dot(a,r);h*=.0075*exp(-D/18.);N=normalize(abs(d)*N-sign(d)*(dFdx(h)*r+dFdy(h)*q)+1e-9*N);}
       vec4 e=surf(vP.xz);float d=e.y>.01?e.x-vP.y:-9.,w=max(smoothstep(-.12,-.02,d),uWet*.8);c*=1.-.5*w;float sh=shade(vP,N,ign(gl_FragCoord.xy)),ao=.55+.45*sat(N.y*.5+.5);vec3 L=c*(uSun*.3183*sat(dot(N,uL))*sh+amb(N)*ao);vec3 H=normalize(uL+V);L+=(uSun*sh*pow(sat(dot(N,H)),90.)*.10+amb(reflect(-V,N))*.10*pow(1.-sat(dot(N,V)),4.))*w;if(d>0.)L*=exp(-SIG*d*1.6);o=vec4(air(L,vP),1);}` })); m.frustumCulled = false; scene.add(m);
    const w = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: `${vs}void main(){put();gl_Position=projectionMatrix*viewMatrix*vec4(lP,1);}`, fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1);}` })); w.frustumCulled = false; shadow[0].add(w); }

  let wait = 0, slap = 0, fresh = -1; const poke = water.u.uPoke.value[2], pokeV = water.u.uPokeV.value[2];
  lay(); ground.sync('boulder');
  return { logs, stones, stage: () => ({ loose, worn, open }), loosen, wall, gate: [gx, at(gx, gz), gz], reset() { lay(); wall(false); },
    atGate: (x, z, r) => !open && loose < stones.length && Math.hypot(x - gx, z - gz) < r,
    news() { if (open && !told) { told = true; return true; } return false; },
    // the log within reach of a point, if any
    reach(x, y, z, r) { let best = null, m = r; for (const l of logs) { if (l.gone) continue; const e = [x - l.p[0], y - l.p[1], z - l.p[2]], t = clamp(dot(e, l.d), -l.L / 2, l.L / 2), D = Math.hypot(e[0] - l.d[0] * t, e[1] - l.d[1] * t, e[2] - l.d[2] * t); if (D < m) { m = D; best = l; } } return best; },
    paddle(l, x, z, dt) { const k = l.wet > .1 ? 1.5 : .3, a = Math.hypot(x, z); if (!a) return; l.v[0] += x * k * dt; l.v[2] += z * k * dt; const s = Math.sign(l.d[0] * x + l.d[2] * z) || 1; l.w[1] += clamp((l.d[2] * x - l.d[0] * z) * s, -1, 1) * 2.2 * k * dt; },
    // a body wading into a log shoves it, and is held up by its weight
    shove(me, dt) { for (const l of logs) { if (l.gone || Math.hypot(me.x - l.p[0], me.z - l.p[2]) > l.L) continue; const h = Math.hypot(l.d[0], l.d[2]) || 1, t = clamp(((me.x - l.p[0]) * l.d[0] + (me.z - l.p[2]) * l.d[2]) / (h * h), -l.L / 2, l.L / 2), r = l.d.map(q => q * t), ex = me.x - l.p[0] - r[0], ez = me.z - l.p[2] - r[2], D = Math.hypot(ex, ez), y = l.p[1] + r[1]; if (D > l.r + .30 || y < me.y - 1.68 - l.r || y > me.y + .2) continue; const nx = D > .01 ? ex / D : 1, nz = D > .01 ? ez / D : 0, v = velAt(l, r), vn = (me.vx - v[0]) * nx + (me.vz - v[2]) * nz, give = l.r + .30 - D; if (vn < 0) { const j = vn / (1 / 90 + 1 / meff(l, r, [nx, 0, nz])); push(l, r, [nx * j, 0, nz * j]); me.vx -= nx * j / 90; me.vz -= nz * j / 90; } me.x += nx * give * Math.min(1, dt * 14); me.z += nz * give * Math.min(1, dt * 14); } },
    points() { const o = []; for (const l of logs) for (const k of NODE) o.push([l.p[0] + l.d[0] * k * l.L, l.p[2] + l.d[2] * k * l.L]); return o; },
    step(dt, from) {
      if (fresh !== water.reads) { fresh = water.reads; logs.forEach((l, i) => { for (let k = 0; k < 3; k++) { const o = (from + i * 3 + k) * 4; l.eta[k] = water.reads < l.seen ? null : { h: P[o], x: P[o + 1], z: P[o + 2], y: P[o + 3] }; } }); }
      const m = Math.max(1, Math.ceil(dt * 90)), h = dt / m; big.v = 0; for (let s = 0; s < m; s++) { for (const l of logs) if (!l.gone && water.reads >= l.seen) one(l, h); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!logs[i].gone && !logs[j].gone) pair(logs[i], logs[j]); }
      // a log lost at sea comes back down the river when it runs well enough to carry one
      wait -= dt; const flow = water.u.uSrc.value.w; for (const l of logs) { const [x, , z] = l.p; if (!l.gone && (Math.abs(x) > 236 || z > 226 || l.p[1] < -34)) { l.gone = .01; } if (l.gone) { l.gone += dt; l.p[1] -= dt * .3; if (l.gone > 8 && wait <= 0 && flow > 6) { wait = 14; place(l, [info.source[0] + 1, info.source[1] + 14, l.L, l.r, .3 + (l.roll % 1) * .5], at(info.source[0] + 1, info.source[1] + 14) + 1.1); } } }
      slap -= dt; if (big.v > 2.4 && slap <= 0) { poke.set(big.x, big.z, 1.2, -Math.min(6, big.v * .7)); slap = .3; } else if (slap < .2) poke.z = 0; pokeV.set(0, 0, 0, 0);
      spring(dt);
      let c = 0; logs.forEach((l, i) => { iP.setXYZW(i, l.p[0], l.p[1], l.p[2], l.L); iD.setXYZW(i, l.d[0], l.d[1], l.d[2], l.r); iR.setXY(i, l.roll, i * .37); if (l.wet > .03 && !l.gone) { water.logA.setXYZW(c, l.p[0], l.p[2], l.d[0] * l.L / 2, l.d[2] * l.L / 2); water.logB.setXYZW(c, l.v[0], l.v[2], l.r, Math.min(1, l.wet * 1.7)); c++; } }); iP.needsUpdate = iD.needsUpdate = iR.needsUpdate = water.logA.needsUpdate = water.logB.needsUpdate = true; water.logG.instanceCount = c;
    } };
}
// the wedged stones are ordinary boulders to the ground; they have to be on its list before it is built
export const damStones = [.62, .78, .66, .5, .54, .46].map(s => ({ row: ['boulder', 0, -90, 0, 0, s, s], dam: s }));
