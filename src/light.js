// Light: where the sun and moon are, the sky they make (Rayleigh, haze, ozone), clouds, shadows and distance haze.
// Built on the sky of the desert valley, with sea air in place of dust.
import * as THREE from 'three';

const LAT = 18 * Math.PI / 180, DEC = -17 * Math.PI / 180;                 // a tropical winter: the sun crosses over the sea
export function sunAt(h, dec = DEC) { // +x east, +z south
  const H = (h - 12) * Math.PI / 12, sE = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H), E = Math.asin(sE);
  let A = Math.acos(Math.min(1, Math.max(-1, (Math.sin(dec) - sE * Math.sin(LAT)) / (Math.cos(E) * Math.cos(LAT))))); if (H > 0) A = 2 * Math.PI - A;
  return [Math.sin(A) * Math.cos(E), sE, -Math.cos(A) * Math.cos(E)];
}
export const moonAt = h => sunAt((h + 12.8) % 24, DEC * .5);
const BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = [9e-6, 9e-6, 9e-6], AM = [.5e-6, .6e-6, .8e-6], BO = [.65e-6, 1.88e-6, .085e-6], RE = 6360e3, RT = 6440e3;
const hit = (y, mu, R) => { const b = y * mu, d = b * b - y * y + R * R; return d < 0 ? -1 : -b + Math.sqrt(d); };
function depth(y, mu, n) {
  const b = y * mu, g = b * b - y * y + RE * RE; if (mu < 0 && g > 0) return null;
  const L = hit(y, mu, RT), o = [0, 0, 0]; let p = 0;
  for (let i = 0; i < n; i++) { const e = L * ((i + 1) / n) ** 2.2, t = (p + e) / 2, ds = e - p; p = e; const h = Math.sqrt(y * y + t * t + 2 * y * t * mu) - RE;
    o[0] += Math.exp(-h / 8000) * ds; o[1] += Math.exp(-h / 1200) * ds; o[2] += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds; }
  return o;
}
const trans = o => o ? [0, 1, 2].map(k => Math.exp(-(BR[k] * o[0] + (BM[k] + AM[k]) * o[1] + BO[k] * o[2]))) : [0, 0, 0];
export const sunColor = d => trans(depth(RE + 60, Math.max(d[1], -.02) + .004, 24));
export function radiance(v, s, E) {
  const y = RE + 60, mu = Math.max(v[1], .004), L = hit(y, mu, RT), c = v[0] * s[0] + v[1] * s[1] + v[2] * s[2], out = [0, 0, 0], od = [0, 0, 0];
  const pr = .0597 * (1 + c * c), g = .76, pm = .119 * (1 - g * g) * (1 + c * c) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5); let p = 0; const n = 12;
  for (let i = 0; i < n; i++) { const e = L * ((i + 1) / n) ** 2.4, t = (p + e) / 2, ds = e - p; p = e;
    const r = Math.sqrt(y * y + t * t + 2 * y * t * mu), h = r - RE, dr = Math.exp(-h / 8000) * ds, dm = Math.exp(-h / 1200) * ds, dz = Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
    od[0] += dr; od[1] += dm; od[2] += dz; const ms = (y * s[1] + t * c) / r, sun = trans(depth(r, ms, 5)), soft = trans(depth(r, ms * .7 + .22, 4));
    for (let k = 0; k < 3; k++) { const T = Math.exp(-(BR[k] * (od[0] - dr / 2) + (BM[k] + AM[k]) * (od[1] - dm / 2) + BO[k] * od[2]));
      out[k] += T * (sun[k] * (BR[k] * dr * pr + BM[k] * dm * pm) + soft[k] * (BR[k] * dr + BM[k] * dm) * .05 * Math.min(1, Math.max(0, s[1] * 5 + 1))); } }
  return out.map(a => a * E);
}
export function skyLight(srcs, base) { // first order spherical harmonics, as irradiance / pi
  const sh = [0, 1, 2, 3].map(() => [0, 0, 0]), N = 6, M = 10; let n = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const y = (j + .5) / N, r = Math.sqrt(1 - y * y), a = (i + .5 * (j & 1)) / M * 6.28318, v = [Math.cos(a) * r, y, Math.sin(a) * r], L = [...base];
    for (const [s, E] of srcs) if (E > 1e-5) radiance(v, s, E).forEach((q, k) => L[k] += q);
    for (let k = 0; k < 3; k++) { sh[0][k] += L[k]; sh[1][k] += L[k] * v[0]; sh[2][k] += L[k] * v[1]; sh[3][k] += L[k] * v[2]; } n++; }
  return sh.map((c, l) => c.map(q => q / n * (l ? .5 : .25) * 2));
}

