import * as THREE from 'three';
// Schematic underwater thruster (axis = +X toward stern, up = +Z). Local origin = motor axis at the rear end of the body.
export function makeThruster(gap=22){
  const g=new THREE.Group(), mk=(c,r,m)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
  const metal=mk(0x7b8591,.32,.8), dark=mk(0x20242b,.55,.3), orange=mk(0xf2a33a,.55,0), blade=mk(0xdfe4ea,.4,.1);
  const cylX=(r,len,x0,mat)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,40),mat);m.rotation.z=-Math.PI/2;m.position.x=x0+len/2;return m};
  g.add(cylX(21,75,0,metal),cylX(19,10,-10,dark),cylX(6,16,-26,dark),cylX(12,18,75,metal));
  const prop=new THREE.Group(); prop.position.x=84;
  prop.add(cylX(10,16,-8,dark));
  for(let k=0;k<4;k++){const pv=new THREE.Group(); pv.rotation.x=k*Math.PI/2;
    const b=new THREE.Mesh(new THREE.BoxGeometry(2.2,30,13),blade); b.position.y=24; b.rotation.y=.55; pv.add(b); prop.add(pv);}
  g.add(prop);
  const lp=[[44,-12],[46,-13],[48,-12],[48,12],[46,13],[44,12]].map(([r,y])=>new THREE.Vector2(r,y));
  const duct=new THREE.Mesh(new THREE.LatheGeometry(lp,64),orange); duct.material.side=THREE.DoubleSide; duct.rotation.z=-Math.PI/2; duct.position.x=88; g.add(duct);
  for(let k=0;k<3;k++){const pv=new THREE.Group(); pv.rotation.x=(90+120*k)*Math.PI/180; const s=new THREE.Mesh(new THREE.BoxGeometry(5,24,4),orange); s.position.set(70,33,0); pv.add(s); g.add(pv);}
  const strut=new THREE.Mesh(new THREE.BoxGeometry(34,6,gap+2),orange); strut.position.set(36,0,21+(gap+2)/2-1); g.add(strut);
  const base=new THREE.Mesh(new THREE.BoxGeometry(60,30,3),orange); base.position.set(36,0,21+gap-1.5); g.add(base);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(40,40),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
  disc.rotation.y=Math.PI/2; disc.position.x=86; g.add(disc);
  return {group:g,prop,disc};
}
