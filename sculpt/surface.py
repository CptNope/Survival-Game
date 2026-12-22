"""Reduce the dense TRELLIS surface before bringing it into Blender."""
from pathlib import Path
import itertools
import numpy as np
from scipy import ndimage as ndi
folder=Path(__file__).resolve().parent
cache=folder.parent/'checks/cloud.npy'
if cache.exists() and cache.stat().st_mtime >= (folder/'trellis.obj').stat().st_mtime:
    points=np.load(cache)
else:
    with (folder/'trellis.obj').open() as source:
        points=np.loadtxt(itertools.takewhile(lambda s:s.startswith('v '),source),usecols=(1,2,3),dtype=np.float32)
size=144
grid=np.zeros((size+12,)*3,dtype=bool)
grid[tuple(np.rint((points+.5)*size+6).astype('int32').T)]=True
solid=ndi.binary_fill_holes(ndi.binary_closing(grid, iterations=2))
print('Occupancy',int(grid.sum()),int(solid.sum()))
assert solid.sum()>grid.sum()*1.3
# Smooth signed boundary. Create one vertex per crossing cell, then form
# quads around the four cells adjacent to each sign-changing grid edge.
field=ndi.gaussian_filter(solid.astype(np.float32),1.0)-.5
inside=field>0
pool=np.zeros(field.shape+(4,),dtype=np.float32)
quads=[]
for axis in range(3):
    unit=np.eye(3,dtype=int)[axis]
    u,v=np.roll(unit,1),np.roll(unit,2)
    start=np.argwhere(inside!=np.roll(inside,-1,axis))
    a=field[tuple(start.T)]
    b=field[tuple((start+unit).T)]
    xyz=start+unit*(a/(a-b))[:,None]
    cells=np.stack([start,start-u,start-u-v,start-v],axis=1)
    cells[a<0]=cells[a<0,::-1]
    for i in range(4):
        idx=tuple(cells[:,i].T)
        pool[idx]+=np.column_stack([xyz,np.ones(len(xyz))])
    quads.append(cells)
active=pool[...,3]>0
ids=np.zeros(field.shape,dtype=np.int32)
ids[active]=np.arange(1,active.sum()+1)
samples=pool[active]
vertices=(samples[:,:3]/samples[:,3:]-6)/size-.5
faces=ids[tuple(np.concatenate(quads).transpose(2,0,1))]
print('Surface',vertices.shape,faces.shape)
with (folder/'surface.obj').open('w') as file:
    np.savetxt(file,vertices,fmt='v %.7f %.7f %.7f')
    np.savetxt(file,faces,fmt='f %d %d %d %d')
