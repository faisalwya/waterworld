// What you do to the skin of the water, finer than the simulation can carry. Slow, you leave the wake every swimmer and ship leaves, as
// Kelvin worked it out: of all the waves you could raise, the ones that keep pace with you. Fast, you ride up on the water instead: the
// wake narrows to an arrow, a hollow opens behind you and closes again in a mound, and the water in it is torn and full of air. There is
// a ring for every drop that lands, a shiver under you when you fly low, and ripples that close in on the place where you will come down.
import * as THREE from 'three';

const RINGS = 10, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// the chop eases around you, here and in Water.chop alike, or you would be thrown off every crest
export const lullGLSL = 'float lull(vec2 p){return mix(.35,1.,smoothstep(7.,28.,distance(p,uYou.xz)));}';
// how high it stands: x back along the path you took, y out from it
export const hullGLSL = `uniform vec4 uGo,uGoB;uniform float uPlane;
float hull(vec2 p){vec2 d=p-uYou.xz;if(uGo.w<=.01||dot(d,d)>676.)return 0.;
 vec2 f=uGo.xy;float a=-dot(d,f),x=clamp(a,0.,26.),l=dot(d,vec2(-f.y,f.x))-.5*uGoB.x*x*x,y=abs(l),v=uGo.z,R=uGoB.z,P=uPlane;
 // waves that stand still beside you: t is the slant of the crest at this place, k how short the wave is there. A body raises none much shorter than itself, and the deeper it is the longer they must be to reach the top
 float X=x+1.3,c=1.6+.035*v+.9*P,K=9.81/(c*c),q=max(y/X,.012),s=1.-8.*q*q,t=(1.+sqrt(max(s,0.)))/(4.*q),m=sqrt(1.+t*t),k=K*m*m;
 float h=sin(K*m*(X-y*t))*min(1.,k*.8)*exp(-k*k*.03-k*uGoB.y+min(0.,s)*2.5)*smoothstep(-.3,1.6,a)*exp(-x*.075)*sat(v/9.)*.32;
 // the hollow, its rims, and the mound where it closes
 float w=R*(1.1+.05*x)+.25,e=y/w,L=1.+.16*v;h+=P*.20*smoothstep(-.2,1.2,a)*exp(-x/L)*(.5*exp(-(e-1.7)*(e-1.7)*3.)-cos(x*3.14/L)*exp(-e*e));
 h+=(.05-.03*P)*sat(v/10.)*exp(-((a+R)*(a+R)+l*l)/(R*R*3.));
 return h*uGo.w*smoothstep(26.,15.,length(d));}`;
export const stirGLSL = `${hullGLSL}uniform vec4 uRg[${RINGS}],uCue;
// slope in xy, foam in z, how far the wind's ripples are smoothed away in w
vec4 stir(vec2 p,float D){vec4 r=vec4(0);vec2 d=p-uYou.xz;float fine=exp(-D/26.);
 if(uGo.w>.01&&dot(d,d)<676.){vec2 f=uGo.xy,n=vec2(-f.y,f.x);float a=-dot(d,f),x=clamp(a,0.,26.),l=dot(d,n)-.5*uGoB.x*x*x,y=abs(l),v=uGo.z,R=uGoB.z,P=uPlane,g=uGo.w;
  const float E=.13;float h=hull(p);r.xy=vec2(hull(p+vec2(E,0))-h,hull(p+vec2(0,E))-h)/E;
  float w=R*(1.1+.05*x)+.25+P*(.22+.075*x),core=exp(-l*l/(w*w))*smoothstep(-.1,1.,a);r.w=smoothstep(R+x*.22,(R+x*.22)*.4,y)*smoothstep(.2,1.4,a)*exp(-x*.09)*.75*g*sat(v/6.)*(1.-P);
  // torn water, white where it is fullest of air
  float n0=vn(p*1.7)*.6+vn(p*4.3+uTime*.6)*.4,wash=core*exp(-x*.085)*g;r.xy+=(vec2(vn(p*3.1+uTime*.8),vn(p*3.1+9.-uTime*.8))-.5)*wash*P*2.4;
  float q0=y-R-.75-.10*x;r.z=wash*(P*(.24+.72*smoothstep(.34,.70,n0))+.16*(1.-P)*smoothstep(9.,14.,v)*smoothstep(.55,.85,n0))+exp(-q0*q0*1.6)*P*g*smoothstep(.8,2.4,a)*exp(-x*.13)*.50*smoothstep(.45,.8,n0);
  // fine ripples crowd ahead of a slow nose. A fast one outruns them
  float q=length(d)-R*.95;if(q<2.2)r.xy+=normalize(d+1e-4)*cos(q*(13.+.35*v))*exp(-max(q,0.)*2.1)*smoothstep(-.1,.15,q)*smoothstep(R,-.3,a)*sat(v/4.)*(1.-P)*.8*fine*g;}
 if(uGoB.w>.01){float q=length(d);r.xy+=d/(q+.02)*sin(q*6.5-uTime*13.)*exp(-q*.7)*.85*uGoB.w;}
 for(int i=0;i<${RINGS};i++){vec4 g=uRg[i];if(g.w<=0.||g.z<=0.)continue;float life=mix(.8,2.3,g.w),k=mix(17.,4.2,g.w);if(g.z>life)continue;vec2 c=p-g.xy;float q=length(c),e=q-.1-g.z*mix(.9,5.4,g.w)*(1.-.22*g.z/life);if(abs(e)*k>9.)continue;float m=1.-g.z/life;r.xy+=c/(q+.02)*sin(e*k)*exp(-e*e*k*k*.09)*m*m*mix(1.1*fine,1.15,g.w);r.z+=exp(-e*e*k*k*.28)*m*m*smoothstep(.45,.9,g.w)*.75;}
 // where you will come down: the air you push ahead of you dents the water, and its ripples draw in to a point as you arrive
 if(uCue.w>.01){vec2 c=p-uCue.xy;float q=length(c),e=q-uCue.z,k=8.+10./(1.+.12*D);r.xy+=c/(q+.05)*uCue.w*(sin(e*k)*exp(-e*e*k*k*.055)*1.2+q*exp(-q*q*1.6)*1.5*sat(1.-uCue.z/4.));}
 return r;}`;

