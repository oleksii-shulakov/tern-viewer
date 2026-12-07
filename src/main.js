import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {makeThruster} from './thruster.js';
import * as launch from './launch.js';
import {t as tr,tt,initI18n} from './i18n.js';
const DUR=54, $=id=>document.getElementById(id);
const CAPTURE=new URLSearchParams(location.search).has('capture');
if(CAPTURE) document.body.classList.add('capture');
initI18n();
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:CAPTURE});
renderer.setPixelRatio(CAPTURE?1:Math.min(devicePixelRatio||1,2));
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(35,1,5,6000); scene.add(camera);
const controls=new OrbitControls(camera,canvas); controls.enableDamping=!CAPTURE; controls.dampingFactor=.08;
scene.add(new THREE.HemisphereLight(0xffffff,0x3a4452,1.0));
const key=new THREE.DirectionalLight(0xffffff,1.7); camera.add(key); camera.add(key.target);
key.position.set(.5,.9,.7); key.target.position.set(0,0,-1);
const fill=new THREE.DirectionalLight(0x9fb4d0,.5); fill.position.set(-1,-.6,-.8); scene.add(fill);
const root=new THREE.Group(); root.rotation.x=-Math.PI/2; scene.add(root);   // global (X,Y,Z)->three (X,Z,-Y)
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), sm=x=>{x=clamp(x);return x*x*(3-2*x)};
const seg=(t,a,b)=>sm((t-a)/(b-a));
function setup(man,buf){
  const P={};
  for(const p of man.parts){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buf,p.vOff,p.nV*3),3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf,p.iOff,p.nI),1));
    const m=new THREE.MeshStandardMaterial({color:p.color,roughness:.55,metalness:.08,flatShading:true,side:THREE.DoubleSide});
    const me=new THREE.Mesh(g,m); me.userData.base=p.opacity; me.userData.op=1; me.name=p.name; P[p.name]=me;
    if(p.name==='hull'){me.renderOrder=-1;}
  }
  const hullEdges=new THREE.LineSegments(new THREE.EdgesGeometry(P.hull.geometry,38),new THREE.LineBasicMaterial({color:0x9fb2c8,transparent:true,opacity:.28}));
  root.add(hullEdges);
  const unit=new THREE.Group(); root.add(unit);
  const loc=new THREE.Group(); loc.matrixAutoUpdate=false;
  const R=man.l2g; loc.matrix.set(...R[0],...R[1],...R[2],0,0,0,1); unit.add(loc);
  const sledG=new THREE.Group(),capG=new THREE.Group(),gxG=new THREE.Group(),smaG=new THREE.Group();
  loc.add(sledG,capG,gxG,smaG);
  const sledNames=['sled','pixhawk','pixports','rfd_pcb','rfd_can','rfd_hdr','rfd_sma','rp4td'];
  for(const [n,me] of Object.entries(P)){
    if(man.parts.find(p=>p.name===n).frame==='g') root.add(me);
    else if(sledNames.includes(n)) sledG.add(me);
    else if(n==='cap') capG.add(me);
    else if(n==='plugs_gx') gxG.add(me);
    else if(n==='plugs_sma') smaG.add(me);
    else loc.add(me);
  }
  return {P,unit,sledG,capG,gxG,smaG,hullEdges};
}
const get=u=>fetch(u).then(r=>{if(!r.ok)throw new Error('Missing file '+u+' (HTTP '+r.status+')');return r});
window.__scene=Promise.all([get('scene.json').then(r=>r.json()),get('scene.b64.txt').then(r=>r.text()).then(t=>{const bin=atob(t),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer})]).then(([man,buf])=>({man,buf}));
let sd;try{sd=await window.__scene}catch(e){const l=$('loading');if(l)l.textContent='⚠ '+e.message;throw e}
const S=setup(sd.man,sd.buf);
{const th=makeThruster(34);th.group.position.set(135,0,-38);th.group.rotation.z=Math.PI;th.prop.rotation.x=.4;root.add(th.group);}   // motor at the stern (X≈0 end), prop facing aft
const {P}=S;
// calmer palette: supports neutral grey, battery supports darker
for(const n of ['rib438','rib540']) P[n].material.color.set(0xaeb6c0);
for(const n of ['packrib170','packrib270','packrib350','packrib415']) P[n].material.color.set(0x6b7380);
// ---------- wires & antennas (global frame, mm) ----------
const wiresA=[],wiresB=[];
function wire(pts,r,c,grp){const cv=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)),false,'centripetal');
  const m=new THREE.Mesh(new THREE.TubeGeometry(cv,Math.max(48,pts.length*16),r,8,false),new THREE.MeshStandardMaterial({color:c,roughness:.5,metalness:0,transparent:true,opacity:0}));
  m.visible=false;root.add(m);grp.push(m);return m;}
