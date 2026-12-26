// The open sea past the live valley answers to you too: a patch of small waves, 128 m across, that goes along with you. It holds only
// the difference you make, rings and foam; the swell itself is the same as everywhere.
import * as THREE from 'three';
import { quad } from './light.js';

export const wakeGLSL = `uniform sampler2D tWk;uniform vec4 uWk;vec4 wake(vec2 p){if(uWk.w<.5)return vec4(0);vec2 q=(p-uWk.xy)/uWk.z;vec2 e=abs(q-.5);return max(e.x,e.y)>.49?vec4(0):textureLod(tWk,q,0.);}`;
export function makeWake({ U, water, draw, R, phone }) {
  const N = phone ? 160 : 256, dx = phone ? .8 : .5, rt = () => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); let t = [rt(), rt()], on = false, X = 0, Z = 0;
  Object.assign(U, { tWk: { value: t[0].texture }, uWk: { value: new THREE.Vector4(0, 0, N * dx, 0) } });
  const u = { tP: { value: null }, uDt: { value: .016 }, uMv: { value: new THREE.Vector2() }, uO: { value: new THREE.Vector2() }, uPoke: water.u.uPoke };
  // height, its speed, foam
  const m = quad(`precision highp float;uniform sampler2D tP;uniform float uDt;uniform vec2 uMv,uO;uniform vec4 uPoke[4];out vec4 o;vec4 S(ivec2 c){c+=ivec2(uMv);return min(c.x,c.y)<0||max(c.x,c.y)>=${N}?vec4(0):texelFetch(tP,c,0);}
   void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(c);float l=S(c+ivec2(1,0)).x+S(c-ivec2(1,0)).x+S(c+ivec2(0,1)).x+S(c-ivec2(0,1)).x;float a=(l-4.*s.x)*${(16 / dx / dx).toFixed(1)};float v=(s.y+a*uDt)*exp(-uDt*.55),h=(s.x+v*uDt)*exp(-uDt*.25),f=s.z*exp(-uDt*(.28+.4*s.z));vec2 P=uO+(vec2(c)+.5)*${dx.toFixed(2)};
    for(int i=0;i<4;i++)if(uPoke[i].z>0.){vec2 e=P-uPoke[i].xy;float q=dot(e,e)/(uPoke[i].z*uPoke[i].z);h+=uPoke[i].w*(1.-q)*exp(-q)*uDt*.8;f+=min(6.,abs(uPoke[i].w))*exp(-q*1.4)*uDt*1.5;}f+=clamp(abs(a)*.02-.12,0.,.6)*uDt*3.;
    vec2 e=abs(vec2(c)/${N}.-.5);float k=smoothstep(.5,.42,max(e.x,e.y));o=vec4(clamp(h,-1.5,1.5)*mix(.9,1.,k),v*mix(.9,1.,k),min(f,1.)*k,1);}`, u);
  const clear = quad('precision highp float;out vec4 o;void main(){o=vec4(0);}', {});
  return { step(dt, x, z) { const want = Math.max(Math.abs(x), Math.abs(z)) > 205; if (!want) { on = false; U.uWk.value.w = 0; return; } const s = 8 * dx, nx = Math.round(x / s) * s - N * dx / 2, nz = Math.round(z / s) * s - N * dx / 2; if (!on || Math.hypot(nx - X, nz - Z) > 60) { draw(clear, t[0]); X = nx; Z = nz; on = true; }
    u.uMv.value.set(Math.round((nx - X) / dx), Math.round((nz - Z) / dx)); X = nx; Z = nz; u.uO.value.set(X, Z); const n = Math.min(3, Math.max(1, Math.ceil(dt * 50))); u.uDt.value = Math.min(dt / n, .025); for (let i = 0; i < n; i++) { u.tP.value = t[0].texture; draw(m, t[1]); t.reverse(); u.uMv.value.set(0, 0); } U.tWk.value = t[0].texture; U.uWk.value.set(X, Z, N * dx, 1); } };
}