const skyGLSL = `
const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6),BM=vec3(9e-6),AM=vec3(.5e-6,.6e-6,.8e-6),BO=vec3(.65e-6,1.88e-6,.085e-6);
const float RE=6360e3,RT=6440e3;
float hit(float y,float mu,float R){float b=y*mu;return -b+sqrt(max(0.,b*b-y*y+R*R));}
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 o){return exp(-(BR*o.x+(BM+AM)*o.y+BO*o.z));}
vec3 sunT(float y,float mu,int n){float b=y*mu;float lit=mu<0.?smoothstep(4e9,-4e9,b*b-y*y+RE*RE):1.;if(lit<=0.)return vec3(0);
 float L=hit(y,mu,RT),p=0.;vec3 o=vec3(0);for(int i=0;i<n;i++){float e=L*pow(float(i+1)/float(n),2.2),t=.5*(p+e);o+=dens(max(0.,sqrt(y*y+t*t+2.*y*t*mu)-RE))*(e-p);p=e;}return ext(o)*lit;}
vec3 scatter(vec3 v,vec3 s,float E){
 float y=RE+60.,mu=max(v.y,.004),L=hit(y,mu,RT),c=dot(v,s),p=0.;vec3 o=vec3(0),r=vec3(0);
 float pr=.0597*(1.+c*c),g=.76,pm=.119*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));
 for(int i=0;i<18;i++){float e=L*pow(float(i+1)/18.,2.4),t=.5*(p+e),ds=e-p;p=e;float R=sqrt(y*y+t*t+2.*y*t*mu);vec3 d=dens(R-RE)*ds;o+=d;
  float ms=(y*s.y+t*c)/R;r+=ext(o-d*.5)*(sunT(R,ms,6)*(BR*d.x*pr+BM*d.y*pm)+sunT(R,ms*.7+.22,4)*(BR*d.x+BM*d.y)*.05*clamp(s.y*5.+1.,0.,1.));}
 return r*E;}
`;
// the sky is kept as a panorama of the upper half: x is the compass, y is elevation, stretched near the horizon
const pano = `
vec2 panoUV(vec3 d){return vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(max(0.,asin(clamp(d.y,0.,1.))/1.5707963)));}
vec3 panoDir(vec2 u){float a=(u.x-.5)*6.2831853,e=u.y*u.y*1.5707963;return vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));}`;

