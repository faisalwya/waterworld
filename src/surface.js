// How the water looks: a surface you see through and that mirrors the world, the curtain of the great fall, spray, and petals
// that ride the current and so show where it really goes.
import * as THREE from 'three';
import { common, quad } from './light.js';
import { landGLSL, stuffGLSL, patches } from './ground.js';
import { swellGLSL, humpGLSL } from './water.js';
import { makeWake, wakeGLSL } from './wake.js';
import { makeStir, stirGLSL, hullGLSL, lullGLSL } from './stir.js';
import { crestGLSL, crestU, makeCrest } from './crest.js';

// falling water and spray thin out where they would hide what you are following
const openGLSL = `uniform vec4 uYou;float open(vec3 p){if(uYou.w<=0.)return 1.;vec3 d=uYou.xyz-uEye,q=p-uEye;float L=length(d),t=dot(q,d)/(L*L);if(t>1.15)return 1.;float R=mix(1.1,uYou.w*2.1,sat(t)),e=length(q-d*clamp(t,0.,1.));return mix(.10,1.,max(smoothstep(R*.55,R*1.35,e),smoothstep(.95,1.15,t)));}`;
const sceneGLSL = `uniform sampler2D tCol;uniform highp sampler2D tDep;uniform mat4 uVP,uInv;uniform vec2 uRes,uNF;
float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}
vec3 worldAt(vec2 u,float d){vec4 q=uInv*vec4(vec3(u,d)*2.-1.,1);return q.xyz/q.w;}`;

