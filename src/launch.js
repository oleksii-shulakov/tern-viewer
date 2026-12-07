import * as THREE from 'three';
import {t as tr,tt} from './i18n.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {makeThruster} from './thruster.js';
export const DUR=44;
const $=id=>document.getElementById(id);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), sm=x=>{x=clamp(x);return x*x*(3-2*x)};
const CX=373.4,CY=130,DRAFT=95,TC=9.3,TR=13.4,T1=14.5,TRAMP=5,V=380,LIFE=1.7;
let inited=false,active=false,CAP=false,renderer,scene,camera,controls,root,water,boat,boatLocal,matHull,matLid;
let props=[],bubbles=[],rig=null,rigCache=null,sky,stars,moon,attachL=[];
let t=0,playing=true,speed=1,last=0;
const ui={auto:true,ghost:false,wave:1};
// ---- waves (world frame, mm) ----
const WV=[[26,1700,-.9,.43,.55,0],[16,950,-.55,.84,.55,1.3],[8,480,-.95,-.3,.5,2.1],[4,260,-.2,-.98,.5,.7]].map(([A,L,dx,dy,s,ph])=>{const n=Math.hypot(dx,dy),k=2*Math.PI/L;return{A,k,dx:dx/n,dy:dy/n,w:s*Math.sqrt(9810*k),ph}});
const waveH=(x,y,t)=>{let h=0;for(const w of WV)h+=w.A*ui.wave*Math.sin(w.k*(w.dx*x+w.dy*y)-w.w*t+w.ph);return h};
const ring=(x,y,t)=>{const u=t-TC;if(u<0||u>7)return 0;const r=Math.hypot(x,y),d=r-380*u;return 20*Math.exp(-u*.7)*Math.cos(d*.045)*Math.exp(-d*d/9800)/(1+r*.004)};
const thr=t=>sm((t-T1)/TRAMP);
const Fint=t=>{const u=t-T1;if(u<=0)return 0;if(u<TRAMP){const s=u/TRAMP;return TRAMP*(s*s*s-s*s*s*s/2)}return TRAMP/2+(u-TRAMP)};
// ---- boat pose ----
const XS=[-300,-100,100,300],YS=[-190,-130,-70,70,130,190];
function pose(t){
  const F=Fint(t), px=-V*F, py=26*Math.sin(.22*Math.max(0,t-T1))*Math.min(1,F/60);
  const yaw=(t<TC?.05*Math.sin(.8*t):0)+.05*Math.sin(.3*Math.max(0,t-T1))*sm((t-T1)/3);
  const u=t-TC; let zb,bl=0;
  if(t<TC) zb=330*(1-sm((t-4.8)/(TC-4.8)));
  else{zb=-DRAFT*(1-Math.exp(-2.4*u)*(Math.cos(6.5*u)+.37*Math.sin(6.5*u)));bl=sm(u/1.2);}
  let hs=0,sx=0,sy=0,sxx=0,syy=0;
  for(const x of XS)for(const y of YS){const h=waveH(px+x,py+y,t);hs+=h;sx+=x*h;sy+=y*h;sxx+=x*x;syy+=y*y}
  const n=XS.length*YS.length, heave=hs/n, b=sx/sxx, c=sy/syy;
  const sway=t<TC?1:0;
  return{x:px,y:py,z:zb+heave*bl,yaw,pitch:-Math.atan(b)*bl+sway*.02*Math.sin(1.1*t),roll:Math.atan(c)*bl+sway*.035*Math.sin(.9*t+1)};
}
function applyPose(t){const P=pose(t);boat.position.set(P.x,P.y,P.z);boat.rotation.set(P.roll,P.pitch,P.yaw,'ZYX');return P}
const attachWorld=()=>{scene.updateMatrixWorld(true);return attachL.map(a=>boatLocal.localToWorld(a.clone()))};
// ---- camera ----
const K=[[0,-30,16,2600,330],[4.8,-40,18,1700,300],[7.5,-62,12,1250,150],[9.3,-80,7,950,40],[12,-110,10,1150,40],[14,-150,12,1100,45],[17,-215,11,1000,45],[20,-270,9,900,50],[26,-275,9,880,50],[32,-340,14,1000,55],[38,-400,20,1500,60],[44,-470,26,2400,70]];
const cr=(a,b,c,d,u)=>.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u);
function camAt(t,P){
  let i=0;while(i<K.length-2&&t>=K[i+1][0])i++;
  const a=K[i],b=K[i+1],u=clamp((t-a[0])/(b[0]-a[0])),p0=K[Math.max(i-1,0)],p3=K[Math.min(i+2,K.length-1)],v=[];
  for(let c=1;c<5;c++)v.push(cr(p0[c],a[c],b[c],p3[c],u));
  const az=v[0]*Math.PI/180,el=v[1]*Math.PI/180,d=v[2],tz=v[3];
  camera.position.set(P.x+d*Math.sin(az)*Math.cos(el),tz+d*Math.sin(el),-(P.y-d*Math.cos(az)*Math.cos(el)));
  controls.target.set(P.x,tz,-P.y);camera.lookAt(controls.target);
}
// ---- init ----
export async function init(capture){
  if(inited)return;inited=true;CAP=capture;
  const [man0,txt]=await Promise.all([fetch('launch.json').then(r=>r.json()),fetch('launch.b64.txt').then(r=>r.text())]);const bin=atob(txt),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);const buf=u8.buffer,man={parts:man0},geo={};
  for(const p of man.parts){const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buf,p.vOff,p.nV*3),3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf,p.iOff,p.nI),1));g.computeVertexNormals();geo[p.name]=g}
  renderer=new THREE.WebGLRenderer({canvas:$('cL'),antialias:!(capture&&new URLSearchParams(location.search).has('noaa')),preserveDrawingBuffer:capture});
  renderer.setPixelRatio(capture?1:Math.min(devicePixelRatio||1,2));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
  scene=new THREE.Scene();scene.fog=new THREE.Fog(0x16273f,2200,9500);
  camera=new THREE.PerspectiveCamera(35,1,5,30000);scene.add(camera);
  controls=new OrbitControls(camera,$('cL'));controls.enableDamping=!capture;controls.addEventListener('start',()=>{if(ui.auto){ui.auto=false;sync()}});
  root=new THREE.Group();root.rotation.x=-Math.PI/2;scene.add(root);
  // lights: moon low over the horizon (world dir -> three)
  const md=new THREE.Vector3(-.93,-.25,.09).normalize(), m3=new THREE.Vector3(md.x,md.z,-md.y);
  const moonL=new THREE.DirectionalLight(0xbcd0ff,2.6);moonL.position.copy(m3).multiplyScalar(3000);scene.add(moonL);
  scene.add(new THREE.HemisphereLight(0x6f8fd0,0x0b1424,1.05));
  const fill=new THREE.DirectionalLight(0x7f9ccc,.55);fill.position.set(1500,2200,900);scene.add(fill);
  const glint=new THREE.DirectionalLight(0xa8c0ff,1.1);glint.position.set(-1200,1900,-700);scene.add(glint);
  // sky, stars, moon
  sky=new THREE.Mesh(new THREE.SphereGeometry(15000,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
    vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 p;void main(){float h=clamp(normalize(p).y,0.,1.);vec3 c=mix(vec3(.09,.155,.25),vec3(.012,.025,.07),pow(h,.5));gl_FragColor=vec4(c,1.);}'}));
  sky.renderOrder=-10;scene.add(sky);
  const sp=[];for(let i=0;i<1800;i++){const u=Math.random()*2*Math.PI,y=Math.pow(Math.random(),.8)*.97+.03,r=Math.sqrt(1-y*y);sp.push(12000*r*Math.cos(u),12000*y,12000*r*Math.sin(u))}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
  stars=new THREE.Points(sg,new THREE.PointsMaterial({size:1.7,sizeAttenuation:false,color:0xffffff,transparent:true,opacity:.85,fog:false,depthWrite:false}));scene.add(stars);
  const cv=document.createElement('canvas');cv.width=cv.height=256;const cx=cv.getContext('2d');
  let gr=cx.createRadialGradient(128,128,10,128,128,128);gr.addColorStop(0,'rgba(210,225,255,.55)');gr.addColorStop(.25,'rgba(150,180,235,.18)');gr.addColorStop(1,'rgba(120,150,220,0)');cx.fillStyle=gr;cx.fillRect(0,0,256,256);
  gr=cx.createRadialGradient(120,120,5,128,128,36);gr.addColorStop(0,'#fffdf4');gr.addColorStop(1,'#e6e8dc');cx.fillStyle=gr;cx.beginPath();cx.arc(128,128,34,0,7);cx.fill();
  moon=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),fog:false,depthWrite:false,transparent:true}));moon.scale.set(3600,3600,1);moon.userData.dir=m3;scene.add(moon);
  // water: displaced grid + flat outer skirt
  const wm=new THREE.MeshStandardMaterial({color:0x0d3a5c,transparent:true,opacity:.74,roughness:.16,metalness:0,flatShading:true,side:THREE.DoubleSide,depthWrite:false,emissive:0x05213a});
  const NX=140;water=new THREE.Mesh(new THREE.PlaneGeometry(4000,4000,NX,NX),wm);water.frustumCulled=false;water.renderOrder=1;root.add(water);
  const sh=new THREE.Shape(),S=40000;sh.moveTo(-S,-S);sh.lineTo(S,-S);sh.lineTo(S,S);sh.lineTo(-S,S);sh.closePath();
  const hole=new THREE.Path();hole.moveTo(-2000,-2000);hole.lineTo(-2000,2000);hole.lineTo(2000,2000);hole.lineTo(2000,-2000);hole.closePath();sh.holes.push(hole);
  const outer=new THREE.Mesh(new THREE.ShapeGeometry(sh),wm);outer.frustumCulled=false;outer.renderOrder=1;water.add(outer);
  // boat
  matHull=new THREE.MeshStandardMaterial({color:0xe3e8ee,roughness:.45,metalness:.02,side:THREE.FrontSide});
  matLid=new THREE.MeshStandardMaterial({color:0xbfc8d3,roughness:.5,metalness:.02,side:THREE.FrontSide});
  boat=new THREE.Group();root.add(boat);boatLocal=new THREE.Group();boatLocal.position.set(CX,CY,0);boatLocal.rotation.z=Math.PI;boat.add(boatLocal);   // hull turned 180°: pointed bow to travel direction, motors aft
  for(const dy of[0,260]){
    const h=new THREE.Mesh(geo.hull,matHull);h.position.y=dy;const l=new THREE.Mesh(geo.lid,matLid);l.position.y=dy;boatLocal.add(h,l);
    const th=makeThruster(34);th.group.position.set(135,dy,-38);th.group.rotation.z=Math.PI;boatLocal.add(th.group);props.push({p:th.prop,disc:th.disc,dir:dy?-1:1,dy:260-dy});
  }
  const alu=new THREE.MeshStandardMaterial({color:0x9aa4b0,roughness:.45,metalness:.25});
  for(const bx of[210,520]){const b=new THREE.Mesh(new THREE.BoxGeometry(20,340,20),alu);b.position.set(bx,130,138.4);boatLocal.add(b);
    for(const by of[-40,300])attachL.push(new THREE.Vector3(bx,by,150));}
  // rigging (three-space objects)
  const rm=new THREE.MeshStandardMaterial({color:0xf2a33a,roughness:.6});
  rig={lines:[0,1,2,3].map(()=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(1.8,1.8,1,6),rm);scene.add(m);return m}),
       rope:new THREE.Mesh(new THREE.CylinderGeometry(3,3,1,8),rm),hook:new THREE.Mesh(new THREE.TorusGeometry(16,4,10,24),new THREE.MeshStandardMaterial({color:0x9aa4b0,roughness:.35,metalness:.8}))};
  scene.add(rig.rope,rig.hook);
  // bubbles
  const bm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{sc:{value:1100}},
    vertexShader:'attribute float a;varying float vA;uniform float sc;void main(){vA=a;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(7.*sc/(-mv.z),1.5,40.);gl_Position=projectionMatrix*mv;}',
    fragmentShader:'varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;gl_FragColor=vec4(.85,.95,1.,vA*(1.-d*d)*.85);}'});
  for(const pr of props){const N=130,g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*3),3));g.setAttribute('a',new THREE.BufferAttribute(new Float32Array(N),1));
    const pts=new THREE.Points(g,bm);pts.frustumCulled=false;pts.renderOrder=2;root.add(pts);bubbles.push({pts,N,pr})}
  // UI
  $('l-play').onclick=()=>{if(t>=DUR-.01)t=0;playing=!playing;sync()};$('l-seek').max=DUR*100;$('l-seek').oninput=e=>{t=e.target.value/100};
  $('l-speed').onchange=e=>{speed=+e.target.value};$('l-auto').onclick=()=>{ui.auto=!ui.auto;sync()};
  $('l-ghost').onchange=e=>{ui.ghost=e.target.checked;sync()};$('l-wave').onchange=e=>{ui.wave=+e.target.value;rigCache=null};
  $('l-steps').onchange=e=>{t=+e.target.value;ui.auto=true;sync();e.target.blur()};
  window.__L={boat,water,scene,renderer};addEventListener("resize",resize);sync();resize();
  playing=!capture;last=performance.now();requestAnimationFrame(tick);
}
const CAPT=[0,4.8,9.3,13.4,16,26],LSTEP=[0,4.8,9.3,13.4,20,32];
function sync(){$('l-play').textContent=playing?'⏸':'▶';$('l-auto').classList.toggle('on',ui.auto);$('l-ghost').checked=ui.ghost;
  for(const m of[matHull,matLid]){m.transparent=ui.ghost;m.opacity=ui.ghost?.22:1;m.depthWrite=!ui.ghost}}
