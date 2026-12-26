// The land and the limestone. Ground is drawn as square patches that get finer toward the eye; rock pieces are placed copies
// of the carved meshes. Both share one stone, one sand and one way of getting wet.
import * as THREE from 'three';
import { common, quad } from './light.js';
import { list as rockList } from './rocks.js';
import { makeRock } from './rock.js';

// heights and the state of the water, for any shader that needs the lie of the land
export const landGLSL = `
uniform highp sampler2D tB,tFar,tE;uniform sampler2D tLN,tFN,tF,tV,tCov;
float nr(ivec2 c,int k){return texelFetch(tB,clamp(c,ivec2(0),ivec2(1023)),0)[k];}
float nearH(vec2 p,int k){vec2 q=(p+256.)*2.-.5,i=floor(q),f=q-i;ivec2 c=ivec2(i);return mix(mix(nr(c,k),nr(c+ivec2(1,0),k),f.x),mix(nr(c+ivec2(0,1),k),nr(c+ivec2(1,1),k),f.x),f.y);}
float fr(ivec2 c){return texelFetch(tFar,clamp(c,ivec2(0),ivec2(1023)),0).r;}
float farH(vec2 p){vec2 q=(p+2048.)*.25-.5,i=floor(q),f=q-i;ivec2 c=ivec2(i);float h=mix(mix(fr(c),fr(c+ivec2(1,0)),f.x),mix(fr(c+ivec2(0,1)),fr(c+ivec2(1,1)),f.x),f.y);return h;}
float inner(vec2 p){vec2 a=abs(p);return smoothstep(255.,246.,max(a.x,a.y));}
float landH(vec2 p){float k=inner(p);return k<=0.?farH(p):k>=1.?nearH(p,1):mix(farH(p),nearH(p,1),k);}
vec4 er(ivec2 c){return texelFetch(tE,clamp(c,ivec2(0),ivec2(1023)),0);}
vec4 surf(vec2 p){vec2 q=(p+256.)*2.-.5,i=floor(q),f=q-i;ivec2 c=ivec2(i);return mix(mix(er(c),er(c+ivec2(1,0)),f.x),mix(er(c+ivec2(0,1)),er(c+ivec2(1,1)),f.x),f.y);}
#define NUV(p) ((p)/512.+.5)
#define FUV(p) ((p)/4096.+.5)
const vec3 SIG=vec3(.36,.062,.043);
`;
// leaves and thin rock melt away where they come between the eye and you: 1 is there, 0 is gone
export const veilGLSL = `uniform vec4 uYou;float veil(vec3 p,float wide){if(uYou.w<=0.)return 1.;vec3 d=uYou.xyz-uEye,q=p-uEye;float L=length(d),t=dot(q,d)/(L*L);if(t>1.05)return 1.;float R=mix(1.6,uYou.w*1.6+wide,sat(t)),e=length(q-d*clamp(t,0.,1.));return max(smoothstep(R*.6,R*1.5,e),smoothstep(.93,1.05,t));}`;
// surfaces
export const stuffGLSL = `
uniform sampler2D tRel,tCau;uniform float uUnder;
vec3 rel(vec2 u,int k){float e=1./1024.;float a=texture(tRel,u)[k];return vec3(a,(vec2(texture(tRel,u+vec2(e,0))[k],texture(tRel,u+vec2(0,e))[k])-a)/e);}
float D_GGX(float nh,float a){a*=a;float d=nh*nh*(a-1.)+1.;return a/(3.14159*d*d);}
vec3 gloss(vec3 N,vec3 V,float r,float f0){vec3 H=normalize(uL+V);float nl=sat(dot(N,uL)),nh=sat(dot(N,H)),vh=sat(dot(V,H)),a=r*r;return uSun*nl*min(D_GGX(nh,a)*.25/max(.1,mix(vh*vh,1.,a)),40.)*(f0+(1.-f0)*pow(1.-vh,5.));}
// light under water: what is left of it at a depth, and the moving net the surface throws
vec3 sunk(vec3 p,float d,float sh,vec3 N,vec3 alb,float ao){float path=d/max(.35,sqrt(1.-(1.-uL.y*uL.y)/1.77));vec2 q=(p.xz+uL.xz/max(.4,uL.y)*d*.7)/6.7;float c=textureLod(tCau,q,max(.3+d*.3,log2(max(1.,distance(p,uEye)*.14))+.6)).r*1.04;c=mix(1.,c,smoothstep(.03,.5,d)*exp(-d*.10)*sat(uL.y*3.)*(1.-.7*uNight));
 return alb*(uSun*.3183*sat(dot(N,uL)*.8+.2)*sh*c*exp(-SIG*path)*.93+amb(vec3(N.x,max(N.y,.3),N.z))*ao*exp(-SIG*d*1.25)+vec3(.012,.05,.055)*uSun.g*.3*sat(uL.y)*(1.-exp(-d*.4))*exp(-SIG*d));}
// living things keep more of their colour than the water would leave them. Near you it shows; far off all goes blue as it should
vec3 vivid(float d,vec3 p){float D=distance(p,uEye);return exp(vec3(.33,.026,.004)*min(d,14.)*1.25+(uUnder>.5?vec3(1,.12,.0)*min(.15*D,2.4):vec3(.10*min(d,8.),0,0)))*mix(1.,1.25,exp(-D/20.));}
struct Stone{vec3 c;vec3 n;float r;};
Stone stone(vec3 p,vec3 N,float cav,float ao,float wetline){ // pale limestone: grey skin, ochre where it has run, dark where water seeps
 vec3 w=pow(abs(N),vec3(5));w/=w.x+w.y+w.z;float s=1./6.5;vec3 a=rel(p.zy*s,0),b=rel(p.xz*s,0),c=rel(p.xy*s,0);vec3 a2=rel(p.zy*s*4.3+.3,0),c2=rel(p.xy*s*4.3+.3,0),b2=rel(p.xz*s*4.3+.3,0);
 float h=a.x*w.x+b.x*w.y+c.x*w.z,h2=a2.x*w.x+b2.x*w.y+c2.x*w.z;vec3 g=vec3(0,a.z,a.y)*w.x+vec3(b.y,0,b.z)*w.y+vec3(c.y,c.z,0)*w.z;vec3 g2=vec3(0,a2.z,a2.y)*w.x+vec3(b2.y,0,b2.z)*w.y+vec3(c2.y,c2.z,0)*w.z;
 float D=length(p-uEye),fine=exp(-D/60.);vec3 G=g*.055+g2*.02*fine;vec3 n=normalize(N-(G-N*dot(G,N)));
 vec2 st=vec2(p.x+p.z*.7,p.z-p.x*.6);float run=fbm(vec2(st.x*.55,p.y*.045))*.6+fbm(vec2(st.y*1.7,p.y*.09+3.))*.4,big=fbm(p.xz*.045+p.y*.05);
 vec3 col=mix(vec3(.235,.225,.200),vec3(.50,.475,.415),smoothstep(.25,.75,h*.55+big*.55));col=mix(col,vec3(.46,.31,.165),smoothstep(.54,.74,run)*.60*(1.-w.y));float seep=smoothstep(.47,.33,run)*(1.-w.y);col=mix(col,vec3(.062,.064,.060),seep*.78);
 col*=.62+.55*cav;col*=.80+.4*h2;float top=smoothstep(.30,.70,N.y+.35*(h-.5)+.25*(big-.5));vec3 moss=mix(vec3(.050,.085,.018),vec3(.12,.15,.035),h2*big*1.7);col=mix(col,moss,top*.88*smoothstep(2.,5.,wetline));
 col=mix(col,moss*.7,smoothstep(.55,.35,ao)*.5*smoothstep(2.,6.,wetline)*smoothstep(.45,.6,big));
 float tide=smoothstep(1.35,.5,wetline+.7*(h-.5));col=mix(col,vec3(.040,.042,.034)+.05*h2,tide*.85);col=mix(col,vec3(.55,.52,.44)*(.6+.6*h2),smoothstep(.5,.0,abs(wetline-1.7-.5*h))*.35);
 float rw=uWet*(.35+.65*sat(N.y*.8+.45))*smoothstep(.0,1.5,wetline);col*=1.-.42*rw;return Stone(col,n,mix(.72,.34,max(max(tide,seep*.5),rw*.9)));}
`;

