// Rain. It closes the sky at once, but the river answers late, as a real one does: water has to come down off the hills first,
// and goes on coming after the rain has stopped.
import * as THREE from 'three';
import { common } from './light.js';
import { landGLSL } from './ground.js';

export function makeWeather({ U, water, scene, phone, rills }) {
  let want = 0, rain = 0, soak = 0, runoff = 0; const to = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt / k));
  // ---- streaks, kept in a box that moves with the eye
  { const n = phone ? 1600 : 6500, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `${common}${landGLSL}uniform float uUnder;uniform vec2 uRes;out vec3 vP;out float vA,vX;void main(){float i=float(gl_InstanceID);vec3 r=vec3(hash(vec2(i,1.3)),hash(vec2(i,7.1)),hash(vec2(i,3.7))),B=vec3(26,17,26),v=vec3(1.7+sin(uTime*.35),-9.4-1.2*r.x,.9);float q=hash(vec2(i,5.5));
       vec3 a=mod(r*B+v*uTime-uEye,B)-B*.5+uEye;vec3 b=a-v*.045;float D=distance(a,uEye);vec3 s=normalize(cross(v,a-uEye));float w=max(.0020,D*.52/uRes.y);vP=mix(a,b,position.y)+s*position.x*w;bool on=q<uRain&&uUnder<.5;if(on&&max(abs(a.x),abs(a.z))<255.){float h=nearH(a.xz,0);vec4 e=surf(a.xz);if(a.y<max(h,e.y>.01?e.x:h))on=false;}
       vA=.62*sqrt(.0020/w)*smoothstep(13.,8.,D)*smoothstep(.8,2.4,D);vX=position.x;gl_Position=on?projectionMatrix*viewMatrix*vec4(vP,1):vec4(2,2,2,1);}`,
      fragmentShader: `${common}in vec3 vP;in float vA,vX;out vec4 o;void main(){vec3 V=normalize(vP-uEye);o=vec4(amb(vec3(0,1,0))*1.7+uSun*.5*pow(sat(dot(V,uL)),6.),vA*(1.-vX*vX));}` })); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; scene.add(m);
    // ---- and the small crowns they throw up where they land
    const k = phone ? 260 : 800, f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(k * 3), 3));
    const c = new THREE.Points(f, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthWrite: false, vertexShader: `${common}${landGLSL}uniform vec2 uRes;out float vA,vT;void main(){float i=float(gl_VertexID),l=.26,t=uTime/l+hash(vec2(i,2.))*7.,e=floor(t);vT=t-e;vec2 r=hash2(vec2(i,e)+.5),w=uEye.xz+(r-.5)*22.;float h=landH(w);if(max(abs(w.x),abs(w.y))<255.){vec4 q=surf(w);h=max(nearH(w,0),q.y>.01?q.x:-99.);}vec4 p=projectionMatrix*viewMatrix*vec4(w.x,h+.025+.03*vT,w.y,1);float D=p.w;vA=(1.-vT)*smoothstep(12.,5.,D)*step(hash(vec2(i,9.)),uRain)*step(h,uEye.y);gl_Position=vA<=0.?vec4(2,2,2,1):p;gl_PointSize=uRes.y*(.05+.07*vT)/max(.4,D);}`,
      fragmentShader: `${common}in float vA,vT;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=q.y*2.4+.6;float r=length(q),a=smoothstep(.22,.0,abs(r-.35-.5*vT));if(a*vA<.02)discard;o=vec4(amb(vec3(0,1,0))*1.3+uSun*.12,a*vA*.42);}` })); c.frustumCulled = false; c.renderOrder = 6; c.visible = false; scene.add(c); var show = v => { m.visible = c.visible = v; }; }
  return { get want() { return want; }, set want(v) { want = v; }, get rain() { return rain; }, get runoff() { return runoff; }, get soak() { return soak; },
    clear() { want = rain = soak = runoff = 0; }, jump(v, r = v) { want = rain = v; soak = r; runoff = r; },
    step(dt, base) {
      rain = to(rain, want, 4, dt); if (Math.abs(rain - want) < .004) rain = want; soak = to(soak, Math.min(1, rain * 2.5), rain > soak ? 7 : 40, dt); runoff = to(runoff, rain, rain > runoff ? 16 : 38, dt); if (runoff < .004 && !rain) runoff = 0;
      U.uRain.value = rain; U.uWet.value = soak; U.uHaze.value = (1 + 2.6 * rain) / 4200; U.uWind.value = 1 + .5 * rain; show(rain > .01);
      const w = water.u; w.uSrc.value.w = base + 28 * runoff; w.uRain.value = rain; w.uSilt.value = Math.min(1, runoff * 1.25 + Math.max(0, base - 24) / 40); rills.forEach((p, i) => w.uRill.value[i + 1].set(p[0], p[1], 0, 1.5 * Math.max(0, runoff - .06)));
      return Math.min(1, rain / .10) * Math.max(0, 1 - Math.max(0, rain - .22) / .25); // how well a rainbow can show
    } };
}