// power: control module -> battery end
wire([[450,-66,82],[450,-69,70],[443,-50,53],[436,-32,49],[428,-18,52],[420,-8,56]],1.7,0xff4d4d,wiresA);
wire([[460,-66,82],[460,-69,68],[450,-48,50],[440,-30,46],[430,-16,49],[420,-12,55]],1.7,0x6b7380,wiresA);
// motor: control module -> stern thruster, along the hull floor
wire([[488,-66,82],[490,-69,66],[486,-58,40],[470,-44,20],[440,-38,12],[380,-36,11],[300,-36,11],[220,-36,11],[172,-33,10],[158,-22,5],[160,-8,-12],[162,-1,-30],[161,0,-37]],2.3,0xffc83d,wiresA);
// antenna cables + antennas on deck (appear after the lid is closed)
wire([[507,-52,83],[509,-56,96],[522,-55,112],[556,-44,118],[580,-33,124],[584,-30,130]],1.1,0xe3e8ee,wiresB);
wire([[519,-52,83],[521,-57,95],[536,-56,110],[570,-46,117],[596,-34,124],[600,-30,130]],1.1,0xe3e8ee,wiresB);
{const mw=new THREE.MeshStandardMaterial({color:0xe3e8ee,roughness:.4,metalness:.1,transparent:true,opacity:0}),mb=new THREE.MeshStandardMaterial({color:0x2b2f36,roughness:.5,transparent:true,opacity:0});
 for(const ax of [584,600]){
  const base=new THREE.Mesh(new THREE.CylinderGeometry(4.5,5.5,5,24),mb),whip=new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.8,90,12),mw),tip=new THREE.Mesh(new THREE.SphereGeometry(2.4,12,8),mw);
  for(const m of [base,whip,tip]){m.rotation.x=Math.PI/2;m.visible=false;root.add(m);wiresB.push(m)}
  base.position.set(ax,-30,130.5);whip.position.set(ax,-30,177);tip.position.set(ax,-30,222);}}
// ---------- UI state ----------
const ui={hull:'ghost',lid:true,pack:true,wires:true,xray:true,auto:true};
function setOp(me,v){ // v 0..1 multiplier
  const o=me.userData.base*v; const m=me.material; m.opacity=o; m.transparent=o<.999; m.depthWrite=o>.6; me.visible=o>.01;
}
const CAPT=[0,3.6,9,14.3,19,25.6,28.8,31,34.8,38,41], STEPT=[0,3.6,9,14.3,19,31,34.8,41];
// ---------- animation ----------
function apply(t){
  const {unit,sledG,capG,gxG,smaG}=S;
  // lid
  const lidIn=seg(t,35,37.6), lidFade=t>38.6?1-.78*seg(t,38.6,40.4):1;
  P.lid.position.z=100*(1-lidIn); setOp(P.lid,(ui.lid?1:0)*clamp((t-34.6)/.7)*lidFade);
  // ribs
  P.rib438.position.z=110*(1-seg(t,4.1,6.3)); P.rib540.position.z=110*(1-seg(t,6.1,8.3));
  setOp(P.rib438,clamp((t-3.6)/.6)); setOp(P.rib540,clamp((t-5.6)/.6));
  // unit stage -> install
  const down=seg(t,19,25), slide=seg(t,25.6,28.2), seat=seg(t,28.8,30.8);
  let dz=130-(130-7.5)*down; dz-=7.5*seat;
  unit.position.set(0,-17*(1-slide),dz);
  const uo=clamp((t-8.4)/.7);
  // sled
  sledG.position.z=150*(1-seg(t,9.4,13.6));
  // cap: straight approach then screw (right-hand helix: rotation = 2*pi*offset/pitch)
  const ap=seg(t,14.3,16.3), sc=clamp((t-16.3)/2.7), scs=sc*sc*(3-2*sc)*.35+sc*.65;
  const off=t<16.3?14+(55-14)*(1-ap):14*(1-scs);
  capG.position.z=off; capG.rotation.z=2*Math.PI*Math.min(off,14)/6;
  // plugs
  gxG.position.y=22*(1-seg(t,31.2,33.2)); smaG.position.y=18*(1-seg(t,32.2,34));
  const po=clamp((t-30.6)/.6);
  for(const n of ['tube','sockets']) setOp(P[n],uo*(n==='tube'?(ui.xray?.42:1):1));
  for(const n of ['cap','sled','pixhawk','pixports','rfd_pcb','rfd_can','rfd_hdr','rfd_sma','rp4td']) setOp(P[n],uo);
  setOp(P.plugs_gx,po); setOp(P.plugs_sma,po);
  // static
  const h=ui.hull; setOp(P.hull,h==='hidden'?0:h==='solid'?1:.13/P.hull.userData.base*P.hull.userData.base); S.hullEdges.visible=h==='ghost';
  P.hull.material.opacity=h==='solid'?1:h==='hidden'?0:.13; P.hull.material.transparent=h!=='solid'; P.hull.material.depthWrite=h==='solid'; P.hull.visible=h!=='hidden';
  for(const n of ['packrib170','packrib270','packrib350','packrib415','packplate','cells','bms']) setOp(P[n],ui.pack?1:0);
  const wo=ui.wires?clamp((t-33.6)/1):0, ao=ui.wires?clamp((t-37.6)/1.2):0;
  for(const w of wiresA){w.material.opacity=wo;w.visible=wo>.01;}
  for(const w of wiresB){w.material.opacity=ao;w.visible=ao>.01;}
}
// ---------- camera ----------
const K=[[0,-25,22,900,373,0,70],[3.6,-20,26,760,373,0,70],[6,-20,30,430,490,0,40],[9,18,24,400,494,0,195],[13,35,20,340,494,0,195],[17,48,22,310,520,0,205],
 [19.5,30,25,420,494,0,150],[25,25,30,340,494,0,100],[29,18,28,270,494,10,92],[31.5,8,20,240,490,-30,85],[35,-5,24,270,490,-30,85],[36.5,-25,28,700,373,0,70],[41,-30,30,640,373,0,70],
 [44,60,28,640,373,0,70],[47,150,28,640,373,0,70],[50,240,28,640,373,0,70],[54,330,28,640,373,0,70]];
