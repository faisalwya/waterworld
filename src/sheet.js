// The sheet of water a fast nose throws out to either side: thin and clear where it leaves, tearing into threads and drops as it spreads
// and falls. Each point of it is a bit of water thrown a moment ago, so it hangs back, bends with your turn, and comes down where it should.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL } from './ground.js';

export function makeSheet({ U, over, phone }) {
  const A = phone ? 26 : 44, B = phone ? 7 : 11, p = [], ix = []; for (const s of [-1, 1]) for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { p.push(i / A, j / B, s); if (i && j) { const o = p.length / 3 - 1; ix.push(o, o - 1, o - B - 2, o, o - B - 2, o - B - 1); } }
  const g = new THREE.BufferGeometry(), u = { ...U, uFan: { value: new THREE.Vector4() } }, f = u.uFan.value; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `${common}uniform vec4 uYou,uGo,uGoB,uFan;out vec3 vP;out vec4 vA;
   void main(){float side=position.z,t=position.x*.52,k=uFan.x*(1.+.75*clamp(-side*uFan.z,-1.,1.)),born=(uTime-t)*3.1,n=vn(vec2(born*2.3,side*9.+position.y*2.)),e=mix(.10,.92,position.y)*(.75+.5*n),v=uGo.z;
    float U0=(2.1+.145*v)*(.72+.56*vn(vec2(born*1.7+31.,side*5.)))*mix(1.12,.80,position.y),x=t*v*.52-uGoB.z*.55,y=uGoB.z*.62+cos(e)*U0*t,h=sin(e)*U0*k*t-7.5*t*t;vec2 f=uGo.xy,r=vec2(-f.y,f.x);float b=max(x,0.),l=side*y*mix(.75,1.,k)+.5*uGoB.x*b*b;
    vP=vec3(uYou.x-f.x*x+r.x*l,uFan.y+h,uYou.z-f.y*x+r.y*l);vA=vec4(position.x,position.y,born,side);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`,
    fragmentShader: `${common}${landGLSL}uniform vec4 uFan;in vec3 vP;in vec4 vA;out vec4 o;
   void main(){float t=vA.x,q=vA.y;vec2 s=vec2(vA.z*4.2,q*3.4+vA.w*7.);float n=vn(s*vec2(1.,2.2))*.5+vn(s*vec2(2.3,5.))*.32+vn(s*vec2(6.,13.))*.18;
    // it holds together at the root, then holes open and grow until only threads are left
    float gone=mix(.10,.80,smoothstep(.05,1.,t+.22*q)),e=n-gone*.74;if(e<0.)discard;float rim=smoothstep(.15,.0,e),film=.24+.16*smoothstep(.3,0.,t);
    vec3 V=normalize(uEye-vP),N=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(N,V)<0.)N=-N;float fr=.03+.97*pow(1.-sat(dot(N,V)),4.),sh=shadeFar(vP),c=sat(dot(-V,uL));
    vec3 S=uSun*.3183*sh,L=mix(vec3(.30,.62,.62)*(S*(.6+1.6*c*c)+amb(vec3(0,1,0))),vec3(.86,.92,.93)*(S*(.8+1.2*pow(c,4.))+amb(vec3(0,1,0))),rim);L=mix(L,skyAt(reflect(-V,N),2.),fr*.7);
    float a=(mix(film,.74,rim)+fr*.35)*smoothstep(0.,.07,t)*(1.-smoothstep(.62,1.,t))*smoothstep(0.,.12,q+.05)*smoothstep(1.,.86,q)*uFan.w*smoothstep(.8,2.6,distance(vP,uEye));if(a<.01)discard;o=vec4(air0(L,vP),a);}` }));
  m.frustumCulled = false; m.renderOrder = 5.5; m.visible = false; over.add(m); let k = 0, y = 0;
  return { step(dt, b, show) { const v = Math.hypot(b.v[0], b.v[2]), top = b.eta > -90 && b.deep < b.r * 1.25 && b.wet > .12, w = show && top && !b.on ? Math.min(1, Math.max(0, (v - 18) / 10)) : 0; k += (w - k) * (1 - Math.exp(-dt * (w > k ? 9 : 11))); if (b.eta > -90) y = Math.abs(b.eta - y) > 1.5 ? b.eta : y + (b.eta - y) * (1 - Math.exp(-dt * 20)); m.visible = k > .02; f.set(.35 + .65 * k, y + .02, b.spin * .55, k); } };
}
