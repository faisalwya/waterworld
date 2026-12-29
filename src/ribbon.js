// What you look like: one skin of water, always the same body. At rest it is a round drop. As it gathers speed it draws out along the
// path it has just taken, nose first, thinning to a flat tail.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL } from './ground.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const CORE = 9;

export function makeRibbon({ U, skin, near, scene, over, shadow, phone }) {
  const M = phone ? 34 : 60, CAP = phone ? 9 : 14, S = phone ? 12 : 22; // rings, of which on the nose, points in a ring
  const nv = M * (S + 1), P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), Q = new Float32Array(nv * 3), idx = [];
  const weave = (o, m, s) => { for (let i = 0; i < m - 1; i++) for (let j = 0; j < s; j++) { const a = o + i * (s + 1) + j, b = a + s + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } };
  weave(0, M, S);
  const g = new THREE.BufferGeometry(), A = (n, a) => { const t = new THREE.BufferAttribute(a, 3); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; }, aP = A('position', P), aN = A('aN', Nn), aQ = A('aQ', Q); g.setIndex(idx);
  const u = { ...U, uCore: { value: [...Array(CORE)].map(() => new THREE.Vector4()) }, uGlow: { value: 0 } };
  // aQ: how thick the water is here, how high the water stands round it, how far along the body
  const vs = under => `in vec3 aN,aQ;out vec3 vP,vN,vQ;uniform vec3 uEye;void main(){vP=position;vN=aN;vQ=aQ;vec4 p=projectionMatrix*viewMatrix*vec4(vP,1);${under ? '' : 'vec4 q=projectionMatrix*viewMatrix*vec4(vP-normalize(vP-uEye)*.03,1);p.z=q.z/q.w*p.w;'}gl_Position=p;}`;
  const fs = under => `${common}${landGLSL}${skin}uniform vec4 uCore[${CORE}];uniform float uGlow;uniform sampler2D tFoam;in vec3 vP,vN,vQ;out vec4 o;void main(){${under ? 'if(vP.y>vQ.y+.12)discard;' : ''}vec3 V=normalize(uEye-vP),N=normalize(vN);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);vec3 d=-V,r=refract(d,N,.80);if(r==vec3(0))r=d;
    float gl=0.;for(int i=0;i<${CORE};i++){vec3 k=uCore[i].xyz-vP;float a=max(0.,dot(k,r)),D=length(k-r*a),w=(i==0?.12:.24);gl+=uCore[i].w*(i==0?2.6:.20)*(exp(-D*D/(w*w)*1.2)+.07*exp(-D/w*.6));}
    float sh=shade(vP,N,ign(gl_FragCoord.xy));vec3 G=WARM*gl*(dot(light(),vec3(.3,.5,.2))*1.15+.05+.25*uNight)*(1.+uGlow);
    float fo=texture(tFoam,vec2(vQ.z*.21,atan(N.y,N.x+N.z)*.32)).r,white=smoothstep(.62,.95,fo+.42*smoothstep(3.,11.,vQ.z)-.12);
    ${under ? 'vec3 E=uSun*.3183*sh*(.4+.6*sat(N.y))+amb(vec3(0,1,0));float w=max(0.,vQ.y-vP.y);vec3 L=(vec3(.06,.40,.42)*E*(.55+.45*sat(N.y))+vec3(.2,.7,.7)*E*pow(1.-sat(dot(N,V)),2.)*.4)*exp(-vec3(.36,.062,.043)*w*.8)+G;'
      : 'vec3 L=liquid(vP,N,V,vQ.x*3.*sat(dot(N,V))+.06,sh)+G+vec3(.02,.20,.21)*(uSun*.3183*sh*(.5+.5*sat(dot(-V,uL)))+amb(vec3(0,1,0)))*(1.-exp(-vQ.x*3.5))*1.1;L=mix(L,(uSun*.3183*sh*(.45+.55*sat(dot(N,uL)))+amb(N))*.85,white*.55);'}o=vec4(air(L,vP),1);}`;
  const mesh = []; for (const [s, under] of [[scene, true], [over, false]]) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, side: THREE.DoubleSide, vertexShader: vs(under), fragmentShader: fs(under) })); m.frustumCulled = false; m.renderOrder = 4.5; s.add(m); mesh.push(m); }
  { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: 'void main(){gl_Position=projectionMatrix*viewMatrix*vec4(position,1);}', fragmentShader: 'precision highp float;out vec4 o;void main(){o=vec4(1);}' })); m.frustumCulled = false; shadow.add(m); }

  // ---- the path it has taken, newest first
  const path = [], C = [...Array(M)].map(() => [0, 0, 0]), X = C.map(() => [1, 0, 0]), G = C.map(() => [0, 1, 0, 0]), Y = C.map(() => [0, 1, 0]), sig = new Float32Array(M), rad = new Float32Array(M), eta = new Float32Array(M); let dir = [0, 0, -1], long = 0, reach = 0, tail = [0, 0, 0], swim = 0, turn = 0, calm = 1, skim = 0, dry = 0;
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function put(p) { path.length = 0; long = reach = 0; dir = [0, 0, -1]; path.push([...p, 0, 1, 0, 0]); }
  // b: where you are; o: squash, jig, gone (0 to 1, melted into the wave), glow
  function step(dt, b, o) {
    const sp = Math.hypot(...b.v), r = b.r, T = U.uTime.value; if (!path.length || Math.hypot(path[0][0] - b.p[0], path[0][1] - b.p[1], path[0][2] - b.p[2]) > 9) put(b.p);
    { const l = path[0]; if (Math.hypot(l[0] - b.p[0], l[1] - b.p[1], l[2] - b.p[2]) > .09) { path.unshift([...b.p, ...b.gn, b.grip]); if (path.length > 190) path.pop(); } }
    if (sp > .8) { const k = 1 - Math.exp(-dt * Math.min(16, 3 + sp)), t = b.v.map(q => q / sp); if (dir[0] * t[0] + dir[1] * t[1] + dir[2] * t[2] < -.9) dir[0] += .3; dir = norm(dir.map((q, i) => q + (t[i] - q) * k)); } else dir = norm([dir[0], dir[1] * Math.exp(-dt * 3), dir[2]]);
    const e = clamp((sp - 1.6) / 9, 0, 1), want = e * e * (3 - 2 * e) * (o.gone > .5 ? 0 : 1); long += (want - long) * (1 - Math.exp(-dt * (want > long ? 5 : 3))); dry += ((b.dry ? 1 : 0) - dry) * (1 - Math.exp(-dt * 4)); /* on land it keeps itself together: short and plump */ reach += (long * mix(2.2 + .36 * Math.min(34, sp), 1.3 + .1 * Math.min(20, sp), dry) * (.6 + .7 * r) - reach) * (1 - Math.exp(-dt * 4)); swim += dt * (3.5 + .32 * Math.min(sp, 16)); turn += (clamp(b.lean, -1.1, 1.1) - turn) * (1 - Math.exp(-dt * 8));
    // rings from the nose back. The nose is a round cap; behind it the body thins, as a ball does at rest and as a tail does at speed
    const rh = r * mix(1, .97, long), cap = mix(r, rh * mix(3.1, 2.3, dry), long), L = cap + r * (1 - long) + reach; for (let i = 0; i < M; i++) { if (i < CAP) { const a = i / CAP * Math.PI / 2; sig[i] = cap * (1 - Math.cos(a)); rad[i] = rh * Math.sin(a) * mix(1, .80 + .20 * Math.sin(a), long); } else { const t = (i - CAP) / (M - 1 - CAP), q = mix(Math.sin(t * Math.PI / 2), t, long); sig[i] = cap + (L - cap) * q; rad[i] = rh * mix(Math.sqrt(Math.max(0, 1 - q * q)), (.86 * Math.pow(1 - q, 1.25) + .14) * Math.pow(Math.max(0, 1 - q ** 6), .5) * (1 + .07 * Math.sin(sig[i] * 2.1 - T * 9) * q), long); } }
    // the middle line: straight through where you are, then back along the path
    let j = 0, seg = 0, from = b.p; for (let i = 0; i < M; i++) { const d = sig[i] - cap * mix(1, .45, long); if (d <= 0) { for (let k = 0; k < 3; k++) { C[i][k] = b.p[k] - dir[k] * d; G[i][k] = b.gn[k]; } G[i][3] = b.grip; continue; }
      let l = 0; while (j < path.length && (l = Math.hypot(path[j][0] - from[0], path[j][1] - from[1], path[j][2] - from[2])) + seg < d) { seg += l; from = path[j++]; } const t = j < path.length ? (d - seg) / (l || 1) : 0, to = j < path.length ? path[j] : from, w = clamp(long * 1.6 - .1, 0, 1);
      for (let k = 0; k < 3; k++) C[i][k] = mix(b.p[k] - dir[k] * d, mix(from[k], to[k], t), w); { const q = from === b.p ? null : from; for (let k = 0; k < 3; k++) G[i][k] = q ? q[3 + k] : b.gn[k]; G[i][3] = q ? q[6] : b.grip; } }
    for (let n = 0; n < 9; n++) for (let i = 1; i < M - 1; i++) for (let k = 0; k < 3; k++) C[i][k] += ((C[i - 1][k] + C[i + 1][k]) / 2 - C[i][k]) * .5 * long;
    let px = null; for (let i = 0; i < M; i++) { const a = C[Math.max(0, i - 1)], c = C[Math.min(M - 1, i + 1)], t = norm([a[0] - c[0], a[1] - c[1], a[2] - c[2]]); let x = cross(t, [0, 1, 0]), l = Math.hypot(...x); if (l < .25) x = px ? x.map((q, k) => q + px[k] * .25) : [dir[2] || 1, 0, -dir[0]]; x = norm(x); if (px && x[0] * px[0] + x[1] * px[1] + x[2] * px[2] < 0) x = x.map(q => -q); px = x; const y = cross(x, t), cs = Math.cos(turn * long), sn = Math.sin(turn * long); for (let k = 0; k < 3; k++) { X[i][k] = x[k] * cs - y[k] * sn; Y[i][k] = y[k] * cs + x[k] * sn; } }
    // it swims: a ripple runs down it, wider towards the tail
    // slow strokes, and the faster it goes the straighter it holds itself, as swimmers do
    { const fast = clamp((sp - 13) / 15, 0, 1); calm += (1 - .78 * fast - calm) * (1 - Math.exp(-dt * 5)); }
    for (let i = 0; i < M; i++) { const d = Math.max(0, sig[i] - cap), a = Math.min(.42, .055 * d) * long * calm * (.6 + .4 * b.wet), s = Math.sin(d * (.55 + .6 * calm) - swim) * a, v = Math.cos(d * .8 - swim * .8) * a * .5; for (let k = 0; k < 3; k++) C[i][k] += X[i][k] * s + Y[i][k] * v; }
    // at full speed near the top it skims: the tail lies along the water as it is now, not as it was when you passed
    { const w = b.eta > -90 && b.wet > .1 && b.deep < r * 1.2 && !b.on ? clamp((sp - 16) / 9, 0, 1) : 0; skim += (w - skim) * (1 - Math.exp(-dt * (w > skim ? 6 : 9))); if (skim > .02) { let last = 0; for (let i = CAP - 4; i < M; i += 5) { const q = near(C[i][0], C[i][2]), e = q && q.h > .04 ? clamp(q.y + rad[i] * .45 + .05 - C[i][1], -1.2, 1.2) * skim * clamp((i - CAP + 4) / 12, 0, 1) : 0; for (let k = 0; k < 5 && i + k < M; k++) C[i + k][1] += last + (e - last) * k / 5; last = e; } } }
    // on rock it lies down against the stone, spread out flat
    for (let i = 0; i < M; i++) { const g = G[i], q = g[3]; if (q > .01) for (let k = 0; k < 3; k++) C[i][k] -= g[k] * rad[i] * .42 * q; }
    for (let i = 0; i < M; i += 5) { const w = near(C[i][0], C[i][2]), h = w ? w.h > .04 ? w.y : -99 : b.eta; for (let k = i; k < Math.min(M, i + 5); k++) eta[k] = h; }
    // the skin
    const shown = 1 - .97 * o.gone, sy = clamp(1 + o.squash, .55, 1.4), rest = 1 - long, jy = mix(1, sy, rest), jx = 1 / Math.sqrt(jy); let n = 0; const vert = (c, i, x, y, r2, wx, wy, sl, th, along, S2) => { for (let q = 0; q <= S2; q++, n++) { const a = q / S2 * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), nx = cs / wx, ny = sn / wy, nl = Math.hypot(nx, ny), wob = 1 + (.012 + .07 * o.jig) * rest * (Math.sin(cs * 3.1 + T * 7 + i * .4) * Math.sin(sn * 3.7 - T * 6.1)); let k = n * 3;
        for (let m = 0; m < 3; m++) { P[k + m] = c[m] + (x[m] * cs * wx + y[m] * sn * wy) * r2 * wob; Nn[k + m] = (x[m] * nx + y[m] * ny) / nl * sl[0] + sl[1][m] * sl[2]; } { const g = G[i], q = g[3]; if (q > .01) { let o = 0, e = 0; for (let m = 0; m < 3; m++) { o += (P[k + m] - c[m]) * g[m]; e += Nn[k + m] * g[m]; } let l = 0; for (let m = 0; m < 3; m++) { P[k + m] = c[m] + (P[k + m] - c[m]) * (1 + .32 * q) - g[m] * o * (.32 + .5) * q; Nn[k + m] += g[m] * e * .9 * q; l += Nn[k + m] ** 2; } l = Math.sqrt(l) || 1; for (let m = 0; m < 3; m++) Nn[k + m] /= l; } } Q[k] = th; Q[k + 1] = eta[i]; Q[k + 2] = along; } };
    for (let i = 0; i < M; i++) { const a = Math.max(0, i - 1), z = Math.min(M - 1, i + 1), dr = (rad[z] - rad[a]) / Math.max(1e-4, sig[z] - sig[a]), s = Math.hypot(1, dr), t = norm([C[a][0] - C[z][0], C[a][1] - C[z][1], C[a][2] - C[z][2]]), q = clamp((sig[i] - cap) / Math.max(.1, L - cap), 0, 1), fl = clamp((q - .55) / .4, 0, 1), w = 1 + long * (.5 * q + 2.6 * fl * fl * (3 - 2 * fl)), end = i === 0 || i === M - 1; vert(C[i], i, X[i], Y[i], rad[i] * shown, w, 1 / Math.pow(w, .7), end ? [0, t, i ? -1 : 1] : [1 / s, t, dr / s], rad[i] * shown, sig[i], S); }
    if (rest > .02) for (let i = 0; i < M * (S + 1); i++) { P[i * 3] = b.p[0] + (P[i * 3] - b.p[0]) * jx; P[i * 3 + 1] = b.p[1] + (P[i * 3 + 1] - b.p[1]) * jy; P[i * 3 + 2] = b.p[2] + (P[i * 3 + 2] - b.p[2]) * jx; }
    aP.needsUpdate = aN.needsUpdate = aQ.needsUpdate = true;
    // the light, near the nose, and its tail
    for (let i = 0; i < CORE; i++) { const d = cap * mix(.95, .62, long) + i * reach * .035, t = Math.max(0, d); let a = 0; while (a < M - 1 && sig[a + 1] < t) a++; u.uCore.value[i].set(...C[a], (i ? .55 * long * (1 - i / CORE) : 1) * (1 - o.gone)); } u.uGlow.value = o.glow; tail = C[M - 1];
  }
  return { step, put, see(v) { for (const m of mesh) m.visible = v; }, tail: () => tail, spot: t => C[clamp(Math.round(t * (M - 1)), 0, M - 1)], get long() { return long; } };
}
