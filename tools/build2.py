import numpy as np, trimesh, pickle, manifold3d as m3
M=m3.Manifold; CS=m3.CrossSection
def tm(mf):
    me=mf.to_mesh(); v=np.asarray(me.vert_properties)[:,:3].astype(float)
    return trimesh.Trimesh(v,np.asarray(me.tri_verts),process=False)
def cyl(r,z0,z1,seg=96): return M.cylinder(z1-z0,r,r,seg).translate([0,0,z0])
def cube(x0,x1,y0,y1,z0,z1): return M.cube((x1-x0,y1-y0,z1-z0)).translate([x0,y0,z0])
def ycyl(r,x,z,y0,y1,seg=48):   # cylinder along local +y from y0 to y1, centre (x,z)
    return M.cylinder(y1-y0,r,r,seg).rotate([-90,0,0]).translate([x,y0,z])
def ccw(p):
    p=np.asarray(p,float); a=0.5*np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]); return p if a>0 else p[::-1]
def prism_x(pts_yz,x0,x1):       # profile given as (y,z) points, extruded along x
    mf=M.extrude(CS([ccw(pts_yz)]),x1-x0)
    return mf.transform(np.array([[0,0,1,x0],[1,0,0,0],[0,1,0,0]],float))
# ---- parameters (local frame: axis = z, pad direction = +y, across = x) ----
L=126.0; Ro=33.5; Rm=30.0; Rs=27.0
P=6.0; d=1.4; Rp=26.6; clr=0.4
def cam(Rmin,dd):
    th=np.arange(0,360,3); g=np.where(th<84,th/84.,np.where(th<134,1.,np.where(th<218,1-(th-134)/84.,0.)))
    r=Rmin+dd*g; a=np.radians(th); return np.c_[r*np.cos(a),r*np.sin(a)]
def thread(Rmin,dd,za,zb):
    h=zb-za; tw=360*h/P; ph=np.radians(360*za/P); p=cam(Rmin,dd)
    R=np.array([[np.cos(ph),-np.sin(ph)],[np.sin(ph),np.cos(ph)]]); p=p@R.T
    return M.extrude(CS([p]),h,n_divisions=int(tw/9)+1,twist_degrees=tw).translate([0,0,za])

# layout constants (local frame)
YF=Ro+2.8                      # outer pad face (36.3)
YN=32.0                        # inner flat of the niche (wall 4.3)
GX=(24.0,57.0)                 # GX16 centres along z
SMA=(75.5,88.5)                # SMA bulkhead centres along z
# plate / sled
PX=25.2; PY0,PY1=-5.9,-2.9; PZ0,PZ1=4.4,101.0
XR,ZR=-23.5,29.0               # RFD868x PCB corner (u->+x, v->+z)
RXX0,RXZ0=7.0,33.0             # RP4TD corner
# ---------------- TUBE ----------------
body=cyl(Ro,0,L)
pad=prism_x([(26,3),(28,3),(YF,3+(YF-28)),(YF,98),(26,98)],-16,16)   # pad block, 45deg lower slope
body=body+pad
bore=cyl(Rm,4,99)+M.cylinder(3.0,Rm,Rs,96).translate([0,0,99])+cyl(Rs,102,112)+thread(Rp+clr,d,112,L+0.5)
niche=prism_x([(24,8),(YN,8),(YN,94),(25,101),(24,101)],-13,13)           # flat seat for connector nuts, 45deg roof
tube=body-bore-niche
# plate guide rails (both sides), slot 3.5 for plate 3.0, lips 1.5
def rail(s):
    blk=cube(24.0,31.0,-7.65,-1.15,4,102)
    slot=cube(23.9,25.6,-6.15,-2.65,3.9,102.1)
    r=blk-slot
    # lead-in chamfers at the open (aft) end
    r=r-prism_x([(-2.65,99.8),(-1.65,102.05),(-2.65,102.05)],23.9,25.7)
    r=r-prism_x([(-6.15,99.8),(-7.15,102.05),(-6.15,102.05)],23.9,25.7)
    if s<0: r=r.mirror([1,0,0])
    return r
