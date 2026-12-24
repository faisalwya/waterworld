// You: a body of water. A stand-in, drawn just well enough to read, but it plays by the valley's rules. It weighs what it
// holds, it takes that water out of the pools and gives it back, and what it throws lands in the same simulation.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL, stuffGLSL } from './ground.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const radius = v => Math.cbrt(v * 3 / (4 * Math.PI)), LEAST = .07, START = .42, MOST = 5.2; // cubic metres held: 26 cm, 46 cm and 107 cm across the half
const GRAV = 18, DROP = 14, SPEED = 17; // a little heavier than the world, so jumps are quick; how thrown water falls, and how fast it leaves

export function makeBlob({ U, water, ground, drift, scene, over, shadow, phone, onPlop }) {
  const at = ground.at, b = { p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], vol: START, r: radius(START), m: START * 1000, I: 1, state: 2, big: true, set: { p: [0, 0, 0] }, ground: false, wet: 0, deep: 0, eta: -99, climb: 0, full: false, thirst: 0 };
  const gobs = [], path = []; let coyote = 0, want = 0, held = false, rising = false, squash = 0, squashV = 0, jig = 0, gap = 0, sip = 0, stretch = 0, wasWet = 0, still = 0;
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

  // ---- one step. input: x z where to go (0..1), jump, dive, gather, throwing (a point or null), look x z
  function step(dt, inp) {
    stir -= dt; if (stir <= 0) water.u.uPoke.value[1].z = 0;
    // size follows what it holds
    b.r += (radius(b.vol) - b.r) * (1 - Math.exp(-dt * 9)); b.m = b.vol * 1000; b.I = .4 * b.m * b.r * b.r; b.full = b.vol >= MOST - .02;
    const press = inp.jump && !held; held = inp.jump; if (press) want = .13; else want -= dt;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) sub(h, inp);
    const sp = Math.hypot(...b.v);
    // gather
    b.thirst = 0; if (inp.gather && !b.full) { const s = source(inp.lx, inp.lz); if (!s) b.thirst = 1; else { sip += dt; const every = 1 / 15; while (sip > every) { sip -= every; const v = Math.min(MOST - b.vol, (.38 + .50 * Math.sqrt(b.vol)) * every * clamp(s[3] / .22, .15, 1) * (s[4] ? 1.7 : 1)), a = Math.random() * 6.283, q = s[4] ? b.r * 1.5 + .3 : .5; if (v <= 0) break; water.give(s[0], s[2], .8, -v); gob(1, [s[0] + Math.cos(a) * q, s[1], s[2] + Math.sin(a) * q], [Math.cos(a) * 1.5, 3.5 + Math.random() * 2, Math.sin(a) * 1.5], v, v * .5); } } } else sip = 0;
    // throw: a good handful at once, then a jet for as long as it is held
    if (inp.throwing) { if (still <= 0 || inp.afresh) { still = 1; gap = .22; if (!toss(inp.throwing, Math.min(Math.max(.035, b.vol * .13), .5), .2)) b.thirst = 2; } gap -= dt; while (gap <= 0) { gap += 1 / 15; if (!toss(inp.throwing, Math.max(.007, b.vol * .021), .8)) { b.thirst = 2; break; } } } else still = 0;
    fly(dt);
    // shape: a round drop at rest, drawn out along its path when it moves fast or swims
    const k = 260, c = 15; squashV += (-squash * k - squashV * c) * dt; squash = clamp(squash + squashV * dt, -.42, .35); jig *= Math.exp(-dt * 2.6); stretch += (Math.max(b.wet * ease(1.5, 6, sp), ease(9, 17, sp) * .55) - stretch) * (1 - Math.exp(-dt * 5));
    const l = path[0]; if (!l || Math.hypot(l[0] - b.p[0], l[1] - b.p[1], l[2] - b.p[2]) > .06) { path.unshift([...b.p]); if (path.length > 160) path.pop(); }
    // water already here is pushed aside
    const p = water.u.uPoke.value[0], w = water.u.uPokeV.value[0], here = near(b.p[0], b.p[2]); if (here && b.wet > .05 && here.h > .05) { const e = [b.v[0] - here.x, b.v[2] - here.z], f = Math.hypot(...e), s = b.wet * Math.exp(-Math.max(0, b.deep - b.r) * 1.2); if (f > .5) { p.set(b.p[0], b.p[2], Math.max(.7, b.r * 1.3), -.42 * Math.min(f, 9) * s); w.set(e[0] * 4 * s, e[1] * 4 * s, 0, 0); } else p.z = 0; } else p.z = 0;
    if (b.wet > .25 && wasWet < .05 && b.v[1] < -2.5) { const f = Math.min(9, -b.v[1]); spray([b.p[0], b.eta, b.p[2]], 8 + f * 2 | 0, 2 + f * .45, b.vol * .003 + .0004); onPlop(f * (.5 + b.r), b.p); p.set(b.p[0], b.p[2], b.r * 1.6 + .4, -Math.min(6, f * .8)); } wasWet = b.wet; draw(sp);
  }
  function sub(h, inp) {
    const w = near(b.p[0], b.p[2]), x = b.p[0], z = b.p[2], g = at(x, z); let cx = 0, cz = 0, s = 0, dep = 0; if (w && w.h > .02) { dep = w.h; b.eta = w.y; cx = w.x; cz = w.z; } else if (!w && g < -.2) { dep = -g; b.eta = 0; } else b.eta = -99;
    if (dep) s = clamp((b.eta - b.p[1] + b.r) / (2 * b.r), 0, 1); b.wet = s; b.deep = dep ? Math.max(0, b.eta - b.p[1]) : 0; const floats = s > .22 && dep > b.r * .75, L = Math.hypot(inp.x, inp.z), small = (radius(START) / b.r) ** .22; b.last = [...b.p]; coyote -= h;
    let top = (floats ? 9.5 : 8.2) * small, ax = inp.x * top, az = inp.z * top, k;
    if (floats) { // the current carries you, and you swim through it
      const q = 1 - Math.exp(-h * (L ? 3.2 : 1.6) * (.4 + .6 * s)); b.v[0] += (ax + cx - b.v[0]) * q; b.v[2] += (az + cz - b.v[2]) * q;
      const rise = inp.jump && s > .92, sink = inp.dive; let ay = -GRAV + GRAV * Math.min(s / .66, 1 + .5 + Math.min(.9, b.deep * .8)); if (sink) { b.v[1] += (-6.5 - b.v[1]) * (1 - Math.exp(-h * 4)); } else if (rise) { b.v[1] += (9.5 - b.v[1]) * (1 - Math.exp(-h * 3.4)); want = 0; } else b.v[1] += ay * h; b.v[1] *= Math.exp(-h * (sink || rise ? 0 : (7.5 - 4.5 * ease(3, 8, Math.abs(b.v[1]))) * s));
      if (want > 0 && s < .95) { b.v[1] = Math.max(b.v[1], 0) + 7.6 * small + .22 * Math.hypot(b.v[0], b.v[2]); b.v[0] *= 1.08; b.v[2] *= 1.08; want = 0; rising = false; squashV += 5; onPlop(1.4, b.p); } }
    else { // on land and in the air
      if (dep) { const q = 1 - Math.exp(-h * 2.2 * Math.min(1, dep / b.r)); b.v[0] += cx * q * .8; b.v[2] += cz * q * .8; }
      const f = L ? (b.v[0] * inp.x + b.v[2] * inp.z) / L : 0; if (L) { if (b.ground) { const gx = (at(x + inp.x / L * .6, z + inp.z / L * .6) - at(x - inp.x / L * .6, z - inp.z / L * .6)) / 1.2; top *= 1 - clamp(gx, -.9, .45) * .8; } const fast = Math.max(top * L, f > top * L ? f - h * (b.ground ? 4 : 1) : 0); ax = inp.x / L * fast; az = inp.z / L * fast; k = b.ground ? 7.5 : 3.0; } else k = b.ground ? 3.6 : .15;
      const q = 1 - Math.exp(-h * k); b.v[0] += (ax - b.v[0]) * q; b.v[2] += (az - b.v[2]) * q; b.v[1] -= GRAV * (b.v[1] < 0 ? 1.28 : 1) * h; if (b.v[1] < 0) rising = false; if (!inp.jump && b.v[1] > 2 && rising) b.v[1] *= Math.exp(-h * 11); }
    if (want > 0 && coyote > 0) { const H = clamp(2.95 - 1.5 * (b.r - .46), 1.7, 3.2); b.v[1] = Math.sqrt(2 * GRAV * H) + Math.max(0, b.v[1] * .3); want = coyote = 0; b.ground = false; rising = true; squashV += 7; onPlop(.8, b.p); }
    // up a wall, wherever water runs down it
    b.climb = 0; if (L > .3 && b.hug > 0 && !b.ground) { const n = b.wall, fx = -n[0], fz = -n[2]; if (inp.x * fx + inp.z * fz > .3 * L) for (const d of [.5, 1.1, 1.8]) { const a = near(x + fx * (b.r + d), z + fz * (b.r + d)); if (a && a.h > .02 && Math.hypot(a.x, a.z) > .15) { b.climb = 1; b.v[1] += (6.2 - b.v[1]) * (1 - Math.exp(-h * 9)); break; } } } b.hug -= h;
    const f = Math.hypot(...b.v), lim = 32; if (f > lim) for (let i = 0; i < 3; i++) b.v[i] *= lim / f; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * h; b.p[0] = clamp(b.p[0], -248, 248); b.p[2] = clamp(b.p[2], -248, 248);
    const was = b.ground; b.ground = false; const hit = (n, f = 0) => { if (n[1] > .5) { b.ground = true; coyote = .11; if (f > 2.2) { squashV -= Math.min(9, f * .75); jig = Math.min(1, jig + f * .06); if (!was && f > 5) { b.v[1] += f * .10; spray([b.p[0], b.p[1] - b.r, b.p[2]], 4, 1 + f * .15, b.vol * .001 + .0003); onPlop(f * .16, b.p); } } } else if (n[1] < .45) { b.wall = n; b.hug = .14; } };
    hold(b, b.r * .94, hit); drift.touch(b, hit, h); b.w = [0, 0, 0];
    if (b.ground && !L && Math.hypot(b.v[0], b.v[2]) < 1.2 && s < .1 && at(x + .3, z) - at(x - .3, z) < .3 && at(x, z + .3) - at(x, z - .3) < .3) { b.v[0] *= .9; b.v[2] *= .9; } }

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
   float map(vec3 p){vec3 q=(p-uC.xyz);q.y=(q.y+uC.w)/uSq.y-uC.w;q.xz/=uSq.x;float d=1e3,k=uC.w*.75;for(int i=0;i<${N};i++){if(uB[i].w<=0.)continue;float e=length(q-uB[i].xyz)-uB[i].w,h=max(k-abs(d-e),0.)/k;d=min(d,e)-h*h*k*.25;}
    vec3 a=q/uC.w;return d*min(uSq.x,uSq.y)+uC.w*(.012+.055*uJig)*(sin(a.x*3.1+uTime*7.)*sin(a.y*3.7-uTime*6.1)+sin(a.z*3.4+uTime*5.3)*.7);}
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
  function draw() {
    const r = b.r, y = clamp(1 + squash + Math.min(.12, Math.max(0, b.v[1]) * .012), .55, 1.4), xz = 1 / Math.sqrt(y); u.uC.value.set(b.p[0], b.p[1], b.p[2], r); u.uSq.value.set(xz, y, 0); u.uJig.value = jig; u.uIn.value = b.wet > .02 ? 1 : 0; u.uEta.value = b.eta;
    // the tail lies along the way you came
    const back = d => { let q = b.p, l = 0; for (const p of path) { const s = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (l + s >= d) { const t = (d - l) / (s || 1); return [mix(q[0], p[0], t), mix(q[1], p[1], t), mix(q[2], p[2], t)]; } l += s; q = p; } return q; };
    let far = r; const gapd = r * .62 * stretch, shrink = 1 / Math.cbrt(1 + stretch * 1.7); for (let i = 0; i < N; i++) { const p = back(gapd * i), t = i / (N - 1), a = U.uTime.value * 1.7 + i * 2.1, e = r * .34 * (1 - stretch); const q = [p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]]; let s = r * shrink * (1 - .80 * t * stretch); if (i) { q[0] += Math.cos(a) * e * .5; q[1] += Math.sin(a * 1.3) * e * .22; q[2] += Math.sin(a) * e * .5; s *= mix(.82, 1, stretch); } else s *= mix(.93, 1, stretch); u.uB.value[i].set(q[0], q[1], q[2], s); far = Math.max(far, Math.hypot(...q) + s); b.sh.setXYZW(i, b.p[0] + q[0], b.p[1] + q[1], b.p[2] + q[2], s * .92); }
    b.sh.needsUpdate = true; far = far * 1.45 + .1; u.uSq.value.z = far; bound.value.set(b.p[0], b.p[1], b.p[2], far); const f = Math.hypot(...b.v) || 1, l = r * .16 * Math.min(1, f / 6); u.uCore.value.set(b.p[0] + b.v[0] / f * l, b.p[1] + b.v[1] / f * l + r * .05, b.p[2] + b.v[2] / f * l, Math.max(.075, r * .22));
    let c = 0; for (const g of gobs) { if (c >= cap) break; gA.setXYZW(c, g.p[0], g.p[1], g.p[2], g.kind === 2 ? g.r * (1 - g.t / 1.1) : g.r); gB.setXYZW(c, g.v[0], g.v[1], g.v[2], c * .37); c++; } gg.instanceCount = c; gA.needsUpdate = gB.needsUpdate = true;
  }
  return Object.assign(b, { gobs, step, START, MOST, LEAST, see(v) { b.mesh.visible = v; b.meshIn.visible = v; },
    put(x, z, vol = b.vol) { const g = at(x, z), w = near(x, z), e = w && w.h > .1 ? w.y : g < 0 ? 0 : -99; b.vol = vol; b.r = radius(vol); b.p = [x, Math.max(g + b.r + .5, e + .1), z]; b.last = [...b.p]; b.v = [0, 0, 0]; b.hug = 0; b.wall = [0, 0, 0]; path.length = 0; squash = squashV = jig = stretch = 0; draw(); } });
}