// what every surface shares
export const common = `
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DShadow;
uniform vec3 uEye,uL,uSun,uSH[4],uSunDir,uMoonDir;uniform float uTime,uNight,uHaze,uWarm;uniform sampler2D tSky,tAir;uniform highp sampler2D tSh0,tSh1;uniform mat4 uM0,uM1;uniform vec2 uShS;
${pano}
#define sat(x) clamp(x,0.,1.)
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .5*vn(p)+.27*vn(p*2.03+7.)+.15*vn(p*4.1+3.)+.08*vn(p*8.3);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 skyAt(vec3 d,float lod){d.y=max(d.y,.0025);return textureLod(tSky,panoUV(normalize(d)),lod).rgb;}
vec3 amb(vec3 n){return max(vec3(0),uSH[0]+uSH[1]*n.x+uSH[2]*n.y+uSH[3]*n.z)+vec3(.030,.034,.020)*uSun.g*sat(uL.y)*sat(.55-.45*n.y);} // with light thrown back up by the ground
float tap(highp sampler2D t,vec3 q,float px){ // four soft comparisons
 vec2 s=q.xy/px-.5,f=fract(s),b=(floor(s)+.5)*px;vec4 d=vec4(texture(t,b).r,texture(t,b+vec2(px,0)).r,texture(t,b+vec2(0,px)).r,texture(t,b+vec2(px)).r);d=step(vec4(q.z),d);return mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y);}
float shade(vec3 p,vec3 n,float rot){ // 1 in the sun, 0 in shadow
 vec3 a=(uM0*vec4(p+n*.09,1)).xyz,e=abs(a*2.-1.);float k0=1.-smoothstep(.86,.98,max(e.x,e.y)),s0=1.,s1=1.;float cs=cos(rot*6.283),sn=sin(rot*6.283);mat2 R=mat2(cs,sn,-sn,cs);
 if(k0>0.&&a.z<1.){s0=0.;for(int i=0;i<4;i++){vec2 o=R*(vec2(i&1,i>>1)*2.-1.)*(.6+.9*hash(vec2(i,rot)));s0+=tap(tSh0,vec3(a.xy+o*uShS.x*1.2,a.z-.0004),uShS.x);}s0*=.25;}
 if(k0<1.){vec3 b=(uM1*vec4(p+n*.5,1)).xyz;e=abs(b*2.-1.);float k1=1.-smoothstep(.93,.99,max(e.x,e.y));if(k1>0.&&b.z<1.){s1=0.;for(int i=0;i<4;i++){vec2 o=R*(vec2(i&1,i>>1)*2.-1.);s1+=tap(tSh1,vec3(b.xy+o*uShS.y*.9,b.z-.0011),uShS.y);}s1=mix(1.,s1*.25,k1);}}
 return mix(s1,s0,k0);}
float shadeFar(vec3 p){vec3 b=(uM1*vec4(p,1)).xyz;vec3 e=abs(b*2.-1.);return max(e.x,e.y)>.99||b.z>1.?1.:step(b.z-.0011,texture(tSh1,b.xy).r);}
float airDepth(vec3 p){vec3 d=p-uEye;float L=length(d),a=max(uEye.y,0.)/420.,b=max(p.y,0.)/420.,m=abs(a-b)<.001?exp(-a):(exp(-min(a,b))-exp(-max(a,b)))/abs(a-b);return L*uHaze*m;}
vec3 air(vec3 c,vec3 p){vec3 d=normalize(p-uEye);float t=airDepth(p);vec3 T=exp(-t*vec3(.80,.95,1.22));vec3 s=textureLod(tAir,panoUV(normalize(vec3(d.x,max(d.y,0.)*.6+.035,d.z))),0.).rgb;return c*T+s*(1.-T);}
`;

