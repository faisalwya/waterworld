// The water itself. The whole valley, 512 m across, is one live shallow-water simulation on the graphics card: a cell every
// half metre holds how deep the water is and how fast it moves. It runs downhill, fills hollows, spills over edges, sets up
// eddies, and carries the swell that comes in from the open sea up on to the beach. Nothing here is scripted.
//   S  depth, speed east, speed south                 (exact, 32 bit)
//   E  height of the surface for drawing, depth, bed  (exact)
//   F  foam, wetness of the ground, depth, churn      V  slope of the surface, speed at the cell's centre
import * as THREE from 'three';
import { quad } from './light.js';

const G = 9.81;
// swell from the open sea: [length m, height m, direction off north in radians]. The sea floor does the rest
const SWELL = [[58, .34, .10], [43, .26, -.16], [33, .17, .30], [26, .10, -.36], [71, .20, -.03]];
export const swellGLSL = `uniform vec4 uSw[5];uniform float uSwell;
vec3 swell(vec2 p){vec3 r=vec3(0);for(int i=0;i<5;i++){float a=dot(uSw[i].xy,p)-uSw[i].z,s=sin(a),c=cos(a);r+=vec3(s,c*uSw[i].xy)*uSw[i].w;}return r*uSwell;}
vec2 swellV(vec2 p,float h){vec2 r=vec2(0);for(int i=0;i<5;i++)r+=normalize(uSw[i].xy)*sin(dot(uSw[i].xy,p)-uSw[i].z)*uSw[i].w;return r*uSwell*sqrt(9.81/max(h,1.));}`;

const head = `precision highp float;precision highp int;precision highp sampler2D;in vec2 vUv;uniform sampler2D tS,tB;uniform float uDt,uDx,uT;uniform vec2 uN;
#define S(i,j) texelFetch(tS,clamp(c+ivec2(i,j),ivec2(0),ivec2(uN)-1),0)
#define B(i,j) texelFetch(tB,clamp(c+ivec2(i,j),ivec2(0),ivec2(uN)-1),0).r
const float E=1e-3;`;

