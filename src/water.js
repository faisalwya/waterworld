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

// the hill of a wave being ridden, where there is no simulation to raise it
export const humpGLSL = `uniform vec4 uWave,uWaveK;float hump(vec2 p){if(uWaveK.w<=0.)return 0.;vec2 e=p-uWave.xy;float al=dot(e,uWave.zw)/uWaveK.y,la=dot(e,vec2(-uWave.w,uWave.z))/uWaveK.z;al*=al>0.?1.35:.8;return uWaveK.x*exp(-al*al-la*la)*clamp(uWaveK.w/8.,0.,1.);}`;
const head = `precision highp float;precision highp int;precision highp sampler2D;in vec2 vUv;uniform sampler2D tS,tB;uniform float uDt,uDx,uT;uniform vec2 uN;
#define S(i,j) texelFetch(tS,clamp(c+ivec2(i,j),ivec2(0),ivec2(uN)-1),0)
#define B(i,j) texelFetch(tB,clamp(c+ivec2(i,j),ivec2(0),ivec2(uN)-1),0).r
const float E=1e-3;`;

export const NP = 80; // places whose depth and speed can be read back at once

const ease = v => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
export class Water {
  constructor(R, draw, info, solid, depth, stream, phone) {
    this.R = R; this.draw = draw; const n = this.n = info.n, dx = this.dx = info.size / n; this.rate = phone ? 60 : 80; this.dt = 1 / this.rate; this.t = 0; this.info = info; this.bare = null; this.you = [0, 0]; this.gust = () => 1;
    const F = THREE.FloatType, HF = THREE.HalfFloatType, NN = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    const a = new Float32Array(n * n * 4), b = new Float32Array(n * n * 4); for (let k = 0; k < n * n; k++) { a[k * 4] = depth[k]; a[k * 4 + 1] = stream[k * 2]; a[k * 4 + 2] = stream[k * 2 + 1]; b[k * 4] = solid[k]; }
    const tex = d => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, F); t.needsUpdate = true; return t; }; this.start = tex(a); this.bed = tex(b);
    const rt = () => new THREE.WebGLRenderTarget(n, n, { type: F, ...NN }); this.s = [rt(), rt()];
    const vt = () => { const t = new THREE.WebGLRenderTarget(n, n, { count: 3, type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); Object.assign(t.textures[0], { type: F, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); return t; }; this.v = [vt(), vt()];
    const sw = SWELL.map(() => new THREE.Vector4()); this.u = { tS: { value: null }, tB: { value: this.bed }, uDt: { value: this.dt }, uDx: { value: dx }, uN: { value: new THREE.Vector2(n, n) }, uT: { value: 0 }, uSw: { value: sw }, uSwell: { value: 1 }, uSrc: { value: new THREE.Vector4(...info.source, 3, info.flow) },
      uPoke: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uPokeV: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, tF: { value: null }, tV: { value: null }, tEp: { value: null }, uFdt: { value: .016 }, uProbe: { value: [...Array(NP)].map(() => new THREE.Vector2()) }, uSun: { value: 1 },
      uRill: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uWave: { value: new THREE.Vector4(0, 0, 0, 1) }, uWaveK: { value: new THREE.Vector4() }, uRain: { value: 0 }, uSilt: { value: 0 }, uGive: { value: [...Array(8)].map(() => new THREE.Vector4()) }, uGiven: { value: 0 }, uAt: { value: new THREE.Vector2() } }; // side springs: x, z, 0, cubic metres a second. Rain 0..1. How muddy the springs run
    // speed: carried along by itself, pushed downhill, held back by the bed. Kept on the edges between cells
    const vel = log => `${head}${log ? 'flat in vec4 vL,vM;' : ''}out vec4 o;const float g=9.81,M=.042*.042;uniform vec4 uPoke[4],uPokeV[4],uWave,uWaveK;
     float su(vec2 p,int k,ivec2 c){vec2 i=floor(p),f=p-i;ivec2 q=ivec2(i),m=ivec2(uN)-1;ivec2 a=clamp(q,ivec2(0),m),b=clamp(q+1,ivec2(0),m);
      vec4 v=vec4(texelFetch(tS,a,0)[k],texelFetch(tS,ivec2(b.x,a.y),0)[k],texelFetch(tS,ivec2(a.x,b.y),0)[k],texelFetch(tS,b,0)[k]);return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}
     float sat01(float x){return clamp(x,0.,1.);}
     bool shut(float hc,float ec,float hr,float er){return (hc<=E&&hr<=E)||(hc<=E&&ec>=er)||(hr<=E&&er>=ec);}
     void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(0,0),r=S(1,0),d=S(0,1);float V=.24*uDx/uDt,k=uDt/uDx,ec=s.x+B(0,0);vec2 p=vec2(c),q=vec2(0),op=vec2(0);
      if(c.x<int(uN.x)-1){float er=r.x+B(1,0);if(!shut(s.x,ec,r.x,er)){float w=.25*(s.z+r.z+S(0,-1).z+S(1,-1).z);float u=su(p-vec2(s.y,w)*k,1,c)-g*k*(er-ec);float D=max(u>0.?s.x:r.x,.02);u/=1.+uDt*g*M*length(vec2(u,w))/pow(D,1.3333);float v=abs(B(1,0)-B(0,0))>.9?2.4:V;q.x=clamp(u,-v,v);op.x=min(v,V);}}
      if(c.y<int(uN.y)-1){float ed=d.x+B(0,1);if(!shut(s.x,ec,d.x,ed)){float u=.25*(s.y+d.y+S(-1,0).y+S(-1,1).y);float w=su(p-vec2(u,s.z)*k,2,c)-g*k*(ed-ec);float D=max(w>0.?s.x:d.x,.02);w/=1.+uDt*g*M*length(vec2(u,w))/pow(D,1.3333);float v=abs(B(0,1)-B(0,0))>.9?2.4:V;q.y=clamp(w,-v,v);op.y=min(v,V);}}
      vec2 P=(p+.5)*uDx-uN*uDx*.5;for(int i=0;i<4;i++)if(uPoke[i].z>0.&&s.x>.02){float e=exp(-dot(P-uPoke[i].xy,P-uPoke[i].xy)/(uPoke[i].z*uPoke[i].z));q+=(uPokeV[i].xy-(P-uPoke[i].xy)/uPoke[i].z*uPoke[i].w*4.*(1.-smoothstep(.45,1.5,s.x)))*e*uDt;}
      // a wave being ridden. Water moving at U a/h under a hump of height a is just what carries that hump along at speed U, so the
      // hill gathers itself out of the water it meets and no water is made. The flanks lean inwards to keep it together
      if(uWaveK.w>0.)for(int i=0;i<2;i++)if(op[i]>0.){vec2 e=P+(i==0?vec2(.5,0):vec2(0,.5))*uDx-uWave.xy,n=vec2(-uWave.w,uWave.z);float al=dot(e,uWave.zw)/uWaveK.y,la=dot(e,n)/uWaveK.z;al*=al>0.?1.35:.8;float m=exp(-al*al-la*la);if(m<.02)continue;
       float a=uWaveK.x*m,D=max(max(s.x,i==0?r.x:d.x),a);vec2 t=(uWave.zw-n*la*.30*(1.-sat01(D/(uWaveK.x*2.2))))*uWaveK.w*a/D;q[i]=mix(q[i],clamp(t[i],-op[i],op[i]),(1.-exp(-uDt*30.))*smoothstep(.02,.3,m));}
      ${log ? `for(int i=0;i<2;i++){vec2 e=P+(i==0?vec2(.5,0):vec2(0,.5))*uDx-vL.xy;float t=clamp(dot(e,vL.zw)/max(1e-4,dot(vL.zw,vL.zw)),-1.,1.);float D=length(e-vL.zw*t);q[i]=mix(q[i],vM[i],smoothstep(vM.z+.42,vM.z*.4,D)*vM.w*min(1.,vM.z*1.6/max(s.x,.05))*(1.-exp(-uDt*16.)));}` : ''}
      o=vec4(s.x,clamp(q,-V,V),0);}`;
    this.velM = quad(vel(false), this.u);
    // the few cells round each floating log are worked out a second time, with the log holding the water to its own speed
    { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(20 * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }; this.logA = mk(); this.logB = mk(); g.setAttribute('aL', this.logA); g.setAttribute('aM', this.logB); g.instanceCount = 0; this.logG = g;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: `in vec4 aL,aM;flat out vec4 vL,vM;out vec2 vUv;void main(){vL=aL;vM=aM;vec2 p=aL.xy+position.xy*(abs(aL.zw)+aM.z+1.);vUv=p/${info.size.toFixed(1)}+.5;gl_Position=vec4(vUv*2.-1.,0.,1.);}`, fragmentShader: vel(true) })); m.frustumCulled = false; this.logS = new THREE.Scene(); this.logS.add(m); this.logC = new THREE.Camera(); }
    // depth: what flows in less what flows out, so no water is made or lost except at the spring and the open sea
    this.htM = quad(`${head}out vec4 o;uniform vec4 uSrc,uPoke[4],uRill[3];uniform float uRain;uniform vec4 uGive[8];uniform int uGiven;${swellGLSL}
     void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(0,0),l=S(-1,0),r=S(1,0),t=S(0,-1),d=S(0,1);float ur=s.y,ul=c.x>0?l.y:0.,wd=s.z,wu=c.y>0?t.z:0.;
      float f=ur*(ur>0.?s.x:r.x)-ul*(ul>0.?l.x:s.x)+wd*(wd>0.?s.x:d.x)-wu*(wu>0.?t.x:s.x);float h=s.x-uDt/uDx*f,b=B(0,0);vec2 P=(vec2(c)+.5)*uDx-uN*uDx*.5;vec2 e=P-uSrc.xy;
      h+=uDt*uSrc.w*exp(-dot(e,e)/(uSrc.z*uSrc.z))/(3.14159*uSrc.z*uSrc.z);for(int i=0;i<3;i++)if(uRill[i].w>0.){vec2 a=P-uRill[i].xy;h+=uDt*uRill[i].w*exp(-dot(a,a)/2.)/6.2832;}if(h<.012)h-=uDt*2e-4;else h+=uDt*uRain*2.5e-5;
      for(int i=0;i<uGiven;i++){vec2 a=P-uGive[i].xy;float q=uGive[i].z*uGive[i].z;h+=uDt*uGive[i].w*exp(-dot(a,a)/(2.*q))/(6.2832*q);} // water taken out or poured in
      for(int i=0;i<4;i++)if(uPoke[i].z>0.&&s.x>.02){float q=dot(P-uPoke[i].xy,P-uPoke[i].xy)/(uPoke[i].z*uPoke[i].z);h+=uPoke[i].w*(1.-q)*exp(-q)*uDt*smoothstep(.45,1.5,s.x);}   // pushes aside as much as it adds; where it is shallow the push goes into the current instead, so none is lost
      h=max(h,0.);vec2 v=s.yz;
      if(b<-1.){vec2 m=min(vec2(c),uN-1.-vec2(c));float k=1.-min(min(m.x,uN.y-1.-float(c.y)),64.)/64.;if(k>0.){k*=k;float eta=swell(P).x*smoothstep(1.,6.,-b);h=mix(h,max(0.,eta-b),k*.35);v=mix(v,swellV(P,-b),k*.35);}}
      o=vec4(h,v,0);}`, this.u);
    // everything the picture needs
    this.viewM = quad(`${head}layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;uniform sampler2D tF,tV,tEp;uniform float uFdt,uSun,uRain,uSilt;uniform vec4 uSrc,uRill[3],uWave,uWaveK;
     void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=S(0,0),l=S(-1,0),r=S(1,0),t=S(0,-1),d=S(0,1);float b=B(0,0),h=s.x,e=b+h;const float W=.004;bool w=h>W;
      vec4 H=vec4(l.x,r.x,t.x,d.x),Z=H+vec4(B(-1,0),B(1,0),B(0,-1),B(0,1));bvec4 k=greaterThan(H,vec4(W));float eta=e,in_=0.;
      if(!w){float a=0.,m=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){float q=S(i,j).x;if(q>W){a+=q+B(i,j);m+=1.;}}float G=texelFetch(tB,c,0).g;eta=m>0.?min(a/m,b-.01):G-.8;
       // rock standing in the water: the surface runs on level into it, so there is no gap at its face
       if(G<1.&&b-G>1.){if(m>0.)eta=a/m;else{vec4 q=vec4(texelFetch(tEp,c+ivec2(1,0),0).r,texelFetch(tEp,c-ivec2(1,0),0).r,texelFetch(tEp,c+ivec2(0,1),0).r,texelFetch(tEp,c-ivec2(0,1),0).r);eta=clamp(dot(q,vec4(.25)),-3.,3.);}in_=max(0.,eta-G);}}
      vec4 q=mix(vec4(eta),Z,vec4(k));vec2 g=vec2(q.y-q.x,q.w-q.z)/(2.*uDx);vec2 v=w?.5*vec2(s.y+l.y,s.z+t.z):vec2(0);float sp=length(v),dv=(s.y-l.y+s.z-t.z)/uDx,cu=abs((d.y-t.y)-(r.z-l.z))/(2.*uDx);
      vec4 f=texture(tF,vUv-v*uFdt/(uN*uDx));float st=length(g);
      float make=w?clamp((st-.24)*2.2,0.,1.)*smoothstep(.25,1.6,sp)+clamp(-dv*.55-.30,0.,1.)*smoothstep(.02,.2,h)*smoothstep(.3,1.4,sp)+clamp(sp*.30-.62,0.,.6)+clamp(cu*.20-.42,0.,.5)*smoothstep(.5,1.5,sp):0.;
      if(w&&uWaveK.w>3.){vec2 e=(vec2(c)+.5)*uDx-uN*uDx*.5-uWave.xy;float al=dot(e,uWave.zw)/uWaveK.y,la=abs(dot(e,vec2(-uWave.w,uWave.z)))/uWaveK.z;float in2=smoothstep(1.5,.7,la)*smoothstep(-9.,-3.,al)*smoothstep(4.,2.5,al);f.x*=exp(-uFdt*3.*in2);make*=1.-.95*in2;} // no foam of its own: what you see of it is drawn by crest.js
      float foam=w?clamp(f.x*exp(-uFdt*(.22+.5*f.x+smoothstep(-2.,-9.,b)*.25))+make*uFdt*3.2,0.,1.):f.x*exp(-uFdt*1.4);float churn=mix(f.w,clamp(make,0.,1.),1.-exp(-uFdt*2.2));
      // under water this holds 1 + mud carried by the current, on land how damp the ground still is
      vec2 P=(vec2(c)+.5)*uDx-uN*uDx*.5;float mud=max(0.,f.y-1.);if(w){float at=exp(-dot(P-uSrc.xy,P-uSrc.xy)/60.);for(int i=1;i<3;i++)at=max(at,step(.01,uRill[i].w)*exp(-dot(P-uRill[i].xy,P-uRill[i].xy)/12.));mud=mix(mud*exp(-uFdt*(b<-.8?.022:.012)),uSilt,at*(1.-exp(-uFdt*4.)));if(b>-.3)mud+=max(0.,uSilt*.85-mud)*(1.-exp(-uFdt*(.015+.09*smoothstep(.1,1.2,sp))));} // and the current scours it off the banks
      float wet=w&&h>.008?1.+mud:clamp(min(f.y,1.)-uFdt*(.012+.02*uSun)+uFdt*uRain*.12,0.,1.);
      o0=vec4(eta,h,b,st);o1=vec4(foam,in_>.03?max(wet,1.):wet,max(h,in_),churn);o2=vec4(g,v);}`, this.u);
    this.probeT = new THREE.WebGLRenderTarget(NP, 1, { type: F, ...NN }); this.probeB = new Float32Array(NP * 4); this.probes = new Float32Array(NP * 4); this.reads = 0; this.busy = false;
    this.probeM = quad(`${head}out vec4 o;uniform vec2 uProbe[${NP}];void main(){vec2 p=(uProbe[int(gl_FragCoord.x)]/uDx+uN*.5);ivec2 c=ivec2(floor(p));vec4 s=S(0,0);o=vec4(s.x,.5*(s.y+S(-1,0).y),.5*(s.z+S(0,-1).z),s.x+B(0,0));}`, this.u);
    // the same for every cell round one place, so things there can be worked out on the processor
    this.nearN = 44; this.nearT = new THREE.WebGLRenderTarget(44, 44, { type: F, ...NN }); this.nearA = new Float32Array(44 * 44 * 4); this.nearB = new Float32Array(44 * 44 * 4); this.nearAt = [0, 0]; this.nearOK = this.nearBusy = false; this.gifts = [];
    this.nearM = quad(`${head}out vec4 o;uniform vec2 uAt;void main(){ivec2 c=ivec2(gl_FragCoord.xy)+ivec2(uAt);vec4 s=S(0,0);o=vec4(s.x,.5*(s.y+S(-1,0).y),.5*(s.z+S(0,-1).z),s.x+B(0,0));}`, this.u);
    this.copyM = quad(`${head}out vec4 o;${swellGLSL}void main(){ivec2 c=ivec2(gl_FragCoord.xy);o=S(0,0);float b=B(0,0);if(b<-1.){vec2 P=(vec2(c)+.5)*uDx-uN*uDx*.5;float k=smoothstep(2.,8.,-b);o.x=max(0.,o.x+swell(P).x*k);o.yz+=swellV(P,-b)*k;}}`, { ...this.u, tS: { value: this.start } });
    this.clearM = quad(`precision highp float;layout(location=0) out vec4 a;layout(location=1) out vec4 b;layout(location=2) out vec4 c;void main(){a=b=c=vec4(0);}`, {});
    // only the parts of the valley with water in them are worked out: 16 by 16 tiles, 32 m each. Now and then a tiny picture of where
    // the water is gets read back; every tile that is wet, or next to one that is, or next to you, runs
    { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.tileA = new THREE.InstancedBufferAttribute(new Float32Array(512), 2); this.tileA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', this.tileA); this.tileG = g; const m = new THREE.Mesh(g, this.velM); m.frustumCulled = false; this.tileM = m; this.tileS = new THREE.Scene(); this.tileS.add(m); this.tileC = new THREE.Camera();
      for (const k of ['velM', 'htM', 'viewM']) this[k].vertexShader = `in vec2 aT;out vec2 vUv;void main(){vUv=(aT+position.xy*.5+.5)/16.;gl_Position=vec4(vUv*2.-1.,0.,1.);}`; }
    this.wetT = new THREE.WebGLRenderTarget(16, 16, { type: F, ...NN }); this.wetB = new Float32Array(1024); this.wetN = new Uint8Array(256); this.on = new Uint8Array(256); this.wetBusy = false; this.beat = 0; this.lag = 0; this.you = [0, 0];
    this.wetM = quad(`${head}out vec4 o;uniform vec2 uAt;void main(){ivec2 c=ivec2(gl_FragCoord.xy)*64+ivec2(uAt);float m=0.;for(int j=0;j<64;j+=2)for(int i=0;i<64;i+=2)m=max(m,texelFetch(tS,c+ivec2(i,j),0).x);o=vec4(m);}`, this.u);
    this.makeRipples(phone); this.reset();
  }
  reset() { this.gifts.length = 0; this.wetN.fill(5); this.pick(); this.sea(); this.draw(this.copyM, this.s[0]); this.draw(this.clearM, this.v[0]); this.draw(this.clearM, this.v[1]); this.sea(); this.look(.016); }
  sea() { SWELL.forEach(([L, H, a], i) => { const k = 2 * Math.PI / L; this.u.uSw.value[i].set(Math.sin(a) * k, -Math.cos(a) * k, Math.sqrt(G * k * Math.tanh(k * 14)) * this.t + i * 2.1, H * .5); }); }
  // which tiles run this frame. The dry ones are listed after them, for the slow drying of the ground
  pick() { const on = this.on, w = this.wetN, all = this.u.uRain.value > 0; on.fill(0); const mark = (x, z) => { const i = Math.floor((x + 256) / 32), j = Math.floor((z + 256) / 32); for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && b >= 0 && a < 16 && b < 16) on[b * 16 + a] = 1; };
    for (let k = 0; k < 256; k++) if (all || w[k]) mark((k % 16) * 32 - 240, (k >> 4) * 32 - 240); mark(...this.you); for (const g of this.gifts) mark(g[0], g[1]); for (const r of this.u.uRill.value) if (r.w > 0) mark(r.x, r.y);
    let n = 0, m = 256; for (let k = 0; k < 256; k++) { const q = on[k] ? n++ : --m; this.tileA.array[q * 2] = k % 16; this.tileA.array[q * 2 + 1] = k >> 4; } this.tileA.needsUpdate = true; this.live = n; }
  spread(mat, target, n = this.live) { this.tileM.material = mat; this.tileG.instanceCount = n; this.R.setRenderTarget(target); this.R.render(this.tileS, this.tileC); }
  survey() { if (this.wetBusy) return; this.wetBusy = true; this.beat++; this.u.uAt.value.set(this.beat & 1, this.beat >> 1 & 1); this.u.tS.value = this.s[0].texture; this.draw(this.wetM, this.wetT); this.R.readRenderTargetPixelsAsync(this.wetT, 0, 0, 16, 16, this.wetB).then(() => { for (let k = 0; k < 256; k++) this.wetN[k] = this.wetB[k * 4] > .003 ? 5 : Math.max(0, this.wetN[k] - 1); this.wetBusy = false; }, () => { this.wetBusy = false; }); }
  step(n) { for (let i = 0; i < n; i++) { this.t += this.dt; this.sea(); this.u.tS.value = this.s[0].texture; this.spread(this.velM, this.s[1]); if (this.logG.instanceCount) { this.R.setRenderTarget(this.s[1]); this.R.render(this.logS, this.logC); } this.u.tS.value = this.s[1].texture; this.spread(this.htM, this.s[0]); } }
  // changes a patch of the bed while the water runs: what stops the water, and the ground as drawn
  edit(i, j, w, h, top, floor) { const d = this.bed.image.data, a = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (j + y) * this.n + i + x, q = y * w + x; d[k * 4] = top[k]; d[k * 4 + 1] = floor[k]; a.set(d.subarray(k * 4, k * 4 + 4), q * 4); } const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.R.copyTextureToTexture(t, this.bed, null, new THREE.Vector2(i, j)); t.dispose(); }
  look(dt) { const u = this.u; u.tS.value = this.s[0].texture; u.tF.value = this.v[0].textures[1]; u.tV.value = this.v[0].textures[2]; u.tEp.value = this.v[0].textures[0]; u.uFdt.value = dt; this.spread(this.viewM, this.v[1]);
    // dry ground only dries, so it is brought up to date about twice a second, two frames running so both pictures agree
    this.lag += dt; const k = this.looks = (this.looks || 0) + 1; if (this.live < 256 && k % 32 < 2) { u.uFdt.value = this.lag; this.lag = 0; const a = this.tileA.array, keep = a.slice(0, 512), n = this.live; a.set(keep.subarray(n * 2)); this.tileA.needsUpdate = true; this.spread(this.viewM, this.v[1], 256 - n); a.set(keep); this.tileA.needsUpdate = true; } this.v.reverse(); }
  frame(dt, most = 4) { const n = dt > 1e-4 ? Math.min(most, Math.max(1, Math.ceil(dt * this.rate - .08))) : 0; if (n) { this.dt = Math.min(dt / n, 1 / 58); this.u.uDt.value = this.dt; if ((this.frames = (this.frames || 0) + 1) % 8 === 0) this.survey(); this.pick(); // the same few equal steps every frame, so no frame does twice the work of the next
      const g = this.gifts.splice(0, 8); this.u.uGiven.value = g.length; g.forEach((q, i) => this.u.uGive.value[i].set(q[0], q[1], q[2], q[3] / (n * this.dt))); this.step(n); this.u.uGiven.value = 0; this.look(n * this.dt); } this.ripple(); return n; }
  get tE() { return this.v[0].textures[0]; } get tF() { return this.v[0].textures[1]; } get tV() { return this.v[0].textures[2]; }
  // depth and speed at a few places, read back a frame or two late so nothing waits
  probe(list) { list.forEach((p, i) => this.u.uProbe.value[i].set(p[0], p[1])); if (this.busy) return; this.busy = true; this.u.tS.value = this.s[0].texture; this.draw(this.probeM, this.probeT); this.R.readRenderTargetPixelsAsync(this.probeT, 0, 0, NP, 1, this.probeB).then(() => { this.probes.set(this.probeB); this.reads++; this.busy = false; }, () => { this.busy = false; }); }

  scan(x, z) { if (this.nearBusy) return; const m = this.nearN, c = v => Math.min(this.n - m, Math.max(0, Math.round((v / this.dx + this.n / 2) - m / 2))), i = c(x), j = c(z); this.nearBusy = true; this.u.uAt.value.set(i, j); this.u.tS.value = this.s[0].texture; this.draw(this.nearM, this.nearT); this.R.readRenderTargetPixelsAsync(this.nearT, 0, 0, m, m, this.nearB).then(() => { [this.nearA, this.nearB] = [this.nearB, this.nearA]; this.nearAt = [i, j]; this.nearOK = true; this.nearBusy = false; }, () => { this.nearBusy = false; }); }
  // depth h, current x z and surface height y at a place, or null where it has not been read
  near(x, z, soon) { if (!this.nearOK) return null; const m = this.nearN, u = x / this.dx + this.n / 2 - .5 - this.nearAt[0], v = z / this.dx + this.n / 2 - .5 - this.nearAt[1], i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > m - 2 || j > m - 2) return null; const a = this.nearA, f = u - i, g = v - j; let h = 0, cx = 0, cz = 0, y = 0, q = 0; for (let k = 0; k < 4; k++) { const e = ((j + (k >> 1)) * m + i + (k & 1)) * 4, w = (k & 1 ? f : 1 - f) * (k >> 1 ? g : 1 - g); if (a[e] < .004) continue; h += a[e] * w; cx += a[e + 1] * w; cz += a[e + 2] * w; y += a[e + 3] * w; q += w; } return q > .01 ? { h, x: cx / q, z: cz / q, y: y / q + this.chop(x, z, soon) * this.open(x, z) * ease((h - .15) / 1.45) } : { h: 0, x: 0, z: 0, y: -99 }; }
  // the wind's own waves, too fine for the simulation, just as the surface is drawn with them: what you see is what carries you.
  // 'soon' asks how it will stand in so many seconds, when you are there
  chop(x, z, soon) { const g = this.tiles[0], k = 2 * Math.PI / g.L; let y = 0; for (const w of g.w) y += w.a * Math.sin(k * (w.x * x + w.z * z) - w.w * (this.t + (soon || 0)) - w.p); return y * 2.2 * this.gust() * (soon !== undefined ? .35 : .35 + .65 * ease((Math.hypot(x - this.you[0], z - this.you[1]) - 7) / 21)); }
  open(x, z) { const c = v => Math.min(1023, Math.max(0, Math.floor((v / 512 + .5) * 1024))); return this.bare ? this.bare[c(z) * 1024 + c(x)] / 255 : 0; }
  // how high the open sea stands at a place over a bed f, past the edge of the simulation
  level(x, z, f, soon) { let y = 0; for (const w of this.u.uSw.value) y += Math.sin(w.x * x + w.y * z - w.z) * w.w; const t = Math.min(1, Math.max(0, (-.3 - f) / 6.7)); y = (y * this.u.uSwell.value + this.chop(x, z, soon)) * t * t * (3 - 2 * t); const K = this.u.uWaveK.value, W = this.u.uWave.value; if (K.w > 0) { const ex = x - W.x, ez = z - W.y; let al = (ex * W.z + ez * W.w) / K.y; const la = (-ex * W.w + ez * W.z) / K.z; al *= al > 0 ? 1.35 : .8; y += K.x * Math.exp(-al * al - la * la) * Math.min(1, K.w / 8); } return y; }
  // hands water to the valley, or takes it. What cannot go in one frame waits for the next, so none is lost
  give(x, z, r, v) { const g = this.gifts.find(g => Math.sign(g[3]) === Math.sign(v) && Math.hypot(g[0] - x, g[1] - z) < .35); if (g) { g[3] += v; g[2] = Math.max(g[2], r); } else this.gifts.push([x, z, r, v]); }

  // wind ripples: two repeating patches, each a sum of real wave trains moving at their own speeds, and the light they focus on the bed
  makeRipples(phone) {
    const sz = 256, mk = (L, lo, hi, amp, spread, seed) => { let s = seed; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, w = []; while (w.length < 40) { const m = lo * (hi / lo) ** r(), a = -.35 + (r() + r() + r() - 1.5) * spread, x = Math.round(Math.sin(a) * m), z = Math.round(-Math.cos(a) * m); if (!x && !z) continue; const k = Math.hypot(x, z) * 2 * Math.PI / L; w.push({ x, z, k, w: Math.sqrt(G * k + 7.4e-5 * k ** 3), a: amp / k * (.4 + r()), p: r() * 6.283 }); } return { L, w }; };
    this.tiles = [mk(67, 2, 17, .030, 1.5, 11), mk(11.3, 2, 22, .036, 2.4, 77)].map(t => { const u = { uW: { value: t.w.map(() => new THREE.Vector4()) } }; return { ...t, u, m: quad(`precision highp float;in vec2 vUv;out vec4 o;uniform vec4 uW[40];void main(){vec3 r=vec3(0);float c=0.;for(int i=0;i<40;i++){vec4 w=uW[i];float a=6.2831853*dot(w.xy,vUv)-w.z,s=sin(a),q=cos(a);float k=length(w.xy)*6.2831853/${t.L.toFixed(1)};r+=vec3(s*w.w,q*w.w*k*normalize(w.xy));c+=s*w.w*k;}o=vec4(r,c);}`, u),
      rt: new THREE.WebGLRenderTarget(sz, sz, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: phone ? 2 : 8 }) }; });
    // one sheet a little wider than the pattern, so what the bending carries over an edge is there on the other side as well
    const n = phone ? 136 : 248, m0 = .12, p = [], x = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(-m0 + (1 + 2 * m0) * i / n, -m0 + (1 + 2 * m0) * j / n, 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; x.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x);
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: this.tiles[1].rt.texture } }, vertexShader: `uniform sampler2D t;out vec2 a,b;void main(){vec2 s=textureLod(t,position.xy,1.).yz;a=position.xy;b=a-s*.105;gl_Position=vec4(b*2.-1.,0.,1.);}`,
      fragmentShader: `precision highp float;in vec2 a,b;out vec4 o;void main(){float x=length(dFdx(a))*length(dFdy(a)),y=max(1e-9,length(cross(vec3(dFdx(b),0),vec3(dFdy(b),0))));o=vec4(min(x/y,9.)*.5);}`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.cScene = new THREE.Scene(); this.cScene.add(mesh); this.cCam = new THREE.Camera(); const cs = phone ? 256 : 512;
    this.caust = new THREE.WebGLRenderTarget(cs, cs, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); this.ripple();
  }
  ripple() { for (const t of this.tiles) { t.w.forEach((w, i) => t.u.uW.value[i].set(w.x, w.z, (w.w * this.t + w.p) % 6.2831853, w.a)); this.draw(t.m, t.rt); } const R = this.R; R.setRenderTarget(this.caust); R.setClearColor(0, 0); R.clear(); R.render(this.cScene, this.cCam); }
}
