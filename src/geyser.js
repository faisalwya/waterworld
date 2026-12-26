// A column of water thrown straight up. Each slice of it was let go at its own moment and flies like a thrown stone from then on:
// rising, slowing, fattening as it slows, opening out at the top and coming apart as it falls. The picture is drawn from just that.
import * as THREE from 'three';
import { common } from './light.js';
export const PULL = 18; // the same pull the blob feels, so it rides the top
// how thrown water looks: clear and streaked where it is whole, white where it is coming apart. vA: across, along, how old, height
const thrown = `${common}uniform sampler2D tCol,tFoam;uniform highp sampler2D tDep;uniform vec2 uRes,uNF;in vec3 vP,vN;in vec4 vA;out vec4 o;float lin(float z){z=z*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
     void main(){if(vA.w<-.35)discard;vec3 V=normalize(uEye-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;float nv=dot(N,V);
      // the water carries its own marks with it, drawn out along the way it flies
      vec2 q=vec2(vA.x*2.,vA.y*.045);vec3 f=texture(tFoam,q).rgb,f2=texture(tFoam,vec2(vA.x*4.+.3,vA.y*.10)).rgb;float n=f.r*.55+f2.r*.45+(f.b-.5)*.35;
      float old=vA.z,gone=smoothstep(.45,2.15,old),a=smoothstep(gone*1.05-.12,gone*1.05+.16,n+.12)*smoothstep(0.,.34,nv+.12*n);a*=smoothstep(-.35,.25,vA.w);/*edge*/
      float white=sat(.12+1.5*(n-.24)+.35*old+.5*exp(-max(0.,vA.w)*1.1));N=normalize(N+vec3(f2.g-.4,(f.g-.4)*.6,f2.b-.5)*.7);
      vec2 uv=gl_FragCoord.xy/uRes;vec3 n2=mat3(viewMatrix)*N;vec3 bg=min(texture(tCol,clamp(uv-n2.xy*.05,.002,.998)).rgb,vec3(25));float sh=shadeFar(vP);vec3 E=uSun*.3183*sh+amb(vec3(0,1,0));
      vec3 L=bg*vec3(.42,.80,.84)+vec3(.035,.30,.34)*E*.55;vec3 r=reflect(-V,N);L=mix(L,skyAt(vec3(r.x,abs(r.y),r.z),2.),.04+.6*pow(1.-sat(dot(N,V)),4.));L+=uSun*sh*pow(sat(dot(r,uL)),90.)*1.3;
      vec3 W=(uSun*.3183*sh*(.45+.6*sat(dot(N,uL)*.6+.4)+.8*pow(sat(dot(-V,uL)),5.))+amb(N)*1.0)*.90;L=mix(L,W,white);
      a*=smoothstep(.0,.35,lin(texture(tDep,uv).r)-lin(gl_FragCoord.z));a*=smoothstep(.5,1.6,distance(vP,uEye));if(a<.01)discard;o=vec4(air(L,vP),a*mix(.80,.95,white));}`;