export const quadVS = `out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export function quad(fs, uniforms, o = {}) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...o }); }
export function passes(R) { // draws a full picture through a material
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const m = new THREE.Mesh(g), s = new THREE.Scene(); m.frustumCulled = false; s.add(m);
  return (mat, target) => { m.material = mat; R.setRenderTarget(target || null); R.render(s, cam); };
}

function cloudNoise() { // a small repeating block of billows
  const n = 48, a = new Uint8Array(n * n * n * 2); let s = 5; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const W = c => { const p = new Float32Array(c * c * c * 3).map(r); return (x, y, z) => { x *= c; y *= c; z *= c; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9; for (let w = -1; w < 2; w++) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = (((k + w + c) % c) * c + (j + v + c) % c) * c + (i + u + c) % c, dx = i + u + p[q * 3] - x, dy = j + v + p[q * 3 + 1] - y, dz = k + w + p[q * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a1 = W(4), a2 = W(8), a3 = W(16);
  for (let k = 0, o = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, o += 2) { const x = (i + .5) / n, y = (j + .5) / n, z = (k + .5) / n, p = a1(x, y, z), q = a2(x, y, z), w = a3(x, y, z); a[o] = 255 * (.62 * p + .27 * q + .11 * w); a[o + 1] = 255 * (.55 * q + .45 * w); }
  const t = new THREE.Data3DTexture(a, n, n, n); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export function makeLight(R, draw, U, phone) {
  const HF = THREE.HalfFloatType, W = phone ? 1024 : 2048, H = W / 4, wrap = { wrapS: THREE.RepeatWrapping, type: HF, depthBuffer: false };
  const mk = () => new THREE.WebGLRenderTarget(W, H, { ...wrap, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); let A = mk(), B = mk(); const air = new THREE.WebGLRenderTarget(256, 64, wrap);
  const u = { uSunDir: U.uSunDir, uMoonDir: U.uMoonDir, uE: { value: 1 }, uEm: { value: 0 }, uL: U.uL, uSun: U.uSun, uSH: U.uSH, tN: { value: cloudNoise() }, tAir: { value: air.texture }, uDrift: { value: 0 }, uCover: { value: .5 }, uNight: U.uNight };
  const airM = quad(`precision highp float;in vec2 vUv;out vec4 o;uniform vec3 uSunDir,uMoonDir;uniform float uE,uEm;${skyGLSL}${pano}
   void main(){vec3 d=panoDir(vUv);o=vec4(scatter(d,uSunDir,uE)+(uEm>1e-6?scatter(d,uMoonDir,uEm):vec3(0))+vec3(.0011,.0016,.0030)*.35,1);}`, u);
  const skyM = quad(`precision highp float;precision highp sampler3D;in vec2 vUv;out vec4 o;uniform vec3 uL,uSun,uSH[4],uSunDir;uniform sampler2D tAir;uniform sampler3D tN;uniform float uDrift,uCover,uNight;${pano}
   const float B=750.,T=2300.;
   float dens(vec3 p,bool fine){float h=(p.y-B)/(T-B);if(h<0.||h>1.)return 0.;vec3 q=p+vec3(uDrift,0,uDrift*.3);
    float w=texture(tN,vec3(q.xz/15500.,.37)).r*.62+texture(tN,vec3(q.xz/5200.,.71)).r*.48;float cov=smoothstep(.80-uCover*.44,.90-uCover*.36,w);if(cov<=0.)return 0.;
    float tall=.16+.84*smoothstep(.56,.80,w);float s=smoothstep(0.,.05,h)*(1.-pow(min(1.,h/tall),3.))*sqrt(cov);if(s<=0.)return 0.;float n=texture(tN,q/2600.).r*.7+texture(tN,q/1150.+.3).r*.3;float d=s-(1.-n)*1.12;
    if(fine&&d>-.1){float f=texture(tN,q/520.).g;d-=(1.-f)*.36*(1.-.6*s);}return clamp(d*3.4,0.,1.);}
   float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
   void main(){vec3 d=panoDir(vUv);vec3 sky=texture(tAir,vUv).rgb;float y=max(d.y,.012);float a=B/y,b=min(T/y,a+7000.);float Tr=1.;vec3 L=vec3(0);
    if(a<42000.){const int N=56;float ds=(b-a)/float(N),t=a+ds*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);float c=dot(d,uL);float ph=mix(hg(c,.72),hg(c,-.18),.45)+.02;
     vec3 top=max(vec3(0),uSH[0]+uSH[2])*1.05,low=max(vec3(0),uSH[0]-uSH[2]*.4)*.55+uSun*.018*max(0.,uL.y);
     for(int i=0;i<N;i++){vec3 p=d*t;float q=dens(p,true);if(q>.004){float od=0.,st=55.;vec3 l=p;for(int k=0;k<5;k++){l+=uL*st;od+=dens(l,k<2)*st;st*=1.75;}
       float h=(p.y-B)/(T-B);vec3 s=uSun*(ph*3.4*exp(-od*.011)+.10*exp(-od*.0026))*(1.-.6*exp(-q*9.))*1.5+mix(low,top,sqrt(h))*.85;float k=exp(-q*ds*.0105);L+=Tr*s*(1.-k);Tr*=k;if(Tr<.02)break;}t+=ds;}}
    float far=exp(-a*vec3(1.).x/26000.);vec3 hz=texture(tAir,vec2(vUv.x,sqrt(max(.02,d.y*.6+.02)))).rgb;L=mix(hz*(1.-Tr),L,far);
    float ci=texture(tN,vec3(d.xz/(y+.12)*.16+uDrift*4e-6,.2)).r*texture(tN,vec3(d.xz/(y+.12)*vec2(.9,.22),.6)).r;ci=smoothstep(.22,.6,ci)*.34*smoothstep(.05,.3,d.y);sky=mix(sky,uSun*.30*(.35+hg(dot(d,uL),.6)*2.)+uSH[0]*.7,ci);
    o=vec4(sky*Tr+L,Tr*(1.-ci));}`, u);
  let row = -1, key = ''; const strips = 24;
  return {
    u, air, get sky() { return A.texture; },
    set(h) { // light for a given hour
      const s = sunAt(h), m = moonAt(h), day = Math.min(1, Math.max(0, (s[1] + .035) / .06)), mo = Math.min(1, Math.max(0, (m[1] - .02) / .15)) * Math.min(1, Math.max(0, (-s[1] - .06) / .08));
      const E = 21, Em = .055 * mo, night = 1 - Math.min(1, Math.max(0, (s[1] + .16) / .2)), sc = sunColor(s).map(q => q * E * day), mc = sunColor(m).map((q, k) => q * Em * [.8, .95, 1.2][k]), useM = s[1] < -.055, D = useM ? m : s;
      const y = Math.max(D[1], .035), r = Math.sqrt((1 - y * y) / Math.max(1e-6, 1 - D[1] * D[1])); U.uL.value.set(D[0] * r, y, D[2] * r); U.uSun.value.set(...(useM ? mc : sc)); U.uSunDir.value.set(...s); U.uMoonDir.value.set(...m); U.uNight.value = night; u.uE.value = E; u.uEm.value = Em;
      const sh = skyLight([[s, E], [m, Em]], [.0011, .0016, .0030]); sh.forEach((c, i) => U.uSH.value[i].set(...c).multiplyScalar(1.18));
      const q = sh[0], lum = .6 * (q[0] * .25 + q[1] * .65 + q[2] * .1) + .30 * (U.uSun.value.x * .25 + U.uSun.value.y * .65 + U.uSun.value.z * .1) * Math.max(.12, y); this.exposure = 1.10 / (lum + .012) ** .84 * (1 - .08 * night); const k = D.map(v => v.toFixed(4)).join(); const ch = k !== key; key = k; if (ch) this.stale = true; return ch;
    },
    exposure: 1, stale: true,
    paint(all) { // the whole sky at once, or a strip of the next one
      if (all || row < 0) { draw(airM, air); this.stale = false; row = 0; }
      const n = all ? strips : this.stale ? 6 : 1, h = H / strips; R.autoClear = false;
      for (let i = 0; i < n && row < strips; i++, row++) { B.scissorTest = true; B.scissor.set(0, Math.floor(row * h), W, Math.ceil(h)); B.texture.generateMipmaps = row === strips - 1; draw(skyM, B); }
      if (row >= strips) { B.scissorTest = false; [A, B] = [B, A]; U.tSky.value = A.texture; row = -1; }
    } };
}

export const backdrop = `${common}
in vec2 vUv;out vec4 o;uniform mat4 uInv;
void main(){vec4 q=uInv*vec4(vUv*2.-1.,1,1);vec3 d=normalize(q.xyz/q.w-uEye);vec3 c=skyAt(d,0.);
 float open=textureLod(tSky,panoUV(normalize(vec3(d.x,max(d.y,.0025),d.z))),0.).a;float clear=smoothstep(.0,.05,d.y)*open*open;float s=dot(d,uSunDir);if(uSunDir.y>-.05){float disk=smoothstep(.99995,.99997,s);c+=uSun*disk*90.*(1.-uNight)*open*open+uSun*.35*pow(max(0.,s),900.)*(.3+.7*open);}
 if(uNight>.01){float m=dot(d,uMoonDir);vec3 mu=normalize(cross(uMoonDir,vec3(0,1,0))),mv=cross(mu,uMoonDir);vec2 e=vec2(dot(d,mu),dot(d,mv))/.0095;float r=length(e);if(m>0.&&r<1.05){float l=sat(.75+.5*e.x)*(.72+.4*fbm(e*2.6+4.));c=mix(c,vec3(.95,.97,1.)*l*.55,smoothstep(1.03,.95,r)*uNight*open);}c+=vec3(.5,.6,.8)*.05*uNight*exp(-r*.22)*step(0.,m);
  float a=uTime*2e-5;vec3 w=vec3(d.x*cos(a)-d.y*sin(a),d.x*sin(a)+d.y*cos(a),d.z);vec3 n=abs(w);vec2 g=n.x>n.y&&n.x>n.z?w.yz/n.x+vec2(3.*sign(w.x),0):n.y>n.z?w.xz/n.y+vec2(0,5.*sign(w.y)):w.xy/n.z+vec2(9.*sign(w.z),2);
  for(int i=0;i<2;i++){vec2 u=g*(i==0?70.:150.),k=floor(u);vec2 h=hash2(k+float(i)*31.);float b=hash(k+77.);float z=length(u-k-.2-.6*h);c+=mix(vec3(1,.82,.65),vec3(.7,.85,1.2),hash(k+5.))*smoothstep(.13,.0,z)*pow(b,22.)*.42*uNight*clear;}}
 o=vec4(c,0);}`;