export class Water {
  constructor(R, draw, info, solid, depth, stream, phone) {
    this.R = R; this.draw = draw; const n = this.n = info.n, dx = this.dx = info.size / n; this.dt = phone ? 1 / 60 : 1 / 90; this.acc = 0; this.t = 0; this.info = info;
    const F = THREE.FloatType, HF = THREE.HalfFloatType, NN = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    const a = new Float32Array(n * n * 4), b = new Float32Array(n * n * 4); for (let k = 0; k < n * n; k++) { a[k * 4] = depth[k]; a[k * 4 + 1] = stream[k * 2]; a[k * 4 + 2] = stream[k * 2 + 1]; b[k * 4] = solid[k]; }
    const tex = d => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, F); t.needsUpdate = true; return t; }; this.start = tex(a); this.bed = tex(b);
    const rt = () => new THREE.WebGLRenderTarget(n, n, { type: F, ...NN }); this.s = [rt(), rt()];
    const vt = () => { const t = new THREE.WebGLRenderTarget(n, n, { count: 3, type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); Object.assign(t.textures[0], { type: F, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); return t; }; this.v = [vt(), vt()];
    const sw = SWELL.map(() => new THREE.Vector4()); this.u = { tS: { value: null }, tB: { value: this.bed }, uDt: { value: this.dt }, uDx: { value: dx }, uN: { value: new THREE.Vector2(n, n) }, uT: { value: 0 }, uSw: { value: sw }, uSwell: { value: 1 }, uSrc: { value: new THREE.Vector4(...info.source, 3, info.flow) },
      uPoke: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uPokeV: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, tF: { value: null }, tV: { value: null }, uFdt: { value: .016 }, uProbe: { value: [...Array(8)].map(() => new THREE.Vector2()) }, uSun: { value: 1 } };
    // speed: carried along by itself, pushed downhill, held back by the bed. Kept on the edges between cells
    this.velM = quad(`${head}out vec4 o;const float g=9.81,M=.042*.042;uniform vec4 uPoke[4],uPokeV[4];
     float su(vec2 p,int k,ivec2 c){vec2 i=floor(p),f=p-i;ivec2 q=ivec2(i),m=ivec2(uN)-1;ivec2 a=clamp(q,ivec2(0),m),b=clamp(q+1,ivec2(0),m);
      vec4 v=vec4(texelFetch(tS,a,0)[k],texelFetch(tS,ivec2(b.x,a.y),0)[k],texelFetch(tS,ivec2(a.x,b.y),0)[k],texelFetch(tS,b,0)[k]);return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}
     bool shut(float hc,float ec,float hr,float er){return (hc<=E&&hr<=E)||(hc<=E&&ec>=er)||(hr<=E&&er>=ec);}
     void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(0,0),r=S(1,0),d=S(0,1);float V=.24*uDx/uDt,k=uDt/uDx,ec=s.x+B(0,0);vec2 p=vec2(c),q=vec2(0);
      if(c.x<int(uN.x)-1){float er=r.x+B(1,0);if(!shut(s.x,ec,r.x,er)){float w=.25*(s.z+r.z+S(0,-1).z+S(1,-1).z);float u=su(p-vec2(s.y,w)*k,1,c)-g*k*(er-ec);float D=max(u>0.?s.x:r.x,.02);u/=1.+uDt*g*M*length(vec2(u,w))/pow(D,1.3333);float v=abs(B(1,0)-B(0,0))>.9?2.4:V;q.x=clamp(u,-v,v);}}
      if(c.y<int(uN.y)-1){float ed=d.x+B(0,1);if(!shut(s.x,ec,d.x,ed)){float u=.25*(s.y+d.y+S(-1,0).y+S(-1,1).y);float w=su(p-vec2(u,s.z)*k,2,c)-g*k*(ed-ec);float D=max(w>0.?s.x:d.x,.02);w/=1.+uDt*g*M*length(vec2(u,w))/pow(D,1.3333);float v=abs(B(0,1)-B(0,0))>.9?2.4:V;q.y=clamp(w,-v,v);}}
      vec2 P=(p+.5)*uDx-uN*uDx*.5;for(int i=0;i<4;i++)if(uPoke[i].z>0.&&s.x>.02){float e=exp(-dot(P-uPoke[i].xy,P-uPoke[i].xy)/(uPoke[i].z*uPoke[i].z));q+=uPokeV[i].xy*e*uDt;}
      o=vec4(s.x,clamp(q,-V,V),0);}`, this.u);
    // depth: what flows in less what flows out, so no water is made or lost except at the spring and the open sea
    this.htM = quad(`${head}out vec4 o;uniform vec4 uSrc,uPoke[4];${swellGLSL}
     void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(0,0),l=S(-1,0),r=S(1,0),t=S(0,-1),d=S(0,1);float ur=s.y,ul=c.x>0?l.y:0.,wd=s.z,wu=c.y>0?t.z:0.;
      float f=ur*(ur>0.?s.x:r.x)-ul*(ul>0.?l.x:s.x)+wd*(wd>0.?s.x:d.x)-wu*(wu>0.?t.x:s.x);float h=s.x-uDt/uDx*f,b=B(0,0);vec2 P=(vec2(c)+.5)*uDx-uN*uDx*.5;vec2 e=P-uSrc.xy;
      h+=uDt*uSrc.w*exp(-dot(e,e)/(uSrc.z*uSrc.z))/(3.14159*uSrc.z*uSrc.z);if(h<.012)h-=uDt*2e-4;
      for(int i=0;i<4;i++)if(uPoke[i].z>0.&&s.x>.02){float q=dot(P-uPoke[i].xy,P-uPoke[i].xy)/(uPoke[i].z*uPoke[i].z);h+=uPoke[i].w*(1.-q)*exp(-q)*uDt*min(1.,s.x*3.);}   // pushes aside as much as it adds
      h=max(h,0.);vec2 v=s.yz;
      if(b<-1.){vec2 m=min(vec2(c),uN-1.-vec2(c));float k=1.-min(min(m.x,uN.y-1.-float(c.y)),64.)/64.;if(k>0.){k*=k;float eta=swell(P).x*smoothstep(1.,6.,-b);h=mix(h,max(0.,eta-b),k*.35);v=mix(v,swellV(P,-b),k*.35);}}
      o=vec4(h,v,0);}`, this.u);
    // everything the picture needs
    this.viewM = quad(`${head}layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;uniform sampler2D tF,tV;uniform float uFdt,uSun;
     void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(0,0),l=S(-1,0),r=S(1,0),t=S(0,-1),d=S(0,1);float b=B(0,0),h=s.x,e=b+h;const float W=.004;bool w=h>W;
      vec4 H=vec4(l.x,r.x,t.x,d.x),Z=H+vec4(B(-1,0),B(1,0),B(0,-1),B(0,1));bvec4 k=greaterThan(H,vec4(W));float eta=e;
      if(!w){float a=0.,m=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){float q=S(i,j).x;if(q>W){a+=q+B(i,j);m+=1.;}}eta=m>0.?min(a/m,b-.01):texelFetch(tB,c,0).g-.8;}
      vec4 q=mix(vec4(eta),Z,vec4(k));vec2 g=vec2(q.y-q.x,q.w-q.z)/(2.*uDx);vec2 v=w?.5*vec2(s.y+l.y,s.z+t.z):vec2(0);float sp=length(v),dv=(s.y-l.y+s.z-t.z)/uDx,cu=abs((d.y-t.y)-(r.z-l.z))/(2.*uDx);
      vec4 f=texture(tF,vUv-v*uFdt/(uN*uDx));float st=length(g);
      float make=w?clamp((st-.24)*2.2,0.,1.)*smoothstep(.25,1.6,sp)+clamp(-dv*.55-.30,0.,1.)*smoothstep(.02,.2,h)*smoothstep(.3,1.4,sp)+clamp(sp*.30-.62,0.,.6)+clamp(cu*.20-.42,0.,.5)*smoothstep(.5,1.5,sp):0.;
      float foam=w?clamp(f.x*exp(-uFdt*(.22+.5*f.x+smoothstep(-2.,-9.,b)*.25))+make*uFdt*3.2,0.,1.):f.x*exp(-uFdt*1.4);float churn=mix(f.w,clamp(make,0.,1.),1.-exp(-uFdt*2.2));
      float wet=w&&h>.008?1.:max(0.,f.y-uFdt*(.012+.02*uSun));
      o0=vec4(eta,h,b,st);o1=vec4(foam,wet,h,churn);o2=vec4(g,v);}`, this.u);
    this.probeT = new THREE.WebGLRenderTarget(8, 1, { type: F, ...NN }); this.probeB = new Float32Array(32); this.probes = new Float32Array(32); this.busy = false;
    this.probeM = quad(`${head}out vec4 o;uniform vec2 uProbe[8];void main(){vec2 p=(uProbe[int(gl_FragCoord.x)]/uDx+uN*.5);ivec2 c=ivec2(floor(p));vec4 s=S(0,0);o=vec4(s.x,.5*(s.y+S(-1,0).y),.5*(s.z+S(0,-1).z),s.x+B(0,0));}`, this.u);
    this.copyM = quad(`${head}out vec4 o;${swellGLSL}void main(){ivec2 c=ivec2(gl_FragCoord.xy);o=S(0,0);float b=B(0,0);if(b<-1.){vec2 P=(vec2(c)+.5)*uDx-uN*uDx*.5;float k=smoothstep(2.,8.,-b);o.x=max(0.,o.x+swell(P).x*k);o.yz+=swellV(P,-b)*k;}}`, { ...this.u, tS: { value: this.start } });
    this.clearM = quad(`precision highp float;layout(location=0) out vec4 a;layout(location=1) out vec4 b;layout(location=2) out vec4 c;void main(){a=b=c=vec4(0);}`, {});
    this.makeRipples(phone); this.reset();
  }
  reset() { this.sea(); this.draw(this.copyM, this.s[0]); this.draw(this.clearM, this.v[0]); this.draw(this.clearM, this.v[1]); this.sea(); this.look(.016); }
  sea() { SWELL.forEach(([L, H, a], i) => { const k = 2 * Math.PI / L; this.u.uSw.value[i].set(Math.sin(a) * k, -Math.cos(a) * k, Math.sqrt(G * k * Math.tanh(k * 14)) * this.t + i * 2.1, H * .5); }); }
  step(n) { for (let i = 0; i < n; i++) { this.t += this.dt; this.sea(); this.u.tS.value = this.s[0].texture; this.draw(this.velM, this.s[1]); this.u.tS.value = this.s[1].texture; this.draw(this.htM, this.s[0]); } }
  look(dt) { const u = this.u; u.tS.value = this.s[0].texture; u.tF.value = this.v[0].textures[1]; u.tV.value = this.v[0].textures[2]; u.uFdt.value = dt; this.draw(this.viewM, this.v[1]); this.v.reverse(); }
  frame(dt, most = 4) { this.acc += dt; let n = Math.min(most, Math.floor(this.acc / this.dt)); this.acc = Math.min(this.acc - n * this.dt, this.dt); if (n) { this.step(n); this.look(n * this.dt); } this.ripple(); return n; }
  get tE() { return this.v[0].textures[0]; } get tF() { return this.v[0].textures[1]; } get tV() { return this.v[0].textures[2]; }
  // depth and speed at a few places, read back a frame or two late so nothing waits
  probe(list) { list.forEach((p, i) => this.u.uProbe.value[i].set(p[0], p[1])); if (this.busy) return; this.busy = true; this.u.tS.value = this.s[0].texture; this.draw(this.probeM, this.probeT); this.R.readRenderTargetPixelsAsync(this.probeT, 0, 0, 8, 1, this.probeB).then(() => { this.probes.set(this.probeB); this.busy = false; }, () => { this.busy = false; }); }

  // wind ripples: two repeating patches, each a sum of real wave trains moving at their own speeds, and the light they focus on the bed
  makeRipples(phone) {
    const sz = 256, mk = (L, lo, hi, amp, spread, seed) => { let s = seed; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, w = []; while (w.length < 40) { const m = lo * (hi / lo) ** r(), a = -.35 + (r() + r() + r() - 1.5) * spread, x = Math.round(Math.sin(a) * m), z = Math.round(-Math.cos(a) * m); if (!x && !z) continue; const k = Math.hypot(x, z) * 2 * Math.PI / L; w.push({ x, z, k, w: Math.sqrt(G * k + 7.4e-5 * k ** 3), a: amp / k * (.4 + r()), p: r() * 6.283 }); } return { L, w }; };
    this.tiles = [mk(67, 2, 17, .030, 1.5, 11), mk(11.3, 2, 22, .036, 2.4, 77)].map(t => { const u = { uW: { value: t.w.map(() => new THREE.Vector4()) } }; return { ...t, u, m: quad(`precision highp float;in vec2 vUv;out vec4 o;uniform vec4 uW[40];void main(){vec3 r=vec3(0);float c=0.;for(int i=0;i<40;i++){vec4 w=uW[i];float a=6.2831853*dot(w.xy,vUv)-w.z,s=sin(a),q=cos(a);float k=length(w.xy)*6.2831853/${t.L.toFixed(1)};r+=vec3(s*w.w,q*w.w*k*normalize(w.xy));c+=s*w.w*k;}o=vec4(r,c);}`, u),
      rt: new THREE.WebGLRenderTarget(sz, sz, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: phone ? 2 : 8 }) }; });
    const n = phone ? 110 : 200, p = [], x = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i / n, j / n, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; x.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x); g.instanceCount = 9;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: this.tiles[1].rt.texture } }, vertexShader: `uniform sampler2D t;out vec2 a,b;void main(){vec2 s=textureLod(t,position.xy,1.).yz;a=position.xy;b=a-s*.105;vec2 q=b+vec2(gl_InstanceID%3-1,gl_InstanceID/3-1);gl_Position=vec4(q*2.-1.,0.,1.);}`,
      fragmentShader: `precision highp float;in vec2 a,b;out vec4 o;void main(){float x=length(dFdx(a))*length(dFdy(a)),y=max(1e-9,length(cross(vec3(dFdx(b),0),vec3(dFdy(b),0))));o=vec4(min(x/y,9.)*.5);}`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.cScene = new THREE.Scene(); this.cScene.add(mesh); this.cCam = new THREE.Camera(); const cs = phone ? 256 : 512;
    this.caust = new THREE.WebGLRenderTarget(cs, cs, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); this.ripple();
  }
  ripple() { for (const t of this.tiles) { t.w.forEach((w, i) => t.u.uW.value[i].set(w.x, w.z, (w.w * this.t + w.p) % 6.2831853, w.a)); this.draw(t.m, t.rt); } const R = this.R; R.setRenderTarget(this.caust); R.setClearColor(0, 0); R.clear(); R.render(this.cScene, this.cCam); }
}
