# module envelopes (local frame) for clash checks
import numpy as np, trimesh, pickle, manifold3d as m3
from build2 import cube, ycyl, tm, M
import build2 as B
par=pickle.load(open('par2.pkl','rb'))
XR,ZR,RXX0,RXZ0=B.XR,B.ZR,B.RXX0,B.RXZ0
env={}
env['pixhawk']=cube(-22,22,-2.9,9.5,8.0,92.8)
env['pixhawk_plugs']=cube(-21,21,9.5,16.0,10.0,56.0)               # JST-GH plug stack (conservative zone)
env['rfd_pcb']=cube(XR,XR+30,-9.9,-8.9,ZR,ZR+42.5)
env['rfd_can']=cube(XR+3.0,XR+27.0,-15.4,-9.9,ZR+10,ZR+36.5)
for u in (4.8,25.0):
    env['rfd_sma_%d'%u]=M.cylinder(15.2+12,4.2,4.2,32).translate([XR+u,-12.4,ZR+42.5]) if False else None
env={k:v for k,v in env.items() if v is not None}
for u in (4.8,25.0):
    # jack (15.2 long) + mating pigtail plug (12 more), axis along +z at y=-12.4
    cyl=M.cylinder(27.2,4.2,4.2,32)                       # along +z
    env['rfd_sma_%d'%u]=cyl.translate([XR+u,-12.4,ZR+42.5])
env['rfd_header']=cube(XR+4.5,XR+25.5,-18.5,-8.9,ZR-9.0,ZR+6.0)
env['rp4td']=cube(RXX0,RXX0+16.3,-11.1,-7.1,RXZ0,RXZ0+23.7)
for z in B.GX: env['gx16_stub_%d'%z]=ycyl(9.6,0,z,18.0,32.0)+ycyl(11.0,0,z,30.0,32.0)
for z in B.SMA: env['sma_stub_%d'%z]=ycyl(5.5,0,z,24.0,32.0)
pickle.dump({k:tm(v) for k,v in env.items()},open('env2.pkl','wb'))
print(list(env))
