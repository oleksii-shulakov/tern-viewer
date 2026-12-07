import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {makeThruster} from './thruster.js';
import * as launch from './launch.js';
const DUR=54, $=id=>document.getElementById(id);
const CAPTURE=new URLSearchParams(location.search).has('capture');
if(CAPTURE) document.body.classList.add('capture');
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
window.__scene=Promise.all([fetch('scene.json').then(r=>r.json()),fetch('scene.b64.txt').then(r=>r.text()).then(t=>{const bin=atob(t),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer})]).then(([man,buf])=>({man,buf}));
const sd=await window.__scene;const S=setup(sd.man,sd.buf);
{const th=makeThruster(22);th.group.position.set(612,0,-38);th.prop.rotation.x=.4;root.add(th.group);}
const {P}=S;
// ---------- UI state ----------
const ui={hull:'ghost',lid:true,pack:true,xray:true,auto:true};
function setOp(me,v){ // v 0..1 multiplier
  const o=me.userData.base*v; const m=me.material; m.opacity=o; m.transparent=o<.999; m.depthWrite=o>.6; me.visible=o>.01;
}
const CAP=[[0,'Корпус V23 (прозорий): АКБ 4S6P стоїть на ребрах x170…415'],[3.6,'1 · Вклеюємо нові ребра x438 і x540 (колиски Ø67)'],[9,'2 · Плата з Pixhawk, RFD868x і RP4TD заходить у трубу по напрямних'],
 [14.3,'3 · Кришка: підхід і закручування (≈2,3 оберта)'],[19,'4 · Бокс опускається в проріз по центру'],[25.6,'5 · Зсув на 17 мм убік від борту з рознімачами'],[28.8,'6 · Опускання в колиски ребер (далі стяжки 3,6×300)'],
 [31,'7 · Ответні рознімачі: GX16 ×2 (вільно 46 мм) і SMA ×2 (32 мм)'],[34.8,'8 · Кришка корпусу на місці'],[41,'Готово · крутіть мишкою, повзунок — перемотування']];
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
  const c=[...CAP].reverse().find(x=>t>=x[0]); $('cap').textContent=c?c[1]:''; $('seek').value=t*100; $('tm').textContent=t.toFixed(1)+' / '+DUR+' с'; }
function tick(now){const dt=Math.min(.1,(now-last)/1000);last=now;
  if(mode!=='asm'){requestAnimationFrame(tick);return}
  if(playing){t+=dt*speed; if(t>=DUR){t=DUR;playing=false;syncUI();}}
  render(); requestAnimationFrame(tick);}
function syncUI(){ $('play').textContent=playing?'⏸':'▶'; $('autocam').classList.toggle('on',ui.auto);
  document.querySelectorAll('[data-hull]').forEach(b=>b.classList.toggle('on',b.dataset.hull===ui.hull));
  for(const k of ['lid','pack','xray']) $(k).checked=ui[k]; }
$('play').onclick=()=>{ if(t>=DUR-.01) t=0; playing=!playing; syncUI(); };
$('seek').max=DUR*100; $('seek').oninput=e=>{t=e.target.value/100;};
$('speed').onchange=e=>{speed=+e.target.value;};
$('autocam').onclick=()=>{ui.auto=!ui.auto;syncUI();};
document.querySelectorAll('[data-hull]').forEach(b=>b.onclick=()=>{ui.hull=b.dataset.hull;syncUI();});
for(const k of ['lid','pack','xray']) $(k).onchange=e=>{ui[k]=e.target.checked;};
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{t=+b.dataset.t;ui.auto=true;syncUI();});
let mode='asm';
async function setMode(m){mode=m;document.body.dataset.mode=m;document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('on',b.dataset.mode===m));
  if(m==='lau'){await launch.init(CAPTURE);launch.setActive(true)}else{launch.setActive(false);resize()}}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
syncUI(); resize();
window.__setT=x=>{if(mode==='lau')launch.setT(x);else{t=x;resize();render();}};
if(CAPTURE){render();} else requestAnimationFrame(tick);
const m0=new URLSearchParams(location.search).get('mode')||'asm'; await setMode(m0); window.__ready=true;
$('loading').remove();
