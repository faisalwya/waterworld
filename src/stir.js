// What you do to the skin of the water, finer than the simulation can carry: the crowded ripples at your nose, the two arms of the wake
// spreading behind and bending with your turn, a slick between them, a shiver under you when you fly low, and a ring for every drop that
// lands. And a circle that closes on the place where you will come down, to time the next skip by.
import * as THREE from 'three';

const RINGS = 10, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const stirGLSL = `uniform vec4 uGo,uGoB,uRg[${RINGS}],uCue;
// slope in xy, foam in z, how far the wind's ripples are smoothed away in w
vec4 stir(vec2 p,float D){vec4 r=vec4(0);vec2 d=p-uYou.xz;float fine=exp(-D/26.);
 if(uGo.w>.01&&dot(d,d)<700.){vec2 f=uGo.xy,n=vec2(-f.y,f.x);float a=-dot(d,f),b=clamp(a,0.,24.),l=dot(d,n)-.5*uGoB.x*b*b,al=abs(l),sg=l<0.?-1.:1.,v=uGo.z,R=uGoB.z;
  float t=mix(.44,.21,sat((v-6.)/26.)),w=R*.9+b*t,e=al-w,fade=smoothstep(-.7,.6,a)*exp(-b*.12)*sat(v/8.),env=exp(-e*e*3./(1.+.12*b));
  r.xy+=(n*sg+f*t)*cos(e*5.2+.7*sin(b*1.9-uTime*2.6))*env*fade*1.05*uGo.w;
  r.xy+=(n*sg+f*t)*cos(e*15.+b*1.3)*exp(-e*e*5.)*fade*.5*fine*uGo.w;
  float in_=smoothstep(w,w*.45,al)*smoothstep(.2,1.4,a);r.xy+=f*sin(b*2.3-uTime*1.5)*in_*exp(-b*.2)*.26*sat(v/8.)*uGo.w;r.w=in_*exp(-b*.09)*.75*uGo.w*sat(v/6.);
  r.z=(exp(-e*e*3.2)*fade*smoothstep(8.,24.,v)*.52*smoothstep(.25,.75,vn(p*1.1)*.6+vn(p*3.1)*.4)+in_*exp(-b*.22)*smoothstep(17.,31.,v)*.34)*uGo.w;
  float q=length(d)-R*.95;if(q<2.2)r.xy+=normalize(d+1e-4)*cos(q*(13.+.35*v))*exp(-max(q,0.)*2.1)*smoothstep(-.1,.15,q)*smoothstep(R,-.3,a)*sat(v/4.)*.85*fine*uGo.w;}
 if(uGoB.w>.01){float q=length(d);r.xy+=d/(q+.02)*sin(q*6.5-uTime*13.)*exp(-q*.7)*.85*uGoB.w;}
 for(int i=0;i<${RINGS};i++){vec4 g=uRg[i];if(g.w<=0.||g.z<=0.)continue;float life=mix(.8,2.3,g.w),k=mix(17.,4.2,g.w);if(g.z>life)continue;vec2 c=p-g.xy;float q=length(c),e=q-.1-g.z*mix(.9,5.4,g.w)*(1.-.22*g.z/life);if(abs(e)*k>9.)continue;float m=1.-g.z/life;r.xy+=c/(q+.02)*sin(e*k)*exp(-e*e*k*k*.09)*m*m*mix(1.1*fine,1.15,g.w);r.z+=exp(-e*e*k*k*.28)*m*m*smoothstep(.45,.9,g.w)*.75;}
 return r;}
// the closing circle
float cue(vec2 p,float D){if(uCue.w<=.01)return 0.;float e=length(p-uCue.xy)-uCue.z,w=.045+.006*D;return uCue.w*(exp(-e*e/(w*w))+.16*smoothstep(0.,-uCue.z,e)*step(e,0.));}`;

export function makeStir(U) {
  Object.assign(U, { uGo: { value: new THREE.Vector4(0, -1, 0, 0) }, uGoB: { value: new THREE.Vector4() }, uRg: { value: [...Array(RINGS)].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uCue: { value: new THREE.Vector4() } });
  let k = 0, drop = 0, idle = 0, low = 0, on = 0, bend = 0; const go = U.uGo.value, gb = U.uGoB.value, rg = U.uRg.value, cue = U.uCue.value;
  // size 0 is a drop, 1 the biggest splash. It can be told of before it lands
  const ring = (x, z, size, wait = 0) => { let j = k; if (size < .3) for (let i = 0; i < RINGS; i++) { j = (k + i) % RINGS; if (rg[j].w < .3 || rg[j].z > 1.6) break; } k = (j + 1) % RINGS; rg[j].set(x, z, -wait, clamp(size, .02, 1)); };
  return { ring, step(dt, b, show, spot) {
    for (const r of rg) if (r.w > 0) { r.z += dt; if (r.z > 2.4) r.w = 0; }
    const v = Math.hypot(b.v[0], b.v[2]), over = b.eta > -90 && show && !b.on, up = over ? b.p[1] - b.eta : 99, s = over ? b.wet > .02 ? Math.exp(-Math.max(0, b.deep - b.r * .7) * .9) * Math.min(1, b.wet * 2.2) : 0 : 0;
    on += (s - on) * (1 - Math.exp(-dt * (s > on ? 14 : 9))); if (v > .6) { const q = 1 - Math.exp(-dt * 18); let x = go.x + (b.v[0] / v - go.x) * q, z = go.y + (b.v[2] / v - go.y) * q; const l = Math.hypot(x, z) || 1; go.x = x / l; go.y = z / l; } bend += (clamp(b.spin / Math.max(4, v), -.16, .16) - bend) * (1 - Math.exp(-dt * 7)); go.z = v; go.w = on; gb.x = bend; gb.z = b.r;
    const under = over && up > b.r * .5 && up < 4 && v > 4 ? (1 - up / 4) : 0; low += (under - low) * (1 - Math.exp(-dt * 10)); gb.w = low;
    if (over && up > b.r && up < 12 && v > 3) { drop -= dt; if (drop < 0) { drop = .07 + .06 * Math.random(); const p = spot(.2 + .7 * Math.random()), t = Math.sqrt(Math.max(0, p[1] - b.eta) / 9); if (p[1] > b.eta) ring(p[0] + b.v[0] * .3 * t + Math.random() - .5, p[2] + b.v[2] * .3 * t + Math.random() - .5, .05 + .13 * Math.random(), t); } }
    if (over && v < 2.5 && b.wet > .2 && b.deep < b.r) { idle -= dt; if (idle < 0) { idle = 1.1 + .6 * Math.random(); ring(b.p[0], b.p[2], .36); } }
    const c = show && b.land; if (c) { const R = b.r * 1.05 + 7.5 * c.t; cue.set(c.x, c.z, R, c.a * clamp((.85 - c.t) / .3, 0, 1)); } else cue.w *= Math.exp(-dt * 16);
  } };
}
