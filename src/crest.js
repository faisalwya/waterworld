// The wave you become. Under it runs the real one, water heaped up by the simulation; this is a finely divided piece of the same
// surface laid over that place, so it can do what a grid of depths cannot: rise to an edge, lean forward and curl over
import * as THREE from 'three';
import { lullGLSL } from './stir.js';
export const crestU = { uCrA: { value: new THREE.Vector4(0, 0, 0, 1) }, uCrB: { value: new THREE.Vector4(0, 3, 4, 0) }, uCrC: { value: new THREE.Vector4(0, 0, 0, 0) }, uCrD: { value: new THREE.Vector2() }, uCore: { value: [...Array(7)].map(() => new THREE.Vector4()) } };
// A: where its middle is and which way it goes. B: height of the edge, how far it reaches back, how wide, how far it has broken.
// D: how much higher the outer shoulder stands in a turn. C: size, 1 a big one, 2 a giant; distance gone, on, which end is the far one. uCore: the light inside and its tail, w how strong
export const crestGLSL = `uniform vec4 uCrA,uCrB,uCrC,uCore[7];uniform vec2 uCrD;
#define CBACK (5.+12.*uCrC.x)
#define CFRONT (4.+9.*uCrC.x)
#define CWIDE (uCrB.z*1.7+2.)
vec2 crestAt(vec2 w){vec2 e=w-uCrA.xy;return vec2(dot(e,uCrA.zw),dot(e,vec2(-uCrA.w,uCrA.z)));}
`;
// The face, from the edge down to the water in front, in heights of the wave: how far forward, how far up. First while it only
// stands up, then with the lip thrown over and a hollow under it. The lip is thinnest at the fourth point
const OPEN = [[0, 1], [.10, .97], [.20, .90], [.30, .78], [.40, .64], [.50, .48], [.65, .28], [.95, .08], [1.6, 0]], OVER = [[0, 1], [.42, 1.03], [1.02, .90], [1.50, .50], [1.18, .70], [.56, .76], [.16, .42], [.50, .08], [1.6, 0]];
export function makeCrest({ surface, swellGLSL, humpGLSL, common, landGLSL, over, U, phone }) {
  const B = phone ? 12 : 22, F = phone ? 30 : 64, A = B + F, C = phone ? 64 : 170, p = [], x = []; for (let j = 0; j <= A; j++) for (let i = 0; i <= C; i++) p.push(i / C * 2 - 1, j < B ? j / B - 1 : (j - B) / F, 0); for (let j = 0; j < A; j++) for (let i = 0; i < C; i++) { const k = j * (C + 1) + i; x.push(k, k + 1, k + C + 2, k, k + C + 2, k + C + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x); const list = a => a.map(q => `vec2(${q})`).join(',');
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, side: THREE.DoubleSide, defines: { WAVE: 1 }, vertexShader: `${common}${landGLSL}${swellGLSL}${humpGLSL}${crestGLSL}uniform vec4 uYou;${lullGLSL}uniform sampler2D tA,tC;uniform float uWind;out vec3 vP,vN;out float vK;out vec4 vC,vD;
   vec4 lvl(vec2 w,out float o){float k=inner(w);vec4 e=k>0.?surf(w):vec4(0);o=textureLod(tCov,NUV(w),0.).b*smoothstep(.15,1.6,e.y);if(k<1.){float f=farH(w),s=smoothstep(-.3,-7.,f);e=mix(vec4(swell(w).x*s+hump(w),max(0.,-f),f,0),e,k);o=mix(s,o,k);}return e;}
   const vec2 OP[9]=vec2[9](${list(OPEN)}),OV[9]=vec2[9](${list(OVER)});
   vec2 pt(int i,float c){i=clamp(i,0,8);return mix(OP[i],OV[i],c);}
   vec3 put(vec2 g,out vec4 c,out vec4 d){vec2 n=vec2(-uCrA.w,uCrA.z);float la=g.x*(.55+.45*abs(g.x))*CWIDE,W=uCrB.z,s=la/W;
     float r=vn(vec2(la*.45,uCrC.y*.10))*.75+vn(vec2(la*1.3+7.,uCrC.y*.22))*.25,b=exp(-pow(abs(s),3.));
     float line=-la*la*.07/W+(r-.5)*.5,cu=max(smoothstep(.75,1.45,uCrC.x)*smoothstep(1.05,.45,abs(s)),uCrB.w)*smoothstep(.02,.5,b),t,fo,up; // it only curls over once it is big
     float A=uCrB.x*b*(.94+.12*r)*(1.+uCrD.x*clamp(s,-1.,1.));vec2 e0=uCrA.xy+n*la;float o;A*=smoothstep(.12,.9,lvl(e0,o).y);
     if(g.y<0.){float back=-g.y*(.12+.88*g.y*g.y)*(CBACK+line);fo=line-back;up=exp(-pow(back/uCrB.y,1.35));t=-back;}
     else{float u=g.y/.82*8.;if(u<8.){int i=int(floor(u));float f=u-float(i);vec2 a=pt(i-1,cu),m=pt(i,cu),q=pt(i+1,cu),z=pt(i+2,cu);if(i==0)a=vec2(-.2,.93);vec2 v=.5*(2.*m+(q-a)*f+(2.*a-5.*m+4.*q-z)*f*f+(3.*m-a-3.*q+z)*f*f*f);
       {float h=smoothstep(1.6,3.,u)*smoothstep(4.2,3.,u)*cu,k=1./max(1.,uCrC.x*1.2),q=vn(vec2(la*2.6*k,uCrC.y*.35))-.5,q2=vn(vec2(la*1.1*k+3.,uCrC.y*.2))-.5;v+=h*vec2(q*.10+(r-.5)*.3,(-abs(q)*.42-.05)*mix(1.,.55,sat(uCrC.x-1.))+q2*.22);} // the edge hangs down in tatters
       fo=line+v.x*A;up=max(v.y,0.);t=u;}else{float f=(u-8.)*.82/(8.*.18);fo=mix(line+1.6*A,CFRONT,f);up=0.;t=8.+f;}}
     vec2 w=uCrA.xy+n*la+uCrA.zw*fo;vec4 e=lvl(w,o);float y=e.x+A*up,D=distance(w,uEye.xz);y+=(textureLod(tA,w/67.,D/90.).x*2.2*exp(-D/500.)+textureLod(tC,w/11.3,D/14.).x*exp(-D/40.)*.8)*o*uWind*lull(w);
     c=vec4(up,t,A,cu);d=vec4(-abs(s),la,b,r);return vec3(w.x,y,w.y);}
   void main(){vec2 g=position.xy;vec4 c,d,z,q;vP=put(g,c,d);
#ifndef BARE
   vec3 a=put(g+vec2(0,.008),z,q)-vP,b=put(g+vec2(.012,0),z,q)-vP;vN=normalize(cross(b,a)+vec3(0,1e-5,0));vC=c;vD=d;
#endif
   vK=1.;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`.replace('out vec4 vC,vD;', 'out vec4 vC,vD;invariant gl_Position;'), fragmentShader: surface.mat.fragmentShader });
  // first only how near it is, so that what the lip hides is not coloured in for nothing
  const bare = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, side: THREE.DoubleSide, colorWrite: false, defines: { WAVE: 1, BARE: 1 }, vertexShader: mat.vertexShader, fragmentShader: 'precision highp float;out vec4 o;void main(){o=vec4(0);}' }); mat.depthFunc = THREE.LessEqualDepth;
  const m = new THREE.Group(); [bare, mat].forEach((q, i) => { const s = new THREE.Mesh(g, q); s.frustumCulled = false; s.renderOrder = .8 + i * .3; m.add(s); }); m.visible = false; over.add(m); return m;
}