// below the waterline big rocks are grown over with coral and weed. And where you have climbed the stone stays wet
const LIVING = `{float low=smoothstep(-.7,-2.4,vP.y);if(low>0.){vec3 w=pow(abs(N),vec3(3));w/=w.x+w.y+w.z;
 #define V3(f,o) (vn(vP.zy*f+o)*w.x+vn(vP.xz*f+o+7.)*w.y+vn(vP.xy*f+o+3.)*w.z)
 float n0=V3(.33,1.),n1=V3(.9,5.),n2=V3(2.7,9.),n3=V3(9.,2.),n4=V3(26.,4.),m=n1*.55+n2*.3+n3*.15;vec3 g=mix(vec3(.30,.26,.17),vec3(.46,.38,.24),n2);
 g=mix(g,vec3(.13,.21,.09),smoothstep(.50,.30,m+.25*(n0-.5))*.9);g=mix(g,mix(vec3(.52,.16,.22),vec3(.66,.32,.34),n4),smoothstep(.55,.63,m+.3*(n0-.5)));g=mix(g,mix(vec3(.62,.36,.08),vec3(.80,.56,.18),n4),smoothstep(.60,.66,n1*.5+n3*.25+n0*.25));g=mix(g,mix(vec3(.34,.20,.46),vec3(.56,.40,.66),n4),smoothstep(.70,.75,n2*.6+(1.-n0)*.4));
 g*=(.30+.55*n3+.55*n4)*(.55+.65*vA.y);s.c=mix(s.c,g,low*(.80+.2*n3));alive=low;}
 if(distance(vP,uYou.xyz)<34.){float w=0.;for(int i=0;i<14;i++){vec3 e=vP-uSlick[i].xyz;w=max(w,uSlick[i].w*(1.-smoothstep(.35,1.05,length(e)+.35*vn(vP.xz*3.+vP.y*3.)-.17)));}s.c*=1.-.55*w;s.r=mix(s.r,.16,w);wetness=w;}}`;