tube=tube+rail(1)+rail(-1)
# panel holes
for z in GX: tube=tube-ycyl(8.1,0,z,20,40)
for z in SMA: tube=tube-ycyl(3.3,0,z,20,40)
# lock hole (M3 self-tap pilot) in collar end face on the pad side
tube=tube-M.cylinder(9,1.3,1.3,32).translate([0,30.7,L-9])
# ---------------- CAP (unchanged geometry) ----------------
Rf=34.0; Tf=5.0
core=cyl(Rp-0.2,L-24,L)
core=core+cyl(Rp,L-14,L)
th=thread(Rp,d,L-13,L-1)
flange=cyl(Rf,L,L+Tf)
cap=core+th+flange
for s in (16.5,21.5):
    z0=L-s-1.5; cap=cap-(cyl(Rp+1,z0,z0+3.0)-cyl(Rp-0.2-1.4,z0-0.1,z0+3.1))
cap=cap-cyl(21.0,L-24-0.1,L+1.0)
cap=cap+cube(-4,4,-27,27,L+Tf,L+Tf+7)
arc=list(np.linspace(65,115,26))
pts_in=[(29.0*np.cos(np.radians(a)),29.0*np.sin(np.radians(a))) for a in arc]
pts_out=[(32.4*np.cos(np.radians(a)),32.4*np.sin(np.radians(a))) for a in arc[::-1]]
slot=M.extrude(CS([np.array((pts_in+pts_out)[::-1])]),Tf+2).translate([0,0,L-1])
cap=cap-slot
# ---------------- SLED (vertical plate in the tube) ----------------
plate=cube(-PX,PX,PY0,PY1,PZ0,PZ1)
# Pixhawk 6C: bottom face on the FRONT (+y) side, Pixhawk z-range [8,92.8], connector block toward the closed end
PXZ0=8.0; PXZ1=PXZ0+84.8
holes=[(sx*16.0,PXZ0+13.8+k*60.0) for sx in (-1,1) for k in (0,1)]
for hx,hz in holes:
    plate=plate-ycyl(1.25,hx,hz,PY0-1,PY1+1)                 # clearance for M2
    plate=plate-ycyl(2.25,hx,hz,PY0-1,PY0+1.2)               # head counterbore from the back
# RFD868x seats: 3 pillars (3 mm) with M2.5 self-tap pilot holes
rfd_holes=[(XR+2.5,ZR+2.5),(XR+27.5,ZR+2.5),(XR+15.0,ZR+40.2)]
for hx,hz in rfd_holes:
    plate=plate+ycyl(2.7,hx,hz,PY0-3.0,PY0+0.01)
    plate=plate-ycyl(1.05,hx,hz,PY0-3.1,PY0+2.0)
# RP4TD seat: 4 standoff pads, 2 end hooks (snap), 2 side stops
rx_w,rx_l=16.3,23.7
rx0x,rx1x=RXX0,RXX0+rx_w; rx0z,rx1z=RXZ0,RXZ0+rx_l
for ax in (rx0x+1.0,rx1x-4.0):
    for az in (rx0z+1.0,rx1z-4.0):
        plate=plate+cube(ax,ax+3.0,PY0-1.2,PY0+0.01,az,az+3.0)
hk_h=1.2+4.0+0.25+0.8
for zend in (-1,1):
    zz0=rx0z-1.5 if zend<0 else rx1z+0.3
    plate=plate+cube(rx0x+3,rx1x-3,PY0-hk_h,PY0+0.01,zz0,zz0+1.2)
    lz0=rx0z-1.5 if zend<0 else rx1z-0.6
    plate=plate+cube(rx0x+3,rx1x-3,PY0-hk_h,PY0-hk_h+0.8,lz0,lz0+2.1)
# cable pass-through slots at the aft end (coax pigtails / harness)
for x0_,x1_ in ((-22.5,-18.5),(-1.5,2.5),(8.5,12.5)):
    plate=plate-cube(x0_,x1_,PY0-1,PY1+1,95.6,98.6)
sled=plate
pickle.dump(dict(L=L,Ro=Ro,Rm=Rm,YF=YF,YN=YN,GX=GX,SMA=SMA,PX=PX,PXZ0=PXZ0,XR=XR,ZR=ZR,RXX0=RXX0,RXZ0=RXZ0,holes=holes,rfd_holes=rfd_holes),open('par2.pkl','wb'))
print('status',tube.status(),cap.status(),sled.status())
tube_t=tm(tube); cap_t=tm(cap); sled_t=tm(sled)
for n,t in (('tube',tube_t),('cap',cap_t),('sled',sled_t)):
    print(n,len(t.faces),'wt',t.is_watertight,t.extents.round(1),'vol %.0f mm3  %.1f g'%(t.volume,t.volume*1.27e-3))
pickle.dump((tube_t,cap_t,sled_t),open('parts2_local.pkl','wb'))
