import numpy as np, trimesh, pickle, manifold3d as m3
from shapely.geometry import Point, MultiPoint, box as sbox
from shapely import affinity
M=m3.Manifold
tube,cap,sled=pickle.load(open('parts2_local.pkl','rb')); env=pickle.load(open('env2.pkl','rb'))
def toM(t): return m3.Manifold(m3.Mesh(np.asarray(t.vertices,dtype=np.float32),np.asarray(t.faces,dtype=np.uint32)))
X0,C,ZC=431.0,16.5,82.5
def to_global(t,c=C,zc=ZC,x0=X0):
    g=t.copy(); v=g.vertices
    g.vertices=np.c_[x0+v[:,2], c-v[:,1], zc+v[:,0]]
    return g
G={n:to_global(t) for n,t in (('tube',tube),('cap',cap),('sled',sled))}
GE={k:to_global(t) for k,t in env.items()}
hull=trimesh.load('/home/claude/work/Hull_V23_assembled_single.stl'); H=toM(hull)
print('winding check: tube volume sign',G['tube'].volume>0)
for n,t in G.items(): print(n,'∩hull mm3 %.2f'%(toM(t)^H).volume(),'bounds',t.bounds.round(1).tolist())
for k,t in GE.items():
    if k in ('rfd_pcb','rfd_header'): continue
    print('  module',k,'∩hull %.2f'%(toM(t)^H).volume())
# gaps (cross-section based, vectorised): distance from surface samples to the cavity boundary slice nearest in x
import shapely
polys=pickle.load(open('/home/claude/work/holders/polys.pkl','rb')); keys=np.array(sorted(polys))
def gap(t,n=20000):
    pts,_=trimesh.sample.sample_surface(t,n)
    kk=keys[np.abs(keys[None,:]-pts[:,0:1]).argmin(1)]
    best=np.full(len(pts),1e9)
    for k in np.unique(kk):
        sel=kk==k; P=polys[k]
        pp=shapely.points(pts[sel,1],pts[sel,2])
        dd=shapely.distance(P.exterior,pp); ins=shapely.contains(P,pp)
        best[sel]=np.where(ins,dd,-dd)
    i=best.argmin(); return best.min(),pts[i]
for n in ('tube','cap'):
    g,p=gap(G[n]); print(n,'→hull min gap %.2f mm at (x=%.0f, y=%.0f, z=%.0f)'%(g,*p))
# mating-plug clearance cylinders (global): from the pad face (Y=C-YF) toward -Y
YF=36.3
def plug(xg,r,length):
    cy=M.cylinder(length,r,r,48).rotate([90,0,0])      # along -y after rotate? check below
    return cy
# build plug cylinders explicitly: axis along -Y, start at Y0=C-YF
def ycyl_neg(r,xg,zg,y0,length):
    mf=M.cylinder(length,r,r,48).rotate([90,0,0])   # +z -> -y
    return mf.translate([xg,y0,zg])
Y0=C-YF
for z,name in ((24.0,'GX16-1'),(57.0,'GX16-2')):
    pl=ycyl_neg(11.5,X0+z,ZC,Y0,46.0); print(name,'plug R11.5 L46 ∩hull %.2f mm3'%(pl^H).volume(), ' L42:',round((ycyl_neg(11.5,X0+z,ZC,Y0,42.0)^H).volume(),2))
for z,name in ((75.5,'SMA-1'),(88.5,'SMA-2')):
    pl=ycyl_neg(5.0,X0+z,ZC,Y0,32.0); print(name,'plug R5 L32 ∩hull %.2f mm3'%(pl^H).volume())
# plug-plug (GX16-2 vs SMA-1) in plan: centre distance vs radii
print('GX16-2 / SMA-1 centre dist %.1f vs radii %.1f'%(75.5-57.0,11.5+5.0))
pickle.dump((G,GE),open('G2.pkl','wb'))
# ---- insertion checks ----
O,R=pickle.load(open('/home/claude/work/lid/OR.pkl','rb'))
print('O bounds',[round(v,1) for v in O.bounds])
unit=trimesh.util.concatenate([G['tube'],G['cap']])
def footprint(t,shift=0.0,zmin=None):
    v=t.vertices if zmin is None else t.vertices[t.vertices[:,2]>zmin]
    return MultiPoint(np.c_[v[:,0],v[:,1]+shift]).convex_hull
cins=-0.5
fp=footprint(unit,cins-C)
print('LOWERING at c=%.1f: footprint inside O: %s'%(cins,O.contains(fp)),' min margin %.2f mm'%(O.exterior.distance(fp.exterior) if O.contains(fp) else -1),' uncovered %.1f mm2'%fp.difference(O).area)
for zs in (88,90,92):
    # unit shifted down so that centre z = zs ; part above the deck plane z>119.7 must stay in O while sliding
    dz=zs-ZC; ok=True; mn=99
    for c in np.arange(cins,C+0.01,1.0):
        v=unit.vertices; sel=v[:,2]+dz>119.7
        if sel.sum()==0: continue
        p=MultiPoint(np.c_[v[sel,0],v[sel,1]+(c-C)]).convex_hull
        if not O.contains(p): ok=False
        else: mn=min(mn,O.exterior.distance(p.exterior))
    print('slide at zc=%.0f (top %.1f): part above deck stays in opening: %s (min margin %.2f)'%(zs,unit.bounds[1][2]+dz,ok,mn if ok else -1))