const vsPatch = `${common}${landGLSL}
in vec4 aP;out vec3 vP;uniform float uLift;
vec2 place(){float s=aP.z/32.;vec2 g=position.xy*32.;vec2 w=aP.xy+g*s;float d=distance(vec3(w.x,max(0.,uEye.y-landH(w))*.7,w.y),vec3(uEye.x,0,uEye.z));float k=smoothstep(.72,.96,d/aP.w);vec2 o=fract(g*.5)*2.;return w-o*s*k;}`;

export function patches(phone) { // which squares to draw, finest near the eye
  const g = new THREE.InstancedBufferGeometry(), M = 32, p = [], x = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) p.push(i / M, j / M, 0); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i; (i + j) & 1 ? x.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2) : x.push(a, a + M + 1, a + M + 2, a, a + M + 2, a + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x); const max = 900, a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', a); g.instanceCount = 0;
  const box = new THREE.Box3(), R0 = phone ? 34 : 52;
  g.pick = (eye, fr, range, skip) => { let n = 0; const top = 7; const go = (X, Z, l) => { const s = 16 * 2 ** l, [lo, hi] = range(X, Z, s); if (skip && skip(X, Z, s, lo)) return; box.min.set(X, lo, Z); box.max.set(X + s, hi, Z + s); if (!fr.intersectsBox(box)) return;
      const dx = Math.max(X - eye.x, 0, eye.x - X - s), dz = Math.max(Z - eye.z, 0, eye.z - Z - s), dy = Math.max(0, eye.y - hi) * .7, d = Math.hypot(dx, dy, dz); if (l && d < R0 * 2 ** (l - 1)) { const h = s / 2; go(X, Z, l - 1); go(X + h, Z, l - 1); go(X, Z + h, l - 1); go(X + h, Z + h, l - 1); } else if (n < max) { a.array.set([X, Z, s, R0 * 2 ** l + (l === top ? 1e6 : 0)], n * 4); n++; } };
    for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) go(i * 2048, j * 2048, top); a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; g.instanceCount = n; return n; };
  return g;
}

export async function unpack(list, data) { const z = Uint8Array.from(atob(data), c => c.charCodeAt(0)); return new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); }