export function makeStir(U) {
  Object.assign(U, { uGo: { value: new THREE.Vector4(0, -1, 0, 0) }, uGoB: { value: new THREE.Vector4() }, uPlane: { value: 0 }, uRg: { value: [...Array(RINGS)].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uCue: { value: new THREE.Vector4() } });
  let k = 0, drop = 0, idle = 0, low = 0, on = 0, bend = 0; const go = U.uGo.value, gb = U.uGoB.value, rg = U.uRg.value, cue = U.uCue.value;
  // size 0 is a drop, 1 the biggest splash. It can be told of before it lands
  const ring = (x, z, size, wait = 0) => { let j = k; if (size < .3) for (let i = 0; i < RINGS; i++) { j = (k + i) % RINGS; if (rg[j].w < .3 || rg[j].z > 1.6) break; } k = (j + 1) % RINGS; rg[j].set(x, z, -wait, clamp(size, .02, 1)); };
  return { ring, step(dt, b, show, spot) {
    for (const r of rg) if (r.w > 0) { r.z += dt; if (r.z > 2.4) r.w = 0; }
    const v = Math.hypot(b.v[0], b.v[2]), over = b.eta > -90 && show && !b.on, up = over ? b.p[1] - b.eta : 99, s = over ? b.wet > .02 ? Math.exp(-Math.max(0, b.deep - b.r * .7) * .9) * Math.min(1, b.wet * 2.2) : 0 : 0;
    on += (s - on) * (1 - Math.exp(-dt * (s > on ? 14 : 9))); if (v > .6) { const q = 1 - Math.exp(-dt * 18); let x = go.x + (b.v[0] / v - go.x) * q, z = go.y + (b.v[2] / v - go.y) * q; const l = Math.hypot(x, z) || 1; go.x = x / l; go.y = z / l; } bend += (clamp(b.spin / Math.max(4, v), -.16, .16) - bend) * (1 - Math.exp(-dt * 7)); go.z = v; go.w = on; gb.x = bend; gb.y = over ? Math.max(0, b.deep - b.r * .5) : 0; gb.z = b.r; { const w = clamp((v - 17) / 11, 0, 1) * (over && b.wet > .05 ? 1 : 0); U.uPlane.value += (w - U.uPlane.value) * (1 - Math.exp(-dt * (w > U.uPlane.value ? 7 : 4))); }
    const under = over && up > b.r * .5 && up < 4 && v > 4 ? (1 - up / 4) : 0; low += (under - low) * (1 - Math.exp(-dt * 10)); gb.w = low;
    if (over && up > b.r && up < 12 && v > 3) { drop -= dt; if (drop < 0) { drop = .07 + .06 * Math.random(); const p = spot(.2 + .7 * Math.random()), t = Math.sqrt(Math.max(0, p[1] - b.eta) / 9); if (p[1] > b.eta) ring(p[0] + b.v[0] * .3 * t + Math.random() - .5, p[2] + b.v[2] * .3 * t + Math.random() - .5, .05 + .13 * Math.random(), t); } }
    if (over && v < 2.5 && b.wet > .2 && b.deep < b.r) { idle -= dt; if (idle < 0) { idle = 1.1 + .6 * Math.random(); ring(b.p[0], b.p[2], .36); } }
    const c = show && b.land; if (c) { const R = b.r * 1.05 + 7.5 * c.t; cue.set(c.x, c.z, R, c.a * clamp((.85 - c.t) / .3, 0, 1)); } else cue.w *= Math.exp(-dt * 16);
  } };
}