const cr=(a,b,c,d,u)=>.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u);
function camAt(t){
  let i=0; while(i<K.length-2&&t>=K[i+1][0]) i++;
  const a=K[i],b=K[i+1],u=clamp((t-a[0])/(b[0]-a[0])),p0=K[Math.max(i-1,0)],p3=K[Math.min(i+2,K.length-1)];
  const v=[]; for(let c=1;c<7;c++) v.push(cr(p0[c],a[c],b[c],p3[c],u));
  const az=v[0]*Math.PI/180,el=v[1]*Math.PI/180,d=v[2];
  const gx=v[3]+d*Math.sin(az)*Math.cos(el), gy=v[4]-d*Math.cos(az)*Math.cos(el), gz=v[5]+d*Math.sin(el);
  camera.position.set(gx,gz,-gy); controls.target.set(v[3],v[5],-v[4]); camera.lookAt(controls.target);
}
// ---------- loop & UI ----------
let t=0,playing=!CAPTURE,speed=1,last=performance.now();
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
addEventListener('resize',resize);
controls.addEventListener('start',()=>{if(ui.auto){ui.auto=false;syncUI();}});
function render(){ apply(t); if(ui.auto) camAt(t); controls.update(); renderer.render(scene,camera);
  let ci=-1;CAPT.forEach((x,i)=>{if(t>=x)ci=i}); $('cap').textContent=ci>=0?tt('capA',ci):'';
  {let si=0;STEPT.forEach((x,i)=>{if(t>=x)si=i});const sel=$('steps');if(document.activeElement!==sel&&sel.selectedIndex!==si)sel.selectedIndex=si;} $('seek').value=t*100; $('tm').textContent=t.toFixed(1)+' / '+DUR+' '+tr('sec'); }
function tick(now){const dt=Math.min(.1,(now-last)/1000);last=now;
  if(mode!=='asm'){requestAnimationFrame(tick);return}
  if(playing){t+=dt*speed; if(t>=DUR){t=DUR;playing=false;syncUI();}}
  render(); requestAnimationFrame(tick);}
function syncUI(){ $('play').textContent=playing?'⏸':'▶'; $('autocam').classList.toggle('on',ui.auto);
  document.querySelectorAll('[data-hull]').forEach(b=>b.classList.toggle('on',b.dataset.hull===ui.hull));
  for(const k of ['lid','pack','wires']) $(k).checked=ui[k]; }
$('play').onclick=()=>{ if(t>=DUR-.01) t=0; playing=!playing; syncUI(); };
$('seek').max=DUR*100; $('seek').oninput=e=>{t=e.target.value/100;};
$('speed').onchange=e=>{speed=+e.target.value;};
$('autocam').onclick=()=>{ui.auto=!ui.auto;syncUI();};
document.querySelectorAll('[data-hull]').forEach(b=>b.onclick=()=>{ui.hull=b.dataset.hull;syncUI();});
for(const k of ['lid','pack','wires']) $(k).onchange=e=>{ui[k]=e.target.checked;};
$('steps').onchange=e=>{t=+e.target.value;ui.auto=true;syncUI();e.target.blur();};
let mode='asm';
async function setMode(m){mode=m;document.body.dataset.mode=m;document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('on',b.dataset.mode===m));
  if(m==='lau'){await launch.init(CAPTURE);launch.setActive(true)}else{launch.setActive(false);resize()}}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
syncUI(); resize();
window.__setT=x=>{if(mode==='lau')launch.setT(x);else{t=x;resize();render();}};
if(CAPTURE){render();} else requestAnimationFrame(tick);
const m0=new URLSearchParams(location.search).get('mode')||'asm'; await setMode(m0); window.__ready=true;
$('loading').remove();