export function makeGround({ R, draw, U, info, ground, solid, low, far, water, tex, scene, shadow, phone }) {
  const n = info.n, FT = THREE.FloatType, ft = a => { const t = new THREE.DataTexture(a, 1024, 1024, THREE.RedFormat, FT); t.needsUpdate = true; return t; };
  const bed = water.bed.image.data; for (let k = 0; k < n * n; k++) bed[k * 4 + 1] = ground[k]; water.bed.needsUpdate = true;
  Object.assign(U, { tB: { value: water.bed }, tFar: { value: ft(far) }, tE: { value: null }, tF: { value: null }, tV: { value: null }, tCov: { value: tex.cover }, tRel: { value: tex.relief }, tCau: { value: water.caust.texture }, tLN: { value: null }, tFN: { value: null } });
  // slope and openness to the sky, worked out once
  const mk = () => new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: phone ? 2 : 8 });
  const nm = (h, dx, reach) => quad(`precision highp float;precision highp sampler2D;uniform sampler2D tB,tFar;in vec2 vUv;out vec4 o;float H(ivec2 c,int k){c=clamp(c,ivec2(0),ivec2(1023));return ${h};}
   void main(){ivec2 c=ivec2(gl_FragCoord.xy);float h=H(c,1),d=${dx.toFixed(1)};vec2 g=vec2(H(c+ivec2(1,0),1)-H(c-ivec2(1,0),1),H(c+ivec2(0,1),1)-H(c-ivec2(0,1),1))/(2.*d);float a=0.;for(int i=0;i<16;i++){float t=float(i)*.3927+.2;float m=0.;for(int j=1;j<9;j++){float r=pow(float(j)/8.,1.8)*${reach.toFixed(1)}+1.;m=max(m,(H(c+ivec2(round(vec2(cos(t),sin(t))*r)),0)-h)/(r*d));}a+=1.-m/sqrt(1.+m*m);}o=vec4(g,a/16.,h);}`, U);
  const LN = mk(), FN = mk(); draw(nm('texelFetch(tB,c,0)[k]', .5, 70), LN); draw(nm('texelFetch(tFar,c,0).r', 4, 40), FN); U.tLN.value = LN.texture; U.tFN.value = FN.texture;

  const land = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, vertexShader: `${vsPatch}
   void main(){vec2 w=place();vP=vec3(w.x,landH(w),w.y);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`,
    fragmentShader: `${common}${landGLSL}${stuffGLSL}
   in vec3 vP;out vec4 o;
   void main(){vec3 p=vP;float k=inner(p.xz),D=length(p-uEye);vec4 a=texture(tLN,NUV(p.xz)),b=texture(tFN,FUV(p.xz));vec4 t=mix(b,a,k);vec2 g=t.xy;float ao=t.z;vec4 cov=k>0.?texture(tCov,NUV(p.xz))*k:vec4(0);vec4 F=k>0.?texture(tF,NUV(p.xz)):vec4(0);
    if(k<1.){float land=smoothstep(4.,9.,p.y);cov.g=mix(max(cov.g,land*smoothstep(1.9,1.2,length(g))),cov.g,k);F.y=mix(smoothstep(.6,.0,p.y),F.y,k);F.z=mix(max(0.,-p.y),F.z,k);}
    float slope=length(g),fine=exp(-D/45.);vec3 N=normalize(vec3(-g.x,1,-g.y));float big=fbm(p.xz*.07),mid=fbm(p.xz*.5);
    F.y=min(F.y,1.);if(uWet>0.)F.y=max(F.y,uWet*(.50+.5*smoothstep(.62,.38,vn(p.xz*.55)*.7+vn(p.xz*2.1)*.3+slope*.4)));float wetF=F.y;float sandy=smoothstep(3.1,1.3,p.y+1.6*(big-.5))*(1.-cov.r),rocky=smoothstep(.80,1.25,slope+.5*(big-.5))*(1.-cov.r*.6),trav=max(cov.r,smoothstep(.02,.25,F.z)*smoothstep(1.8,2.6,p.y)*.85);
    // only what will be seen here is worked out: sand, the forest floor, the terraces' stone
    float seabed=smoothstep(.6,.9,F.z);vec3 rr=trav>.004||seabed>0.?rel(p.xz/3.1,0):vec3(0),sand=vec3(0),soil=vec3(0),tr=vec3(0);vec2 dS=vec2(0),dL=vec2(0),dT=vec2(0);
    if(sandy*(1.-trav)>.004){vec3 rs=rel(p.xz/3.7,1);dS=rs.yz*.012;if(fine>.03)dS+=rel(p.zx/1.13+.4,1).yz*.0022*fine;sand=mix(vec3(.62,.525,.385),vec3(.76,.69,.555),smoothstep(-.6,1.,p.y)*.6+.4*mid)*(.84+.28*rs.x);}
    // forest floor: fallen leaves over dark earth, with moss where it stays damp
    if((1.-sandy)*(1.-trav)>.004){vec3 rl=rel(p.xz/2.6,2),rl2=rel(p.zx/1.55+.37,2);dL=(rl.yz*.55+rl2.yz*.45)*.0042*fine;float lf=mix(rl.x,rl2.x,smoothstep(.42,.58,vn(p.xz*2.3)));vec3 litter=mix(vec3(.060,.041,.024),vec3(.205,.135,.072),smoothstep(.1,.75,lf));litter=mix(litter,vec3(.235,.165,.080),smoothstep(.70,.92,lf)*.75);litter=mix(litter,vec3(.115,.120,.040),smoothstep(.50,.56,lf)*smoothstep(.64,.58,lf)*.7);
     vec3 moss=mix(vec3(.040,.060,.016),vec3(.115,.138,.040),lf*.5+.5*vn(p.xz*7.));soil=mix(litter,moss,smoothstep(.44,.62,big+.30*(mid-.5)+.12*(lf-.5))*.85);soil=mix(soil,vec3(.17,.135,.088)*(.7+.5*lf),smoothstep(.45,.12,cov.g+.3*(mid-.5))*.55);}
    if(trav>.004){dT=rr.yz*.020;if(fine>.03)dT+=rel(p.zx/.9,0).yz*.0035*fine;tr=mix(vec3(.50,.43,.31),vec3(.68,.62,.50),rr.x*.5+.5*mid);tr=mix(tr,vec3(.44,.33,.18),smoothstep(.52,.75,fbm(p.xz*vec2(.9,.35)+p.y))*.45);tr=mix(tr,vec3(.15,.19,.06),smoothstep(.42,.66,big+.3*(rr.x-.5))*.62*smoothstep(1.4,.3,slope)*(1.-.6*wetF));}
    vec3 c=mix(soil,sand,sandy);c=mix(c,tr,trav);vec2 dn=mix(mix(dL,dS,sandy),dT,trav);
    vec3 n=normalize(N-vec3(dn.x,0,dn.y)*exp(-D/90.)*(1.-.6*smoothstep(0.,.15,F.z)));float rough=.8;
    if(rocky>.01){Stone s=stone(p,N,.55,ao,max(p.y,1.)+(k>0.?1.:0.));vec3 q=k>.5?s.c:mix(s.c,vec3(.030,.052,.012)*(.6+.9*fbm(p.xz*.12)),.82-.5*smoothstep(1.7,2.6,slope));c=mix(c,q,rocky);n=normalize(mix(n,s.n,rocky));rough=mix(rough,s.r,rocky);}
    float d=F.z,grass=smoothstep(.9,2.2,d)*(1.-trav)*smoothstep(-15.,-9.,p.y);if(grass>.004){grass*=smoothstep(.53,.66,fbm(p.xz/13.+4.)+.14*(mid-.5));vec3 weed=mix(vec3(.055,.085,.050),vec3(.16,.13,.075),smoothstep(.4,.7,mid+.3*(rr.x-.5)))*(.5+rr.x);c=mix(c,weed,grass*.88);n=normalize(n-vec3(rr.y,0,rr.z)*.08*grass);}
    c=mix(c,c*vec3(.70,.86,.80)+vec3(0,.01,.006),trav*smoothstep(.1,.7,d));
    if(cov.g>.3&&D>60.){float cn=fbm(p.xz*.16)*.6+fbm(p.xz*.42)*.4;c=mix(c,mix(vec3(.018,.034,.008),vec3(.085,.12,.026),smoothstep(.3,.75,cn)),smoothstep(60.,170.,D)*cov.g*smoothstep(1.8,1.1,slope));}
    float sh=shade(p,N,ign(gl_FragCoord.xy));if(k<1.)sh*=mix(smoothstep(-.12,.35,dot(N,uL)),1.,k);
    vec3 V=normalize(uEye-p),L;float wet=F.y*(1.-.5*rocky);
    if(d>.012){L=sunk(p,d,sh,n,c*mix(1.,.72,min(1.,d*4.)),ao);}
    else{float w=wet*mix(.62,.35,trav);c*=mix(vec3(1),vec3(.52,.50,.47),wet*mix(1.,.6,trav));L=c*(uSun*.3183*sat(dot(n,uL))*sh+amb(n)*ao);float r=mix(rough,.28,w);L+=gloss(n,V,max(r,.2),.03)*sh*mix(.35,1.,w);if(w>.02){vec3 Rf=reflect(-V,normalize(mix(n,N,.7)));float f=.02+.75*pow(1.-sat(dot(N,V)),5.);L+=skyAt(Rf,5.)*f*w*ao*smoothstep(-.1,.2,Rf.y);}}
    o=vec4(air(L,p),1);}` });
  const gGeo = patches(phone), mesh = new THREE.Mesh(gGeo, land); mesh.frustumCulled = false; mesh.renderOrder = 5; /* last, so nothing hidden behind trees and rocks is painted */ scene.add(mesh);
  // the ground as the sun sees it
  const sg = (() => { const M = 256, p = [], x = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) p.push(i / M - .5, j / M - .5, 0); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i; x.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x); return g; })();
  shadow.forEach((s, i) => { const m = new THREE.Mesh(sg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uAt: i ? { value: new THREE.Vector3(0, 0, 512) } : U.uNearAt }, side: THREE.DoubleSide, vertexShader: `precision highp float;precision highp sampler2D;uniform vec3 uAt;${landGLSL}void main(){vec2 w=uAt.xy+position.xy*uAt.z;gl_Position=projectionMatrix*viewMatrix*vec4(w.x,landH(w)-(uAt.z>300.?.6:.16),w.y,1);}`, fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1);}` })); m.frustumCulled = false; s.add(m); });

  const cell = 64, cn = 512 / 16, lo = new Float32Array(cn * cn).fill(1e9), hi = new Float32Array(cn * cn).fill(-1e9); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j >> 5) * cn + (i >> 5), h = ground[j * n + i]; if (h < lo[k]) lo[k] = h; if (h > hi[k]) hi[k] = h; }
  const fl = new Float32Array(64 * 64).fill(1e9), fh = new Float32Array(64 * 64).fill(-1e9); for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) { const k = (j >> 4) * 64 + (i >> 4), h = far[j * 1024 + i]; if (h < fl[k]) fl[k] = h; if (h > fh[k]) fh[k] = h; }
  const range = (X, Z, s) => { let a = 1e9, b = -1e9; const scan = (L, H, m, c, o) => { const c0 = v => Math.min(m - 1, Math.max(0, Math.floor((v + o) / c))); for (let j = c0(Z - 4); j <= c0(Z + s + 3); j++) for (let i = c0(X - 4); i <= c0(X + s + 3); i++) { a = Math.min(a, L[j * m + i]); b = Math.max(b, H[j * m + i]); } }; const inn = X >= -256 && Z >= -256 && X + s <= 256 && Z + s <= 256; if (inn) scan(lo, hi, cn, 16, 256); else scan(fl, fh, 64, 64, 2048); return [a - 2, b + 2]; };

  // ---- rock
  const at = (x, z) => { const u = (x + 256) * 2 - .5, v = (z + 256) * 2 - .5, i = Math.max(0, Math.min(n - 2, Math.floor(u))), j = Math.max(0, Math.min(n - 2, Math.floor(v))), a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j)), g = (I, J) => solid[J * n + I]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  // the same for feet: only what lies loose on the ground is in it, the big rocks are felt by their true shape (rock.js). It goes on past the valley's edge
  const wide = (x, z) => { const u = (x + 2048) / 4 - .5, v = (z + 2048) / 4 - .5, i = Math.max(0, Math.min(1022, Math.floor(u))), j = Math.max(0, Math.min(1022, Math.floor(v))), a = u - i, b = v - j, k = j * 1024 + i; return (far[k] * (1 - a) + far[k + 1] * a) * (1 - b) + (far[k + 1024] * (1 - a) + far[k + 1025] * a) * b; };
  const inner = (x, z) => { const t = Math.min(1, Math.max(0, (255 - Math.max(Math.abs(x), Math.abs(z))) / 9)); return t * t * (3 - 2 * t); };
  const feet = (x, z) => { const q = inner(x, z); if (q <= 0) return wide(x, z); const u = (x + 256) * 2 - .5, v = (z + 256) * 2 - .5, i = Math.max(0, Math.min(n - 2, Math.floor(u))), j = Math.max(0, Math.min(n - 2, Math.floor(v))), a = u - i, b = v - j, g = k => low[k] === 255 ? solid[k] : ground[k] + low[k] * .02, k = j * n + i, h = (g(k) * (1 - a) + g(k + 1) * a) * (1 - b) + (g(k + n) * (1 - a) + g(k + n + 1) * a) * b; return q < 1 ? h * q + wide(x, z) * (1 - q) : h; };
  let rock = null; const kinds = {}, spots = info.rocks.map(r => ({ k: r[0], x: r[1], y: r[2], z: r[3], a: r[4], s: r[5], sy: r[6], dam: r[7], tx: r[8] ? .5 + r[8] : 0 }))   // a tilt above 1.5 is no tilt: it says how far to draw the foot of a sea rock down to the bed
 ;
  const rockVS = `in vec4 aA,aB;in vec4 aNA;in float aC;uniform vec4 uQ;vec3 rP,rN;void rock(){vec3 q=position*uQ.w+uQ.xyz;float c=cos(aA.w),s=sin(aA.w);vec3 S=vec3(aB.x,aB.y,aB.x);if(aB.z>1.49&&q.y<0.)S.y*=aB.z-.5;vec3 v=q*S,m=aNA.xyz/S;v=vec3(v.x*c+v.z*s,v.y,-v.x*s+v.z*c);m=vec3(m.x*c+m.z*s,m.y,-m.x*s+m.z*c);
   // stones that have rolled are tipped as well as turned
   if(aB.z<1.49&&dot(aB.zw,aB.zw)>1e-6){vec3 q=vec3(aB.z,0,aB.w);float w=sqrt(max(0.,1.-dot(q,q)));v+=2.*cross(q,cross(q,v)+w*v);m+=2.*cross(q,cross(q,m)+w*m);}rP=aA.xyz+v;rN=normalize(m);}`;
  const build = buf => { rock = makeRock({ spots, list: rockList, buf, far: phone ? 50 : 70 }); for (const e of rockList) { const inst = spots.filter(s => s.k === e.k); if (!inst.length) continue; const small = e.k === 'boulder' || e.k === 'slab';
      // the corners a loose piece rolls on: the furthest point of its mesh in each of a few dozen directions
      const hull = () => { const l = e.l[e.l.length - 1], q = new Uint16Array(buf, l.p, l.n * 3), out = new Set(); for (let i = 0; i < 40; i++) { const y = 1 - (i + .5) / 20, a = i * 2.39996, h = Math.sqrt(1 - y * y), d = [Math.cos(a) * h, y, Math.sin(a) * h]; let b = 0, m = -1e9; for (let k = 0; k < l.n; k++) { const v = (q[k * 3] * l.s + l.o[0]) * d[0] + (q[k * 3 + 1] * l.s + l.o[1]) * d[1] + (q[k * 3 + 2] * l.s + l.o[2]) * d[2]; if (v > m) { m = v; b = k; } } out.add(b); } return [...out].map(k => [0, 1, 2].map(i => q[k * 3 + i] * l.s + l.o[i])); };
      kinds[e.k] = { inst, small, hull }; kinds[e.k].lod = e.l.map((l, li) => { const g = new THREE.InstancedBufferGeometry(), I = (T, o, c) => new T(buf, o, c); g.setAttribute('position', new THREE.BufferAttribute(I(Uint16Array, l.p, l.n * 3), 3)); g.setAttribute('aNA', new THREE.BufferAttribute(I(Int8Array, l.a, l.n * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(I(Uint8Array, l.c, l.n), 1, true)); g.setIndex(new THREE.BufferAttribute(l.w ? I(Uint32Array, l.i, l.t * 3) : I(Uint16Array, l.i, l.t * 3), 1));
        const A = new THREE.InstancedBufferAttribute(new Float32Array(inst.length * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(inst.length * 4), 4); g.setAttribute('aA', A); g.setAttribute('aB', B); g.instanceCount = 0; const uQ = { value: new THREE.Vector4(...l.o, l.s) };
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, uQ }, vertexShader: `${common}${rockVS}out vec3 vP,vN;out vec2 vA;out float vL;void main(){rock();vP=rP;vN=rN;vA=vec2(max(0.,aNA.w),aC);vL=${small ? '9.' : 'rP.y'};gl_Position=projectionMatrix*viewMatrix*vec4(rP,1);}`, fragmentShader: `${common}${landGLSL}${stuffGLSL}in vec3 vP,vN;in vec2 vA;in float vL;out vec4 o;uniform vec4 uSlick[14];${veilGLSL}
          void main(){${e.k === 'ring' ? 'if(ign(gl_FragCoord.xy)>=.12+.9*veil(vP,1.2))discard;' : ''}vec3 N=normalize(vN);float wetness=0.,k=inner(vP.xz);vec4 F=k>0.?texture(tF,NUV(vP.xz)):vec4(0);F.y=min(F.y,1.);float eta=k>.5?surf(vP.xz).x:0.;float ao=vA.x*vA.x*.35+vA.x*.65;Stone s=stone(vP,N,vA.y,ao,vL);if(${small ? 'true' : 'false'}){s.c*=.82;}
           float d=max(0.,(k>.5?eta:0.)-vP.y);float near=smoothstep(1.1,.0,vP.y-eta-.35*fbm(vP.xz*.8))*step(.03,F.z);if(${small ? 'true' : 'false'}){s.c*=mix(1.,.45,near);s.r=mix(s.r,.3,near);}
           float alive=0.;${small ? '' : LIVING}float sh=shade(vP,N,ign(gl_FragCoord.xy));vec3 V=normalize(uEye-vP),L;if(d>.02&&(F.z>.03||k<1.)&&(vP.y<20.?d<30.:d<F.z+.4)){L=sunk(vP,d,sh,s.n,s.c,ao);if(alive>0.)L*=mix(vec3(1),vivid(d,vP),alive*.8);}else{L=s.c*(uSun*.3183*sat(dot(s.n,uL))*sh+amb(s.n)*ao);L+=s.c*uSun*.02*sat(-N.y*.6+.4)*ao*sat(uL.y);L+=gloss(s.n,V,s.r,.035)*sh*.6;if(wetness>.01){vec3 rd=reflect(-V,normalize(mix(s.n,N,.6)));L+=skyAt(vec3(rd.x,abs(rd.y),rd.z),3.)*(.03+.6*pow(1.-sat(dot(N,V)),4.))*wetness*ao;}}
           o=vec4(air(L,vP),1);}` })); m.frustumCulled = false; scene.add(m);
        const sm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uQ }, side: THREE.DoubleSide, vertexShader: `${rockVS}void main(){rock();gl_Position=projectionMatrix*viewMatrix*vec4(rP-rN*.12,1);}`, fragmentShader: `precision highp float;out vec4 o;void main(){o=vec4(1);}` });
        // shadows always use the middle mesh, every piece in the valley
        if (li === 1) { const sg = g.clone(); const a2 = new THREE.InstancedBufferAttribute(new Float32Array(inst.length * 4), 4), b2 = a2.clone(); let c = 0; for (const s of inst) if (Math.abs(s.x) < 330 && Math.abs(s.z) < 330) { a2.setXYZW(c, s.x, s.y, s.z, s.a); b2.setXYZW(c, s.s, s.sy, s.tx || 0, s.tz || 0); c++; } sg.setAttribute('aA', a2); sg.setAttribute('aB', b2); sg.instanceCount = c; kinds[e.k].sh = [a2, b2]; const ng = g.clone(), a3 = a2.clone().setUsage(THREE.DynamicDrawUsage), b3 = b2.clone().setUsage(THREE.DynamicDrawUsage); ng.setAttribute('aA', a3); ng.setAttribute('aB', b3); ng.instanceCount = 0; kinds[e.k].by = { g: ng, A: a3, B: b3 }; [ng, sg].forEach((q, i) => { const w = new THREE.Mesh(q, sm); w.frustumCulled = false; shadow[i].add(w); }); }
        return { g, A, B }; }); } };
  const ball = new THREE.Sphere();
  // the picture of slopes is made once; call this after the ground itself has been changed
  const redo = () => draw(nm('texelFetch(tB,c,0)[k]', .5, 70), LN);
  // pieces that move: change the spot, then call this
  const sync = k => { const { inst, sh } = kinds[k]; let c = 0; for (const s of inst) if (Math.abs(s.x) < 330 && Math.abs(s.z) < 330) { sh[0].setXYZW(c, s.x, s.y, s.z, s.a); sh[1].setXYZW(c, s.s, s.sy, s.tx || 0, s.tz || 0); c++; } sh[0].needsUpdate = sh[1].needsUpdate = true; };
  return { redo, sync, spots, hull: k => kinds[k].hull(), patches: gGeo, range, at, feet, inner, get rock() { return rock; }, land, build, landVS: vsPatch,
    aim(eye, fr) { gGeo.pick(eye, fr, range); for (const k in kinds) { const { inst, lod, small, by } = kinds[k], c = lod.map(() => 0); let m = 0; for (const s of inst) { const D = Math.hypot(s.x - eye.x, s.z - eye.z, k === 'fall' ? 60 : 0), sc = Math.max(s.s, s.sy); if (k === 'fall' || Math.hypot(s.x - eye.x, s.z - eye.z) < (small ? 75 : 175)) { by.A.setXYZW(m, s.x, s.y, s.z, s.a); by.B.setXYZW(m, s.s, s.sy, s.tx || 0, s.tz || 0); m++; } ball.center.set(s.x, k === 'fall' ? 50 : s.y + (small ? 0 : 28 * s.sy), s.z); if (k === 'fall') { ball.center.z = -186; } ball.radius = (small ? 1.6 : k === 'fall' ? 95 : 62) * sc; if (!fr.intersectsSphere(ball) || (small && D > 260 * sc)) continue;
          const l = small ? (D < 18 * sc ? 0 : D < 60 * sc ? 1 : 2) : D < (phone ? 70 : 130) * sc ? 0 : D < (phone ? 260 : 420) * sc ? 1 : 2, L = lod[l], i = c[l]++; L.A.setXYZW(i, s.x, s.y, s.z, s.a); L.B.setXYZW(i, s.s, s.sy, s.tx || 0, s.tz || 0); } by.g.instanceCount = m; by.A.needsUpdate = by.B.needsUpdate = true; lod.forEach((L, i) => { L.g.instanceCount = c[i]; L.A.needsUpdate = L.B.needsUpdate = true; }); } } };
}