export function makeSurface({ U, info, ground, water, solid, tex, scene, phone, R, draw }) {
  const stir = makeStir(U), wake = makeWake({ U, water, draw, R, phone });
  Object.assign(U, crestU, { uWave: water.u.uWave, uWaveK: water.u.uWaveK, uSw: water.u.uSw, uSwell: water.u.uSwell, tA: { value: water.tiles[0].rt.texture }, tC: { value: water.tiles[1].rt.texture }, tFoam: { value: tex.foam }, tCol: { value: null }, tDep: { value: null }, uVP: { value: new THREE.Matrix4() }, uInv: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uFlow: { value: 1 }, uWind: { value: 1 }, uUnder: { value: 0 } });
  const N = info.n, at = (x, z) => solid[Math.min(N - 1, Math.max(0, Math.floor((z + 256) * 2))) * N + Math.min(N - 1, Math.max(0, Math.floor((x + 256) * 2)))];
  const g = patches(phone), mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, side: THREE.DoubleSide, vertexShader: `${ground.landVS}${swellGLSL}${humpGLSL}${wakeGLSL}uniform vec4 uYou;${lullGLSL}${hullGLSL}uniform sampler2D tA,tC;uniform float uWind;out float vK;
   void main(){vec2 w=place();float k=inner(w),D=distance(w,uEye.xz);float y=0.,o=1.,dep=9.;if(k<1.){float f=farH(w);float s=smoothstep(-.3,-7.,f);y=swell(w).x*s+hump(w)+wake(w).x*s;o=s;dep=-f;}if(k>0.){vec4 e=surf(w);y=mix(y,e.x+.26*smoothstep(.8,2.2,e.w)*smoothstep(.012,.06,e.y)*smoothstep(12.,7.,e.w),k);o=mix(o,textureLod(tCov,NUV(w),0.).b*smoothstep(.15,1.6,e.y),k);}
    y+=(textureLod(tA,w/67.,D/90.).x*2.2*exp(-D/500.)+textureLod(tC,w/11.3,D/14.).x*exp(-D/40.)*.8)*o*uWind*lull(w)+(D<60.?hull(w)*o*.8:0.);vK=o;vP=vec3(w.x,y,w.y);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`,
    fragmentShader: `${common}${landGLSL}${stuffGLSL}${swellGLSL}${humpGLSL}${wakeGLSL}${sceneGLSL}${crestGLSL}uniform vec4 uYou;${stirGLSL}uniform sampler2D tA,tC,tFoam;uniform float uWind;in vec3 vP;in float vK;out vec4 o;
#ifdef WAVE
in vec3 vN;in vec4 vC,vD;
#endif
   float pour(float a,float y,float D){float b=y*1.1+uTime*4.2;a+=.10*vn(vec2(a*3.,b*.6));return vn(vec2(a*2.3,b*.5))*.42+vn(vec2(a*7.,b*1.1))*.33+mix(.5,vn(vec2(a*19.,b*2.1)),exp(-D/28.))*.25;}
   vec2 rings(vec2 p){ // where raindrops land, each spreading a ring
    vec2 g=vec2(0);for(int i=0;i<3;i++){float s=1.7+1.3*float(i);vec2 q=p*s+float(i)*7.3,c=floor(q);float n=hash(c+float(i)*17.),t=uTime*(1.3+.3*float(i))+n*9.,k=floor(t),f=t-k;if(hash(c+k*3.1)>uRain*.95)continue;vec2 d=q-c-.28-.44*hash2(c+k);float r=length(d)+1e-4,w=f*.30;g+=d/r*sin((r-w)*46.)*exp(-abs(r-w)*26.)*(1.-f)*(1.-f);}return g;}
   vec3 mirror(vec3 p,vec3 r,float rough){ // what the surface reflects: the picture where it can, the lie of the land where it cannot, the sky beyond
    vec3 sky=skyAt(r,rough*5.);float t=.35+.02*length(p-uEye),pt=0.;vec2 hit=vec2(-1);vec4 C0=uVP*vec4(p,1),C1=uVP*vec4(r,0);float j=ign(gl_FragCoord.xy);
    for(int i=0;i<${phone ? 14 : 17};i++){vec4 c=C0+C1*(t*(1.+.25*j));if(c.w<=0.)break;vec2 u=c.xy/c.w*.5+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float z=lin(texture(tDep,u).r);if(z<c.w-.02&&c.w-z<.6+t*.45){ // step back to the edge
       float a=pt,b=t*(1.+.25*j);for(int k=0;k<5;k++){float m=.5*(a+b);vec4 e=C0+C1*m;vec2 v=e.xy/e.w*.5+.5;if(lin(texture(tDep,v).r)<e.w)b=m;else a=m;u=v;}hit=u;break;}pt=t;t*=${phone ? 1.36 : 1.55};}
    if(hit.x>=0.){float e=smoothstep(0.,.08,min(min(hit.x,1.-hit.x),min(hit.y,1.-hit.y)));if(texture(tDep,hit).r<1.)return mix(sky,min(texture(tCol,hit).rgb,vec3(30)),e);}
    float s=4.;for(int i=0;i<7;i++){vec3 q=p+r*s;if(max(abs(q.x),abs(q.z))>254.)break;float h=nearH(q.xz,0)+texture(tCov,NUV(q.xz)).g*8.;if(q.y<h)return mix(vec3(.03,.045,.016)*4.,vec3(.22),.18)*amb(vec3(0,.6,0))+vec3(.02,.03,.009)*uSun*max(0.,uL.y);s*=1.75;}return sky;}
   void main(){vec3 p=vP;float k=inner(p.xz),D=length(p-uEye);
#ifndef WAVE
    if(uCrC.z>.5){vec2 c=crestAt(p.xz);if(c.x>-CBACK+.4&&c.x<CFRONT-.4&&abs(c.y)<CWIDE-.4)discard;} // the wave has its own finer surface here
#endif
    vec4 F=vec4(0,1,9,0),W=vec4(0),E=vec4(p.y,9,-9,0);vec4 cov=vec4(0,0,1,0);if(k>0.){F=texture(tF,NUV(p.xz));W=texture(tV,NUV(p.xz));E=surf(p.xz);cov=texture(tCov,NUV(p.xz));}
    float dep=k>0.?F.z:-farH(p.xz);if(k>=1.){ivec2 q=ivec2(floor((p.xz+256.)*2.-.5));if(F.z<.006||max(max(er(q).w,er(q+ivec2(1,0)).w),max(er(q+ivec2(0,1)).w,er(q+1).w))>(p.y>40.?3.5:8.))discard;}if(k<=0.&&dep<-1.)discard;
    {vec3 gn=normalize(cross(dFdx(p),dFdy(p)));
#ifndef WAVE
    if(p.y>36.&&abs(gn.y)<.45)discard;
#endif
    }vec2 v=W.zw;float sp=length(v),wind=mix(1.,cov.b,k)*uWind;
    // slope: the simulated surface, the wind's ripples, and wrinkles dragged along by the current
    vec4 wk=vec4(0);vec2 s=clamp(W.xy,-1.6,1.6);if(k<1.){vec2 g=swell(p.xz).yz*smoothstep(-.3,-7.,-dep);if(D<90.){const vec2 e=vec2(.45,0);wk=wake(p.xz);g+=vec2(wake(p.xz+e).x-wake(p.xz-e).x+hump(p.xz+e)-hump(p.xz-e),wake(p.xz+e.yx).x-wake(p.xz-e.yx).x+hump(p.xz+e.yx)-hump(p.xz-e.yx))/.9;}s=mix(g,s,k);}float far=exp(-D/900.);
    vec4 yo=vec4(0);if(D<60.){yo=stir(p.xz,D)*smoothstep(.02,.4,dep);wind*=1.-yo.w;} // yours
    vec3 a1=texture(tA,p.xz/67.).xyz,c1=texture(tC,p.xz/11.3).xyz,c2=texture(tC,vec2(p.z,-p.x)/4.1+.37).xyz;s+=(a1.yz*2.2*far+c1.yz*.95+vec2(-c2.z,c2.y)*.35)*(.10+.90*wind)*smoothstep(.02,.5,dep);
    float ph=fract(uTime*.55),q0=ph,q1=fract(ph+.5),mixw=abs(1.-2.*ph);vec2 u0=p.xz-v*(q0-.5)*1.8,u1=p.xz-v*(q1-.5)*1.8;float run=sat(sp*.65)*smoothstep(.01,.08,dep);
    if(run>.01&&D<220.){vec2 r0=texture(tC,u0/3.4).yz+.6*texture(tC,u0/1.17+.5).yz,r1=texture(tC,u1/3.4+.31).yz+.6*texture(tC,u1/1.17+.7).yz;s+=mix(r0,r1,mixw)*run*1.15*exp(-D/120.);}
    s+=yo.xy;if(uRain>.01&&D<60.)s+=rings(p.xz)*.75*exp(-D/16.)*smoothstep(.004,.03,dep);
    vec3 Nn=normalize(vec3(-s.x,1,-s.y)),V=(uEye-p)/D;
#ifdef WAVE
    {float big0=sat(vC.x)*smoothstep(.15,.9,vC.z);vec2 rs=s-clamp(W.xy,-1.6,1.6);Nn=normalize(normalize(vN)-vec3(rs.x,0,rs.y)*mix(1.,.45+.35*sat(uCrC.x-1.),big0));if(!gl_FrontFacing&&dot(Nn,V)<0.)Nn=-Nn;}
#endif
    bool below=dot(V,vec3(0,1,0))<0.&&uUnder>.5;
    vec2 uv=gl_FragCoord.xy/uRes;float z0=lin(texture(tDep,uv).r),zs=lin(gl_FragCoord.z);
    if(below){ // from underneath: the bright window overhead, a dim mirror beyond it
     vec3 n=-Nn;float c=sat(dot(n,V));float f=smoothstep(.62,.74,c+.02);vec3 r=refract(-V,n,1.33);vec3 L=mix(vec3(.01,.07,.085)*(uSun.g*.12+amb(vec3(0,1,0)).g),r==vec3(0)?vec3(0):skyAt(r,1.5)*.9,f);o=vec4(L*exp(-SIG*D),1);return;}
    Nn=normalize(mix(Nn,vec3(0,1,0),sat(.0)));float nv=max(.02,dot(Nn,V));if(dot(Nn,V)<.02)Nn=normalize(Nn+V*(.05-dot(Nn,V)));
    // looking in: bend the view, then let the water take its share of the light on the way
    float thick=max(0.,z0-zs);vec2 off=-Nn.xz*mat2(uVP[0][0],uVP[2][0],uVP[0][1],uVP[2][1])*.0;vec3 bn=mat3(viewMatrix)*vec3(Nn.x,0,Nn.z);off=bn.xy*sat(thick*.6)*.085*vec2(uRes.y/uRes.x,1.)/(1.+D*.04);
    vec2 ur=clamp(uv+off,vec2(.001),vec2(.999));float dr=texture(tDep,ur).r;if(lin(dr)<zs){ur=uv;dr=texture(tDep,uv).r;}vec3 bed=texture(tCol,ur).rgb;vec3 q=worldAt(ur,dr);float path=dr>=1.?80.:min(distance(q,p),80.);if(D>400.)path=max(path,dep/max(.05,V.y));
    float milk=cov.r*k,mud=sat(F.y-1.)*k;vec3 sig=mix(SIG,vec3(.40,.085,.075),milk);sig=mix(sig,vec3(1.3,1.75,2.8),mud*(.35+.65*mud));vec3 T=exp(-sig*path);float sh=shade(p+vec3(0,.05,0),vec3(0,1,0),ign(gl_FragCoord.xy));
    vec3 E0=uSun*.3183*max(.12,uL.y)*sh+amb(vec3(0,1,0));vec3 body=mix(vec3(.0035,.050,.066),vec3(.030,.165,.170),max(milk*.9,smoothstep(12.,1.5,dep)*.55))*1.25;body=mix(body,vec3(.150,.112,.062),mud*.92);float deep=1.-exp(-path*mix(.16,.42,milk));vec3 L=bed*T+body*E0*deep*(1.-T*.6);
    float crest=smoothstep(.12,.9,p.y-(k>.5?0.:0.))*step(p.y,3.)*wind;L+=vec3(.02,.22,.19)*uSun*.3183*sh*crest*pow(sat(dot(-V,normalize(uL*vec3(1,.2,1)))*.6+.4),3.)*.9;
    float edge=smoothstep(.006,.09,dep);
#ifdef WAVE
    float big=smoothstep(.15,.9,vC.z),tall=sat(vC.x)*big;{ // a wall of clear water: dark at its foot, and the sun comes through where it is thin
     float front=smoothstep(.2,1.5,vC.y),thin=mix(smoothstep(.2,1.,vC.x),smoothstep(.12,.85,vC.x),front)*(1.-.62*vC.w*smoothstep(3.4,4.4,vC.y)*smoothstep(7.6,5.6,vC.y)),line=texture(tFoam,vec2(vD.y*.16,vC.y*.018+uCrC.y*.01)).b*.6+texture(tFoam,vec2(vD.y*.43,vC.y*.05-uCrC.y*.023)).b*.4;thin*=mix(.72,1.,front);
     vec3 wall=mix(vec3(.004,.060,.080),vec3(.020,.200,.190),thin)*E0*1.35+vec3(.03,.40,.32)*uSun*.3183*mix(.55,1.,sh)*thin*thin*(.35+.95*pow(sat(dot(-V,uL)*.55+.45),2.))*(.30+1.35*smoothstep(.2,.8,line));L=mix(L,wall,big*smoothstep(.02,.22,vC.x)*.9);
     vec3 rr=refract(-V,Nn,.75);float head=0.,tail=0.;for(int i=0;i<7;i++){vec3 c=uCore[i].xyz-p;float a=clamp(dot(c,rr),0.,9.),d=length(c-rr*a),R=i==0?.32+.26*uCrC.x:(.36-.03*float(i))*(1.+.5*uCrC.x),q=uCore[i].w*exp(-a*.12);float g=exp(-d*d/(R*R)*1.6)+.22*exp(-d/R*.75);if(i==0)head+=q*g;else tail+=q*(exp(-d*d/(R*R)*1.3)*.75+.14*exp(-d/R*.7));}
     float lum=dot(E0,vec3(.3,.5,.2))*1.5+.10+.45*uNight;L+=(vec3(1.,.70,.30)*head*1.7+vec3(.20,1.,.85)*tail*.75)*lum;float near=exp(-distance(p,uCore[0].xyz)*.55)*uCore[0].w;L+=vec3(.05,.42,.38)*near*lum*.7;}
#endif
#ifdef WAVE
#define SKYONLY big>.6||
#else
#define SKYONLY
#endif
    // looking at: mirror and the sun's glitter
    float rough=clamp(.07+(1.-exp(-D/260.))*.20*(.4+.6*wind)+.05*wind+run*.09+uRain*.07,.06,.38);float fr=.02+.98*pow(1.-nv,5.)*(1.-rough*.9);fr*=edge;vec3 rd=reflect(-V,normalize(mix(Nn,vec3(0,1,0),.72*smoothstep(40.,260.,D))));rd.y=abs(rd.y)+.004;rd=normalize(rd);vec3 M=SKYONLY fr<=.024+.022*ign(gl_FragCoord.yx)?skyAt(rd,rough*5.):mirror(p+vec3(0,.03,0),rd,rough); // looking steeply down there is next to nothing to see in the mirror
    L=mix(L,M,fr);{vec3 H=normalize(uL+V);float a=max(rough*rough,.006),nh=sat(dot(Nn,H));L+=uSun*sat(dot(Nn,uL))*min(D_GGX(nh,a),160.)*(.02+.98*pow(1.-sat(dot(V,H)),5.))*.25/max(.08,nv)*sh*edge*(1.-smoothstep(.10,.40,uRain));}
    // foam: laces that stretch with the flow, thinning as it ages
    float fall=smoothstep(.75,1.9,E.w)*k*smoothstep(.008,.05,dep);if(p.y<2.&&dep>1.)fall*=smoothstep(3.,8.,distance(p.xz,uYou.xz)+(uYou.w>0.?0.:9.)); /* the hill of water you push is no waterfall */float fo=F.x*k*(1.-.8*(1.-uPlane)*uGo.w*smoothstep(9.,4.,distance(p.xz,uYou.xz-vec3(uGo.x,0,uGo.y).xz*3.))); /* a slow swimmer beats little air into the water */if(k<1.){float f=-dep;fo=mix(wk.z*.85+(D<160.?smoothstep(1.3,.05,thick+.5*(vn(p.xz*1.3+uTime*.25)-.5)+.35*sin(uTime*1.1+vn(p.xz*.4)*7.))*.75*exp(-D/90.)*smoothstep(.4,1.5,dep):0.)+smoothstep(-1.5,-.2,f)*(.35+.4*sin(f*2.+uTime*.8+4.*vn(p.xz*.05)))+smoothstep(.70,1.25,a1.x*3.+swell(p.xz).x*1.1)*.26,fo,k);}fo=max(fo,yo.z);
#ifdef WAVE
    {float t=vC.y,A=smoothstep(.25,1.,vC.z),n=texture(tFoam,p.xz/5.3).b,m=texture(tFoam,vec2(vD.y*.23,vC.y*.05+uCrC.y*.02)).b,rear=smoothstep(-.42,-.95,vD.x+.5*(n-.5)),B=uCrB.w;rear*=vC.w;
     float tip=vC.w*smoothstep(.2,2.4,t+2.2*(m-.5))*smoothstep(4.6,3.8,t+.9*(n-.5)),land=vC.w*smoothstep(-1.,-.4,vD.x)*smoothstep(6.6,7.3,t+.8*(n-.5))*smoothstep(8.42+.5*sat(uCrC.x-1.),7.9+.2*sat(uCrC.x-1.),t+.45*(m-.5))*(.45+.8*m)*vD.z,rim=.55*smoothstep(-.35,.1,t+.6*(n-.5))*smoothstep(.9,.2,t)*sqrt(sat(vC.w+.3)),drag=.40*smoothstep(.56,.80,m)*smoothstep(4.2,5.,t)*smoothstep(8.,6.5,t),veil=.45*exp(-max(0.,-t)/1.3)*step(t,0.)*smoothstep(.45,.75,n);
     // the falling water is torn into threads, clear between them, more so the bigger it is
     float th=texture(tFoam,vec2(vD.y*.31,t*.045-uCrC.y*.03)).b*.55+texture(tFoam,vec2(vD.y*.83+.3,t*.11-uCrC.y*.05)).b*.45;tip*=.06+1.1*smoothstep(.38,.56,th+.11*(t-1.));
     fo=max(fo*(1.-.7*A*step(0.,t)*step(t,7.)),A*max(max(tip,rim),max(drag,veil)));fo=max(fo,A*land);fo=max(fo,A*max(rear,B)*smoothstep(.0,.25,vC.x)*(.22+.80*smoothstep(.30,.72,n*.55+m*.5)));}
#endif
    fo+=smoothstep(.10,.26,a1.x*2.2*wind)*smoothstep(1.,3.,dep)*.10*wind*smoothstep(.5,2.,uSwell)*exp(-D/90.);
    if(fo>.01){vec3 f0=texture(tFoam,u0/2.9).rgb,f1=texture(tFoam,u1/2.9+.43).rgb;vec3 f=mix(f0,f1,mixw);float big=texture(tFoam,p.xz/23.).b;float pat=f.r*.62+f.g*.38*exp(-D/50.)+.19*(1.-exp(-D/50.));float cover=sat(fo*1.25+(big-.5)*.35*fo);float m=smoothstep(1.-cover,1.-cover+.42,pat+cover*.30)*sat(fo*4.);m=max(m,sat(F.w*1.15-.25)*k*(.55+.45*pat));
     // a brook tumbling downhill is torn: water shows between the white
     float tor=smoothstep(.16,.40,E.w)*(1.-fall)*k*smoothstep(1.1,.4,dep),fin=mix(texture(tFoam,u0/1.25).r,texture(tFoam,u1/1.25+.2).r,mixw);m*=mix(1.,.16+.84*smoothstep(.22,.70,fin*.62+f.r*.45),tor);
     vec3 fc=vec3(.80,.84,.85)*(uSun*.3183*sh*sat(dot(normalize(Nn+vec3((f.r-.5)*.9,0,(f.g-.5)*.9)),uL)*.7+.3)+amb(vec3(0,1,0)))*mix(1.,.62+.5*fin,.7*sat(fo))*mix(vec3(1),vec3(.88,.77,.60),mud);
#ifdef WAVE
     fc+=vec3(.62,.86,.82)*uSun*.3183*sh*.42*tall*(.6+.4*fin); // sun through it from behind
#endif
     L=mix(L,fc,m*.93*smoothstep(.004,.03,dep+.02*m));
     L+=vec3(.01,.35,.75)*uNight*m*(.05+.25*F.w)*smoothstep(1.5,.2,p.y)*.35;}
    if(fall>.01){vec2 dn=normalize(W.xy+1e-4);float n=mix(pour(p.x,p.y,D),pour(p.z+40.,p.y,D),smoothstep(.35,.65,dn.x*dn.x));float m=smoothstep(.60-.42*smoothstep(.02,.16,dep),.86-.30*smoothstep(.02,.16,dep),n);
     vec3 fc=mix(vec3(.55,.66,.67),vec3(.88,.92,.93),n)*(uSun*.3183*sh*sat(dot(normalize(vec3(-W.x,.8,-W.y)),uL)*.6+.4)+amb(normalize(vec3(-W.x,.8,-W.y))));fc*=mix(1.,.55+.55*n,sat(uRain*2.))*mix(vec3(1),vec3(.88,.77,.60),mud);L=mix(L,fc,m*fall*.92);}
    L*=1.+clamp(-dot(yo.xy,normalize(uL.xz+V.xz*.6+1e-3))*.75,-.34,.8); // ripples gather the light and spread it
    L=air(L,p);vec3 raw=texture(tCol,uv).rgb;o=vec4(mix(raw,L,smoothstep(.006,.035,dep+(1.-k))),1);}` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);

  const crest = makeCrest({ surface: { mat }, swellGLSL, humpGLSL, common, landGLSL, over: scene, U, phone });

  // ---- the great fall. Its lip is read from the rock, its strength from the water arriving there
  const cx = -8, lip = []; for (let x = cx - 11; x <= cx + 15; x += .4) { let z = -202; while (z < -170 && at(x, z) > 56.5) z += .25; const y = at(x, z - 1); if (z < -171 && z > -201) lip.push([x, y, z - .3]); }
  const pool = [cx, 31, lip.reduce((s, l) => s + l[2], 0) / lip.length + 4.5];
  { const rows = 44, p = [], a = [], ix = []; for (let L = 0; L < 3; L++) { const o = p.length / 3; lip.forEach((l, i) => { for (let j = 0; j <= rows; j++) { p.push(l[0], l[1], l[2]); a.push(j / rows, L, i * .4); } }); for (let i = 0; i < lip.length - 1; i++) if (Math.abs(lip[i][2] - lip[i + 1][2]) < 2.2) for (let j = 0; j < rows; j++) { const q = o + i * (rows + 1) + j; ix.push(q, q + 1, q + rows + 1, q + rows + 1, q + 1, q + rows + 2); } }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('aF', new THREE.Float32BufferAttribute(a, 3)); f.setIndex(ix);
    const m = new THREE.Mesh(f, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: `${common}${landGLSL}in vec3 aF;out vec3 vP;out vec4 vQ;out float vX;
      void main(){vec4 e=surf(position.xz-vec2(0,1.4));vec4 w=textureLod(tV,NUV(position.xz-vec2(0,1.6)),0.);float q=e.y*max(0.,w.w);float y0=max(position.y,e.x)-.05;float te=sqrt(2.*(y0-30.7)/9.81),t=aF.x*te;float L=aF.y;vec3 p=vec3(position.x,y0,position.z);
       vec2 v=vec2(w.z*.7,clamp(w.w,1.2,4.)*(.72+.20*L));float wob=vn(vec2(position.x*.8+L*7.,(uTime-t)*.9));p.xz+=v*t;p.x+=(vn(vec2(position.x*.5,t*1.5+L*3.))-.5)*t*.8;p.z+=(wob-.5)*t*.7;p.y-=4.905*t*t;vP=p;vQ=vec4(smoothstep(.02,.45,q),t,L,te);vX=position.x+w.z*.2;gl_Position=projectionMatrix*viewMatrix*vec4(p,1);}`,
      fragmentShader: `${common}${openGLSL}in vec3 vP;in vec4 vQ;in float vX;out vec4 o;void main(){float t=vQ.y,L=vQ.z,e=t-uTime;float s=vX+.25*vn(vec2(vX*2.,e*1.5));
       float n=vn(vec2(s*.9+L*9.,e*1.7))*.30+vn(vec2(s*3.1+L*5.,e*4.2))*.28+vn(vec2(s*8.5,e*8.+L))*.24+vn(vec2(s*21.,e*15.))*.18;float thr=mix(.60,.33,vQ.x)+.07*L+.035*t;float a=smoothstep(thr-.12,thr+.26,n)*smoothstep(0.,.25,vQ.x);a*=smoothstep(vQ.w,vQ.w-.25,t)*.6+.4;
       float sh=shade(vP,normalize(vec3(0,.3,1)),ign(gl_FragCoord.xy));float g=sat(.52+(n-.5)*2.);vec3 V=normalize(uEye-vP);float th=pow(sat(dot(-V,uL)),4.);vec3 c=mix(vec3(.50,.62,.64),vec3(.90,.94,.95),g*smoothstep(0.,.9,t))*(uSun*.3183*sh*(.55+.4*g+.8*th)+amb(vec3(0,.6,.8))*1.05);
       o=vec4(air(c,vP),open(vP)*a*mix(.62,.92,smoothstep(0.,.8,t)));}` })); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); }

  // ---- spray: soft breath rolling off the foot of the fall and the terraces, with a rainbow in it when the sun stands right
  const spots = [[pool[0], 31, pool[2], 1]]; { const h = (x, z) => at(x, z); let s = 3; const r = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 4000 && spots.length < 26; i++) { const x = -34 + r() * 52, z = -140 + r() * 128; if (h(x, z) - h(x, z + 1.5) > 1.7 && spots.every(q => Math.hypot(q[0] - x, q[2] - z) > 7)) spots.push([x, h(x, z + 2), z + 1.5, .22]); } }
  { const n = phone ? 90 : 190, q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); const a = [], b = []; for (let i = 0; i < n; i++) { const main = i < n * .55, s = main ? spots[0] : spots[1 + i % Math.max(1, spots.length - 1)] || spots[0]; a.push(s[0], s[1], s[2], s[3]); b.push(Math.random(), Math.random(), Math.random(), Math.random()); }
    q.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); q.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); q.instanceCount = n;
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `${common}${landGLSL}in vec4 aS,aR;out vec2 vU;out vec3 vP;out float vA,vR;
      void main(){float big=step(.9,aS.w),l=mix(3.,9.,big)*(.7+.6*aR.x),t=fract(uTime/l+aR.y);vec2 pr=aS.xz+vec2(0,-2.5);float fl=surf(big>.5?vec2(aS.x,-187.):pr).y;vec4 w=textureLod(tV,NUV(big>.5?vec2(aS.x,-188.):pr),0.);fl=smoothstep(.02,.35,fl*length(w.zw));
       vec3 c=aS.xyz+vec3((aR.z-.5)*mix(3.,17.,big),0.,(aR.w-.5)*mix(1.5,5.,big));c+=vec3((aR.w-.5)*5.*t+1.5*t,mix(.9,8.5*aR.x+3.,big)*pow(t,.7),mix(1.2,13.,big)*t)*mix(.8,1.,big);float s=mix(.6,2.6,big)*(.6+1.9*t);
       vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vP=c+(r*position.x+u*position.y)*s;vU=position.xy;vR=aR.z*20.;vA=fl*smoothstep(0.,.12,t)*pow(1.-t,1.6)*mix(.26,.20,big);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1);}`,
      fragmentShader: `${common}${openGLSL}${sceneGLSL}in vec2 vU;in vec3 vP;in float vA,vR;out vec4 o;void main(){float r=length(vU);if(r>1.)discard;float z=lin(texture(tDep,gl_FragCoord.xy/uRes).r)-lin(gl_FragCoord.z);float a=open(vP)*vA*smoothstep(1.,.1,r+.5*(fbm(vU*2.2+vR)-.5))*sat(z*.6)*smoothstep(.6,3.,lin(gl_FragCoord.z));if(a<.002)discard;vec3 V=normalize(vP-uEye);float c=dot(V,uL),sh=shadeFar(vP);
       vec3 L=(uSun*.3183*sh*(.55+2.6*pow(sat(c),5.))+amb(vec3(0,1,0)))*.92;float an=degrees(acos(clamp(-c,-1.,1.)));vec3 bow=exp(-pow((an-vec3(42.2,41.2,40.2))/vec3(.62),vec3(2)));L+=bow*uSun*sh*.10;o=vec4(air(L,vP)*a,a);}` })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); }
  { const n = phone ? 900 : 2600, p = [], a = []; for (let i = 0; i < n; i++) { const l = lip[Math.floor(Math.random() * lip.length)]; p.push(l[0], l[1], l[2]); a.push(Math.random(), Math.random(), Math.random(), Math.random()); } const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('aR', new THREE.Float32BufferAttribute(a, 4));
    const m = new THREE.Points(f, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthWrite: false, vertexShader: `${common}${landGLSL}in vec4 aR;out float vA;out vec3 vP;uniform vec2 uRes;void main(){float q=surf(position.xz-vec2(0,1.4)).y*textureLod(tV,NUV(position.xz-vec2(0,1.6)),0.).w;vec3 p;float a;
       if(aR.w<.5){float te=2.45,t=fract(uTime/te+aR.x)*te;p=position;p.z+=(1.8+1.6*aR.y)*t;p.x+=(aR.z-.5)*1.7*t;p.y-=4.905*t*t*.97;a=smoothstep(0.,.5,t);}
       else{float l=.7+.9*aR.y,t=fract(uTime/l+aR.x)*l;float an=aR.z*6.283;p=vec3(position.x,30.9,position.z+5.5)+vec3(cos(an),0,sin(an))*(.6+2.6*aR.y)*t+vec3(0,(2.+5.5*aR.z)*t-4.905*t*t,0);a=step(30.6,p.y);}
       vP=p;vA=a*smoothstep(.02,.3,q);gl_Position=projectionMatrix*viewMatrix*vec4(p,1);gl_PointSize=max(1.,uRes.y*.045*(.4+aR.z)/gl_Position.w);vA*=min(1.,uRes.y*.045*(.4+aR.z)/gl_Position.w);}`,
      fragmentShader: `${common}${openGLSL}in float vA;in vec3 vP;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;q.x*=1.6;float a=open(vP)*vA*smoothstep(1.,.2,length(q));if(a<.01)discard;o=vec4((uSun*.3183*shadeFar(vP)*1.3+amb(vec3(0,1,0)))*.95,a*.75);}` })); m.frustumCulled = false; m.renderOrder = 4; scene.add(m); }

  // ---- petals. Each one is moved by the speed of the water under it
  const pn = phone ? 24 : 40, prt = () => new THREE.WebGLRenderTarget(pn, pn, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), pet = [prt(), prt()], pu = { ...U, tP: { value: null }, uDt: { value: .016 }, uFirst: { value: 1 } };
  const move = quad(`${common}${landGLSL}uniform sampler2D tP;uniform float uDt,uFirst;out vec4 o;void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 p=texelFetch(tP,c,0);vec2 r=hash2(vec2(c)+floor(uTime*3.)*.37+uFirst*9.);float id=hash(vec2(c)*1.7+3.);vec4 e=surf(p.xy);
    if(uFirst>.5||p.z<0.||e.y<.012||max(abs(p.x),abs(p.y))>250.){p.xy=id<.35?vec2(mix(-14.,2.,r.x),mix(-240.,-195.,r.y)):id<.72?vec2(mix(-32.,16.,r.x),mix(-176.,-8.,r.y)):vec2(mix(-90.,70.,r.x),mix(20.,130.,r.y));p.z=20.+90.*hash(r);if(uFirst>.5)p.z*=r.x;p.w=id*50.;}
    else{vec4 w=texture(tV,NUV(p.xy));p.xy+=(w.zw+(hash2(vec2(c)+floor(uTime))-.5)*.05)*uDt;p.w+=(.2+length(w.zw)*.8)*uDt*(id-.5)*2.;p.z-=uDt;}o=p;}`, pu);
  { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); q.setIndex([0, 2, 1, 0, 3, 2]); q.instanceCount = pn * pn;
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: pu, side: THREE.DoubleSide, vertexShader: `${common}${landGLSL}uniform sampler2D tP,tA,tC;uniform float uWind;out vec2 vU;out vec3 vP;out float vI;void main(){vec4 p=texelFetch(tP,ivec2(gl_InstanceID%${pn},gl_InstanceID/${pn}),0);vI=hash(vec2(gl_InstanceID,3));vec4 e=surf(p.xy);float s=.055+.05*vI,c=cos(p.w),n=sin(p.w);vec2 q=mat2(c,n,-n,c)*position.xz*s;vec4 w=textureLod(tV,NUV(p.xy),0.);float ex=textureLod(tCov,NUV(p.xy),0.).b*smoothstep(.15,1.6,e.y)*uWind;
       vP=vec3(p.x+q.x,e.x+.012+dot(q,clamp(w.xy,-1.,1.))+(textureLod(tA,p.xy/67.,0.).x*2.2+textureLod(tC,p.xy/11.3,0.).x*.8)*ex,p.y+q.y);vU=position.xz;gl_Position=e.y<.012?vec4(2,2,2,1):projectionMatrix*viewMatrix*vec4(vP,1);}`,
      fragmentShader: `${common}in vec2 vU;in vec3 vP;in float vI;out vec4 o;void main(){float a=atan(vU.y,vU.x),r=length(vU);bool leaf=vI>.62;float e=leaf?length(vU*vec2(1,2.1)):r/(.62+.38*abs(cos(a*2.5)));if(e>1.)discard;vec3 c=leaf?mix(vec3(.45,.24,.04),vec3(.18,.22,.04),step(.8,vI)):mix(vec3(.85,.52,.06),mix(vec3(.88,.84,.80),vec3(.82,.30,.40),step(.34,vI)),smoothstep(.12,.5,r));o=vec4(air(c*(uSun*.3183*uL.y*shade(vP,vec3(0,1,0),.3)+amb(vec3(0,1,0))),vP),1);}` })); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }

  // far land never carries water, so those squares are left out
  const reach = (X, Z, s) => { const r = ground.range(X, Z, s); return [Math.min(r[0], 0), Math.max(Math.min(r[1], 70), 3)]; }, dry = (X, Z, s) => (X >= 256 || Z >= 256 || X + s <= -256 || Z + s <= -256) && ground.range(X, Z, s)[0] > 1;
  return { lip, pool, spots, mesh, crest, aim(eye, fr) { g.pick(eye, fr, reach, dry); }, wake, stir, petals(dt) { pu.tP.value = pet[0].texture; pu.uDt.value = Math.min(dt, .05); draw(move, pet[1]); pet.reverse(); pu.tP.value = pet[0].texture; pu.uFirst.value = 0; } };
}