export function makeGeyser({ U, over, phone }) {
  const M = 3, uG = { value: [...Array(M)].map(() => new THREE.Vector4()) }, uK = { value: [...Array(M)].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uW = { value: [...Array(M)].map(() => new THREE.Vector4()) }; let n = 0;
  const A = phone ? 20 : 36, T = phone ? 30 : 56, p = [], x = []; for (let j = 0; j <= T; j++) for (let i = 0; i <= A; i++) p.push(i / A, j / T, 0); for (let j = 0; j < T; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; x.push(a, a + 1, a + A + 2, a, a + A + 2, a + A + 1); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x); g.instanceCount = 0;
  const path = `uniform vec4 uG[${M}],uK[${M}],uW[${M}];uniform float uTime;
   // uG where it springs from and its age, uK first speed, width, how long it is fed, seed, uW sideways drift
   vec3 slice(int k,float s,float a,out float R,out float age){vec4 G=uG[k],K=uK[k];age=max(0.,G.w-s);float f=s/K.z,v=K.x*max(.12,1.-.88*f*sqrt(f)),y=v*age-${(PULL / 2).toFixed(1)}*age*age,sp=abs(v-${PULL.toFixed(1)}*age),A=K.x/${PULL.toFixed(1)};
    float up=age*18./v;R=K.y*(sqrt(v/max(sp,v*.22))*.62+.38+.9*exp(-y*1.3/K.y)*exp(-G.w*2.5))*smoothstep(0.,.07,G.w)*(1.-.55*f);
    R*=1.+.20*sin(a*3.+s*K.x*1.1+K.w)*sin(a*2.-s*K.x*.7+K.w*2.)+.10*sin(a*7.+s*K.x*2.3-K.w);R+=K.y*1.5*pow(max(0.,up-.45),1.6);
    return vec3(G.x+uW[k].x*age,G.y+y,G.z+uW[k].y*age)+vec3(cos(a),0,sin(a))*R;}`;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uG, uK, uW }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `precision highp float;precision highp int;${path}out vec3 vP,vN;out vec4 vA;void main(){int k=gl_InstanceID;float a=position.x*6.2831853,S=min(uG[k].w,uK[k].z),s=S*(1.-position.y),R,R1,g,g1;vec3 q=slice(k,s,a,R,g),qa=slice(k,s,a+.12,R1,g1),qs=slice(k,s+.012,a,R1,g1);vP=q;vec3 N=cross(qs-q,qa-q);vN=dot(N,N)>1e-12?normalize(N):vec3(cos(a),0,sin(a));if(dot(vN,vec3(cos(a),.2,sin(a)))<0.)vN=-vN;vA=vec4(a/6.2831853,s*uK[k].x,g*${PULL.toFixed(1)}/(uK[k].x*max(.12,1.-.88*pow(s/uK[k].z,1.5))),q.y-uG[k].y);gl_Position=projectionMatrix*viewMatrix*vec4(q,1);}`,
    fragmentShader: thrown.replace('/*edge*/', 'a*=smoothstep(0.,.9,vA.y-1.1*f2.r-.9*f.b+.45);') }));
  m.frustumCulled = false; m.renderOrder = 5.5; m.visible = false; over.add(m); const live = [];
  return { mesh: m, live,
    // x z where, y the water's level there, H how high, R how thick, drift sideways
    fire(x, y, z, H, R, dx, dz) { const v = Math.sqrt(2 * PULL * H); if (live.length >= M) live.shift(); const o = { x, y, z, v, R, dx, dz, t: 0, feed: 1.05 * v / PULL, seed: (n++ * 2.7) % 6.28 }; live.push(o); return o; },
    // where the slice let go at s is now, and how fast it goes
    at(o, s) { const f = s / o.feed, v = o.v * Math.max(.12, 1 - .88 * f * Math.sqrt(f)), age = o.t - s; return [v * age - PULL / 2 * age * age, v - PULL * age, age, v]; },
    clear() { live.length = 0; m.visible = false; },
    step(dt) { for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (o.t > 2.2 * o.v / PULL + .2) live.splice(i, 1); } live.forEach((o, i) => { uG.value[i].set(o.x, o.y, o.z, o.t); uK.value[i].set(o.v, o.R, o.feed, o.seed); uW.value[i].set(o.dx, o.dz, 0, 0); }); g.instanceCount = live.length; m.visible = live.length > 0; } };
}

