import numpy as np, trimesh, pickle, manifold3d as m3, shapely
from shapely.geometry import box as sbox, Point, MultiPolygon
from shapely.geometry.polygon import orient
M=m3.Manifold; CS=m3.CrossSection
polys=pickle.load(open('/home/claude/work/holders/polys.pkl','rb')); keys=np.array(sorted(polys))
X0,C,ZC=431.0,16.5,82.5; Ro=33.5; Rc=33.8; DEPTH=7.0; HALF=37.0; T=9.0
ZT=ZC-Ro+DEPTH
def toM(t): return m3.Manifold(m3.Mesh(np.asarray(t.vertices,dtype=np.float32),np.asarray(t.faces,dtype=np.uint32)))
def tm(mf):
    me=mf.to_mesh(); return trimesh.Trimesh(np.asarray(me.vert_properties)[:,:3].astype(float),np.asarray(me.tri_verts),process=False)
def near(x): return int(keys[np.abs(keys-x).argmin()])
def prism_x(pts,x0,x1):
    p=np.asarray(pts,float); a=0.5*np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]); p=p if a>0 else p[::-1]
    return M.extrude(CS([p]),x1-x0).transform(np.array([[0,0,1,x0],[1,0,0,0],[0,1,0,0]],float))
def rib(xc):
    cav=polys[near(xc-T/2)].buffer(-0.8).intersection(polys[near(xc+T/2)].buffer(-0.8))
    reg=cav.intersection(sbox(C-HALF,-5,C+HALF,ZT)).difference(Point(C,ZC).buffer(Rc,resolution=64))
    if isinstance(reg,MultiPolygon): reg=max(reg.geoms,key=lambda g:g.area)
    reg=orient(reg,1.0)
    rings=[np.asarray(reg.exterior.coords)[:-1]]+[np.asarray(i.coords)[:-1][::-1] for i in reg.interiors]
    mf=M.extrude(CS(rings),T).transform(np.array([[0,0,1,xc-T/2],[1,0,0,0],[0,1,0,0]],float))
    # circumferential groove for a cable tie (3.6 mm wide), radius 33.8..35.8 around the tube, open at the rim
    ring=Point(C,ZC).buffer(35.8,resolution=64).difference(Point(C,ZC).buffer(Rc-0.01,resolution=64)).intersection(sbox(C-60,-5,C+60,ZT+5))
    if isinstance(ring,MultiPolygon): ring=max(ring.geoms,key=lambda q:q.area)
    ring=orient(ring,1.0)
    g=M.extrude(CS([np.asarray(ring.exterior.coords)[:-1]]+[np.asarray(i.coords)[:-1][::-1] for i in ring.interiors]),4.4).transform(np.array([[0,0,1,xc-2.2],[1,0,0,0],[0,1,0,0]],float))
    mf=mf-g
    return tm(mf)
ribs={438:rib(438.0),540:rib(540.0)}
G,GE=pickle.load(open('G2.pkl','rb'))
hull=trimesh.load('/home/claude/work/Hull_V23_assembled_single.stl'); H=toM(hull)
for x,t in ribs.items():
    print('rib',x,'wt',t.is_watertight,t.extents.round(1),'%.1f g'%(t.volume*1.27e-3),'∩hull %.2f'%(toM(t)^H).volume(),'∩tube %.2f'%(toM(t)^toM(G['tube'])).volume(),'∩cap %.2f'%(toM(t)^toM(G['cap'])).volume())
    # gap rib top/cradle to tube
    pts,_=trimesh.sample.sample_surface(G['tube'],20000)
    from trimesh.proximity import closest_point
    sub=t
    d=np.abs(closest_point(sub,pts[(pts[:,0]>x-T/2-3)&(pts[:,0]<x+T/2+3)])[1]); print('   tube–rib min distance %.2f mm'%d.min())
pickle.dump(ribs,open('ribs2.pkl','wb'))
print('ZT',ZT,'cradle half-width at rim %.1f'%np.sqrt(Rc**2-(ZC-ZT)**2))
