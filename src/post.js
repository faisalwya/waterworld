// From light to picture: shafts and mist in the air, glow, and the tone curve.
import * as THREE from 'three';
import { common, quad } from './light.js';

export function makePost({ U, draw, phone }) {
  const HF = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false, ...o }), fog = rt(), bl = [0, 1, 2, 3, 4].map(() => rt()), up = [0, 1, 2, 3].map(() => rt()), ldr = rt({ type: THREE.UnsignedByteType });
  const u = { ...U, tIn: { value: null }, tFog: { value: fog.texture }, tBl: { value: null }, tB2: { value: null }, uPx: { value: new THREE.Vector2() }, uExp: { value: 1 }, uMist: { value: new THREE.Vector4(0, 31, -180, 1) }, uMorn: { value: 0 }, uSink: { value: 0 }, uEta: { value: 0 } };
  const fogM = quad(`${common}uniform highp sampler2D tDep;uniform mat4 uInv;uniform vec4 uMist;uniform float uMorn,uUnder,uEta;in vec2 vUv;out vec4 o;
   void main(){float d=texture(tDep,vUv).r;vec4 q=uInv*vec4(vec3(vUv,d)*2.-1.,1);vec3 p=q.xyz/q.w,v=p-uEye;float L=min(length(v),uUnder>.5?45.:420.);v=normalize(v);const int N=${phone ? 10 : 18};float ds=L/float(N),t=ds*ign(gl_FragCoord.xy);float T=1.;vec3 S=vec3(0);float c=dot(v,uL),ph=.08+.9*.0796*(1.-.5)/pow(1.5-1.414*c,1.5)*6.;vec3 A=amb(vec3(0,1,0));
    for(int i=0;i<N;i++){vec3 w=uEye+v*t;float k;vec3 l;if(uUnder>.5){k=.017;float sh=shadeFar(w)*(.35+1.3*pow(vn((w.xz+uL.xz/max(.3,uL.y)*(uEta-w.y))*1.1+uTime*.35),2.5));l=exp(-vec3(.36,.062,.043)*max(0.,uEta-w.y)*1.3)*(uSun*(.06+.18*ph)*sh+A*.55)*vec3(.30,1.,1.02);}
      else{vec3 m=(w-uMist.xyz)/vec3(34.,17.,40.);float n=vn(w.xz*.06+uTime*.12)*.6+vn(w.xz*.17-uTime*.2)*.4;k=uMist.w*.012*exp(-dot(m,m))*(.4+1.2*n)+uMorn*.0052*exp(-max(0.,w.y-2.)/13.)*(.3+1.4*n)*smoothstep(260.,170.,max(abs(w.x),abs(w.z)))+.00022*exp(-w.y/60.);l=uSun*ph*.22*shadeFar(w)+A*.85;}
      float e=exp(-k*ds);S+=T*(1.-e)*l;T*=e;t+=ds;}o=vec4(S,T);}`, u);
  const down = quad(`precision highp float;uniform sampler2D tIn;uniform vec2 uPx;in vec2 vUv;out vec4 o;void main(){vec3 s=vec3(0);float w=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec3 c=min(texture(tIn,vUv+(vec2(i,j)-.5)*uPx*2.).rgb,vec3(60));float k=1./(1.+max(c.r,max(c.g,c.b))*.6);s+=c*k;w+=k;}o=vec4(s/w,1);}`, u);
  const upM = quad(`precision highp float;uniform sampler2D tBl,tB2;uniform vec2 uPx;in vec2 vUv;out vec4 o;void main(){vec3 s=vec3(0);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++)s+=texture(tBl,vUv+vec2(i,j)*uPx).rgb*(i==0?2.:1.)*(j==0?2.:1.);o=vec4(texture(tB2,vUv).rgb*.55+s/16.*.62,1);}`, u);
  const grade = quad(`${common}uniform sampler2D tIn,tFog,tBl;uniform highp sampler2D tDep;uniform mat4 uInv;uniform vec2 uPx;uniform float uExp,uUnder;in vec2 vUv;out vec4 o;
   vec3 curve(vec3 c){c=mat3(.842,.0423,.0424,.0784,.878,.0784,.0792,.0792,.879)*c;c=clamp((log2(max(c,1e-6))+12.47393)/16.5,0.,1.);vec3 a=c*c,b=a*a;c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
    float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.36));l=dot(c,vec3(.2126,.7152,.0722));c=l+(c-l)*1.26;c=mat3(1.1969,-.0528,-.0529,-.098,1.1519,-.098,-.099,-.0989,1.1511)*c;return clamp(c,0.,1.);}
   void main(){vec2 uv=vUv;if(uUnder>.5)uv+=vec2(sin(uv.y*17.+uTime*1.3),cos(uv.x*15.+uTime*1.1))*.0016;vec3 c=texture(tIn,uv).rgb;
    if(uUnder>.5){float d=texture(tDep,uv).r;vec4 q=uInv*vec4(vec3(uv,d)*2.-1.,1);float L=min(distance(q.xyz/q.w,uEye),70.);c*=exp(-vec3(.36,.062,.043)*L*1.1);}
    vec4 f=vec4(0);for(int i=0;i<4;i++)f+=texture(tFog,uv+(vec2(i&1,i>>1)*2.-1.)*uPx*1.6);f*=.25;c=c*f.a+f.rgb;c=mix(c,texture(tBl,uv).rgb*.52,uUnder>.5?.13:.055);
    vec2 q=vUv-.5;c*=1.-.32*dot(q,q)*1.6;c=curve(c*uExp);o=vec4(c+(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)/255.,1);}`, u);
  const fxaa = quad(`precision highp float;uniform sampler2D tIn;uniform vec2 uPx;in vec2 vUv;out vec4 o;float l(vec3 c){return dot(c,vec3(.299,.587,.114));}void main(){vec3 m=texture(tIn,vUv).rgb;float a=l(texture(tIn,vUv+vec2(-.5,-.5)*uPx).rgb),b=l(texture(tIn,vUv+vec2(.5,-.5)*uPx).rgb),c=l(texture(tIn,vUv+vec2(-.5,.5)*uPx).rgb),d=l(texture(tIn,vUv+vec2(.5,.5)*uPx).rgb),e=l(m);float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));if(hi-lo<max(.035,hi*.09)){o=vec4(m,1);return;}
   vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float r=max((a+b+c+d)*.03125,.0078);g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*uPx;vec3 A=.5*(texture(tIn,vUv+g*(1./3.-.5)).rgb+texture(tIn,vUv+g*(2./3.-.5)).rgb),B=A*.5+.25*(texture(tIn,vUv-g*.5).rgb+texture(tIn,vUv+g*.5).rgb);float t=l(B);o=vec4(t<lo||t>hi?A:B,1);}`, u);
  return { u, size(w, h) { fog.setSize(w >> 1, h >> 1); bl.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); up.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); ldr.setSize(w, h); this.w = w; this.h = h; },
    run(src, out) { const { w, h } = this; draw(fogM, fog); let s = src; bl.forEach((t, i) => { u.tIn.value = s; u.uPx.value.set(1 / (w >> i), 1 / (h >> i)); draw(down, t); s = t.texture; }); for (let i = 3; i >= 0; i--) { u.tBl.value = i === 3 ? bl[4].texture : up[i + 1].texture; u.tB2.value = bl[i].texture; u.uPx.value.set(1 / Math.max(2, w >> (i + 2)), 1 / Math.max(2, h >> (i + 2))); draw(upM, up[i]); }
      u.tIn.value = src; u.tBl.value = up[0].texture; u.uPx.value.set(2 / w, 2 / h); draw(grade, ldr); u.tIn.value = ldr.texture; u.uPx.value.set(1 / w, 1 / h); draw(fxaa, out); } };
}
