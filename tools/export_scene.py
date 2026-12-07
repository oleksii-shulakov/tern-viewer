import numpy as np, trimesh, pickle, json, manifold3d as m3, sys
sys.path.insert(0,'/home/claude/work/box')
M=m3.Manifold
def tm(mf):
    me=mf.to_mesh(); return trimesh.Trimesh(np.asarray(me.vert_properties)[:,:3].astype(float),np.asarray(me.tri_verts),process=False)
def cube(x0,x1,y0,y1,z0,z1): return M.cube((x1-x0,y1-y0,z1-z0)).translate([x0,y0,z0])
def zcyl(r,x,y,z0,z1,seg=48): return M.cylinder(z1-z0,r,r,seg).translate([x,y,z0])
def ycyl(r,x,z,y0,y1,seg=48): return M.cylinder(y1-y0,r,r,seg).rotate([-90,0,0]).translate([x,y0,z])
def hexp(r,x,z,y0,y1): return M.cylinder(y1-y0,r,r,6).rotate([-90,0,0]).translate([x,y0,z])
parts=[]   # dict(name,frame,color,mesh,opacity)
def add(name,frame,color,mesh,**kw): parts.append(dict(name=name,frame=frame,color=color,mesh=mesh,**kw))
L=lambda p:trimesh.load(p)
add('hull','g','#d9dde2',L('/home/claude/work/Hull_V23_assembled_single.stl'))
add('lid','g','#c9ced6',L('/home/claude/work/lid/out/TERN_lid_assembled_preview.stl'))
for x in (170,270,350,415): add('packrib%d'%x,'g','#f58518',L('/home/claude/work/box/out/TERN_pack_rib_x%d.stl'%x))
rb=pickle.load(open('/home/claude/work/box/ribs2.pkl','rb'))
for x in (438,540): add('rib%d'%x,'g','#e8453c',rb[x])
# battery: holder plate + 24 cells + BMS (global)
pl=L('/home/claude/work/holders/out/holder_plate_2x12.stl'); pl.apply_translation([140,-26.2,26]); add('packplate','g','#9aa3ad',pl)
cells=None
for i in range(12):
    for j in range(2):
        c=tm(zcyl(10.85,140+3+11.6+i*23.2,-26.2+3+11.6+j*23.2,26.5,96.5,32))
        cells=c if cells is None else trimesh.util.concatenate([cells,c])
add('cells','g','#3b82c4',cells)
add('bms','g','#2b2f36',tm(cube(143,218,-24,24,97.5,107.5)))
# box (local frame)
tube,cap,sled=pickle.load(open('/home/claude/work/box/parts2_local.pkl','rb'))
add('tube','l','#8fb8de',tube,opacity=0.55); add('cap','l','#f2a33a',cap); add('sled','l','#e9e4d8',sled)
XR,ZR,RXX0,RXZ0=-23.5,29.0,7.0,33.0
add('pixhawk','l','#2d3238',tm(cube(-22,22,-2.9,9.5,8.0,92.8)),grp='sled')
ports=None
for k in range(5):
    b=tm(cube(-17+k*8.5,-17+k*8.5+6.5,9.5,13.0,14+k*9,22+k*9)); ports=b if ports is None else trimesh.util.concatenate([ports,b])
add('pixports','l','#d8d8d8',ports,grp='sled')
add('rfd_pcb','l','#1f8a4c',tm(cube(XR,XR+30,-9.9,-8.9,ZR,ZR+42.5)),grp='sled')
add('rfd_can','l','#b9bec5',tm(cube(XR+3,XR+27,-15.4,-9.9,ZR+10,ZR+36.5)),grp='sled')
add('rfd_hdr','l','#15181c',tm(cube(XR+4.5,XR+25.5,-18.5,-8.9,ZR-9.0,ZR+6.0)),grp='sled')
sj=None
for u in (4.8,25.0):
    b=tm(zcyl(3.2,XR+u,-12.4,ZR+42.5,ZR+57.7)); sj=b if sj is None else trimesh.util.concatenate([sj,b])
add('rfd_sma','l','#d4a73a',sj,grp='sled')
add('rp4td','l','#24476b',tm(cube(RXX0,RXX0+16.3,-11.1,-7.1,RXZ0,RXZ0+23.7)),grp='sled')
GX=(24.0,57.0); SMA=(75.5,88.5)
sock=None
for z in GX:
    b=tm(ycyl(8.0,0,z,18.0,37.0)+ycyl(10.2,0,z,35.0,37.0)+hexp(9.6,0,z,29.0,32.0))
    sock=b if sock is None else trimesh.util.concatenate([sock,b])
for z in SMA:
    sock=trimesh.util.concatenate([sock,tm(ycyl(3.3,0,z,24.0,37.0)+hexp(5.5,0,z,29.0,31.5))])
add('sockets','l','#c9a227',sock,grp='box')
pg=None
for z in GX:
    b=tm(ycyl(11.5,0,z,37.0,67.0)+ycyl(7.5,0,z,36.0,37.2)+ycyl(4.0,0,z,67.0,83.0)); pg=b if pg is None else trimesh.util.concatenate([pg,b])
add('plugs_gx','l','#1b1d21',pg,grp='plug')
ps=None
for z in SMA:
    b=tm(ycyl(5.0,0,z,37.0,59.0)+ycyl(2.6,0,z,59.0,69.0)); ps=b if ps is None else trimesh.util.concatenate([ps,b])
add('plugs_sma','l','#6b7078',ps,grp='plug')
# write
bin=bytearray(); man=[]
for p in parts:
    m=p['mesh'];  v=np.round(np.asarray(m.vertices,float),3); f=np.asarray(m.faces)
    t=trimesh.Trimesh(v,f,process=True); t.remove_unreferenced_vertices()
    v=t.vertices.astype(np.float32); f=t.faces.astype(np.uint32)
    o=dict(name=p['name'],frame=p['frame'],color=p['color'],opacity=p.get('opacity',1.0),grp=p.get('grp'),
           vOff=len(bin),nV=len(v)); bin+=v.tobytes()
    o['iOff']=len(bin); o['nI']=f.size; bin+=f.tobytes(); man.append(o)
    print(p['name'],len(v),len(f))
open('assets/scene.bin','wb').write(bytes(bin))
json.dump(dict(parts=man,l2g=[[0,0,1,431],[0,-1,0,16.5],[1,0,0,82.5]]),open('assets/scene.json','w'))
print('bin MB',len(bin)/1e6)