// Sheets of water peeling off both sides of whatever ploughs through it. A line of slices, each let go from the waterline at its own
// moment and flying by itself after that; the foot of a slice barely lifts and its top is thrown clear
export function makeSheets({ U, over, phone }) {
  const N = phone ? 26 : 44, C = phone ? 5 : 8, LIFE = .85, side = [-1, 1].map(o => ({ o, list: [], gap: 0 })), V = N * (C + 1) * 2, p = new Float32Array(V * 3), a = new Float32Array(V * 4), nn = new Float32Array(V * 3), x = [];
  for (let s = 0; s < 2; s++) for (let i = 0; i < N - 1; i++) for (let j = 0; j < C; j++) { const k = (s * N + i) * (C + 1) + j; x.push(k, k + 1, k + C + 2, k, k + C + 2, k + C + 1); }
  const g = new THREE.BufferGeometry(), A = (n, d, w) => { const t = new THREE.BufferAttribute(d, w); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; }, P = A('position', p, 3), Q = A('aA', a, 4), M = A('aN', nn, 3); g.setIndex(x);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U }, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: `in vec4 aA;in vec3 aN;out vec3 vP,vN;out vec4 vA;void main(){vP=position;vN=aN;vA=aA;gl_Position=projectionMatrix*viewMatrix*vec4(position,1);}`, fragmentShader: thrown.replace('/*edge*/', 'a*=smoothstep(0.,.5,vA.y*.17-.25-.6*n+.35)*1.;a=vA.z>8.?0.:a;') })); m.frustumCulled = false; m.renderOrder = 5.4; m.visible = false; over.add(m); 
  return { mesh: m,
    // from: a point on the waterline for each side, out and up: speeds at the top of the sheet, run: velocity it already had
    feed(dt, on, make) { for (const s of side) { s.gap += dt; if (on) { const e = make(s.o); if (!s.list.length || s.gap > LIFE / (N - 3) || s.list[0].cut) { s.gap = 0; s.list.unshift({ ...e, t: 0, d: (s.list[0]?.d ?? 0) + (s.list[0] ? Math.hypot(e.p[0] - s.list[0].p[0], e.p[2] - s.list[0].p[2]) : 0) }); if (s.list.length > N) s.list.pop(); } else { const l = s.list[0]; l.p = e.p; l.v = e.v; l.up = e.up; l.t = 0; } } else if (s.list[0]) s.list[0].cut = true; } },
    clear() { for (const s of side) s.list.length = 0; m.visible = false; },
    step(dt) { let any = false; side.forEach((s, q) => { for (const l of s.list) l.t += dt; while (s.list.length && s.list[s.list.length - 1].t > LIFE) s.list.pop(); any ||= s.list.length > 1;
        for (let i = 0; i < N; i++) { const l = s.list[Math.min(i, s.list.length - 1)], dead = !l || i >= s.list.length; for (let j = 0; j <= C; j++) { const k = (q * N + i) * (C + 1) + j, c = j / C; if (!l) { p[k * 3 + 1] = -999; a[k * 4 + 2] = 9; continue; } const t = l.t, b = Math.sqrt(c), wob = 1 + .16 * Math.sin(l.d * 1.9 + s.o) + .10 * Math.sin(l.d * 4.3 + c * 3); p[k * 3] = l.p[0] + l.v[0] * t * (.35 + .65 * c) * wob; p[k * 3 + 1] = l.p[1] - .12 + Math.max(-.25, l.up * b * wob * t - 6.5 * t * t) + .10 * c * l.up * .25; p[k * 3 + 2] = l.p[2] + l.v[2] * t * (.35 + .65 * c) * wob; a[k * 4] = l.d * .16; a[k * 4 + 1] = (1 - c) * 6; a[k * 4 + 2] = dead || l.cut ? 9 : .25 + 1.9 * t / LIFE; a[k * 4 + 3] = p[k * 3 + 1] - l.p[1] + .1; } } });
      m.visible = any; if (!any) return;
      for (let k = 0; k < V; k++) { const i = Math.floor(k / (C + 1)) % N, j = k % (C + 1), u = i < N - 1 ? k + C + 1 : k, u0 = i ? k - C - 1 : k, w = j < C ? k + 1 : k, w0 = j ? k - 1 : k, d = [0, 1, 2].map(q => p[u * 3 + q] - p[u0 * 3 + q]), e = [0, 1, 2].map(q => p[w * 3 + q] - p[w0 * 3 + q]), X = d[1] * e[2] - d[2] * e[1], Y = d[2] * e[0] - d[0] * e[2], Z = d[0] * e[1] - d[1] * e[0], L = Math.hypot(X, Y, Z) || 1; nn[k * 3] = X / L; nn[k * 3 + 1] = L > 1e-6 ? Y / L : 1; nn[k * 3 + 2] = Z / L; }
      P.needsUpdate = Q.needsUpdate = M.needsUpdate = true; } };
}