function resize(){if(!renderer)return;const c=$('cL'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  const sc=h*renderer.getPixelRatio()/(2*Math.tan(camera.fov*Math.PI/360));for(const b of bubbles){b.pts.material.uniforms.sc.value=sc}}
function setLine(m,a,b){const d=b.clone().sub(a),L=d.length();m.position.copy(a).addScaledVector(d,.5);m.scale.set(1,L,1);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize())}
function render(){
  const P=applyPose(t);scene.updateMatrixWorld(true);
  // rigging
  const live=attachWorld();
  if(!rigCache||rigCache.w!==ui.wave){const keep=t;const Q=applyPose(TR);scene.updateMatrixWorld(true);rigCache={w:ui.wave,pts:attachWorld()};applyPose(keep);scene.updateMatrixWorld(true)}
  const rel=t>=TR,lift=rel?2400*sm((t-TR)/3.5):0,pts=rel?rigCache.pts.map(p=>p.clone().add(new THREE.Vector3(0,lift,0))):live;
  const c=pts.reduce((a,p)=>a.add(p),new THREE.Vector3()).multiplyScalar(.25),hp=c.clone().add(new THREE.Vector3(0,420,0));
  pts.forEach((p,i)=>setLine(rig.lines[i],p,hp));setLine(rig.rope,hp,hp.clone().add(new THREE.Vector3(0,5000,0)));rig.hook.position.copy(hp);rig.hook.rotation.set(0,0,0);
  // water follows the boat on a cell grid
  const step=4000/140,wx=Math.round(P.x/step)*step,wy=Math.round(P.y/step)*step;water.position.set(wx,wy,0);
  const pa=water.geometry.attributes.position,arr=pa.array;
  for(let i=0;i<pa.count;i++){const lx=arr[3*i],ly=arr[3*i+1],r=Math.hypot(lx,ly),win=1-sm((r-900)/1000);arr[3*i+2]=(waveH(wx+lx,wy+ly,t)*win)+ring(wx+lx,wy+ly,t)*win}
  pa.needsUpdate=true;
  // props
  const th=thr(t),F=Fint(t);for(const pr of props){pr.p.rotation.x=16*F*pr.dir;pr.disc.material.opacity=.2*clamp(th*1.6)}
  // bubbles
  for(const b of bubbles){const pa2=b.pts.geometry.attributes.position.array,aa=b.pts.geometry.attributes.a.array;
    for(let k=0;k<b.N;k++){const ph=((t/LIFE+k/b.N)%1+1)%1,cyc=Math.floor(t/LIFE+k/b.N),te=t-ph*LIFE,tt=thr(te);
      const hs=Math.sin(k*12.9898+cyc*78.233)*43758.5453,r1=hs-Math.floor(hs),hs2=Math.sin(k*39.346+cyc*11.135)*24634.634,r2=hs2-Math.floor(hs2);
      const an=r1*6.283,rad=28*Math.sqrt(r2),z0=-DRAFT-38;
      pa2[3*k]=-V*Fint(te)+333+ph*80+rad*Math.cos(an)*.3;pa2[3*k+1]=b.pr.dy-CY+26*Math.sin(.22*Math.max(0,te-T1))*Math.min(1,Fint(te)/60)+rad*Math.sin(an);pa2[3*k+2]=z0*(1-Math.pow(ph,1.25))+rad*Math.cos(an)*.2;
      aa[k]=tt>.04?Math.min(ph/.08,1)*(1-sm((ph-.5)/.5))*clamp(tt*1.5):0}
    b.pts.geometry.attributes.position.needsUpdate=true;b.pts.geometry.attributes.a.needsUpdate=true;}
  // camera & sky
  if(ui.auto)camAt(t,P);controls.update();
  sky.position.copy(camera.position);stars.position.copy(camera.position);moon.position.copy(camera.position).addScaledVector(moon.userData.dir,11000);
  renderer.render(scene,camera);
  let ci=-1;CAPT.forEach((x,i)=>{if(t>=x)ci=i});$('l-cap').textContent=ci>=0?tt('capL',ci):'';{let si=0;LSTEP.forEach((x,i)=>{if(t>=x)si=i});const sel=$('l-steps');if(document.activeElement!==sel&&sel.selectedIndex!==si)sel.selectedIndex=si}$('l-seek').value=t*100;$('l-tm').textContent=t.toFixed(1)+' / '+DUR+' '+tr('sec');
}
function tick(now){const dt=Math.min(.1,(now-last)/1000);last=now;if(active){if(playing){t+=dt*speed;if(t>=DUR){t=DUR;playing=false;sync()}}render()}requestAnimationFrame(tick)}
export function setActive(a){active=a;last=performance.now();if(a)resize()}
export function setT(x){t=x;resize();render()}
