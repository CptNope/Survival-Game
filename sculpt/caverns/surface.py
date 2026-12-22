"""Reduce the dense TRELLIS surface before bringing it into Blender."""
from pathlib import Path
import itertools
import numpy as np
from scipy import ndimage as ndi
folder=Path(__file__).resolve().parent
import sys
kind=sys.argv[1]
points=np.load(folder/(kind+'-cloud.npy'))
size=210
grid=np.zeros((size+12,)*3,dtype=bool)
grid[tuple(np.rint((points+.5)*size+6).astype('int32').T)]=True
solid=ndi.binary_fill_holes(ndi.binary_closing(grid, iterations=2))
solid=ndi.binary_fill_holes(ndi.binary_closing(solid,structure=np.ones((3,3,3))))
print('Occupancy',int(grid.sum()),int(solid.sum()))
if solid.sum()<grid.sum()*1.3:
    solid=ndi.binary_fill_holes(ndi.binary_closing(grid,iterations=3))
assert solid.sum()>grid.sum()*1.08
if kind=='bat':
    # The thin webbing is sometimes only one voxel thick. Thicken along
    # the membrane normal before smoothing so the scalloped edges survive.
    solid=ndi.binary_dilation(solid,structure=np.ones((1,1,5)))
    solid=ndi.binary_fill_holes(ndi.binary_closing(solid,iterations=2))
if kind=='spider':
    # Trim the generated limb roots for the eight independently posed legs.
    x,y,z=np.ogrid[-111:111,-111:111,-111:111]
    limit=np.interp(z/size,[-.5,-.23,-.13,-.075,-.015,.05,.13,.2,.3],[.23,.23,.212,.169,.12,.117,.111,.10,.10])
    solid&=(np.abs(x)/size < limit)&(z/size < .28)
# Smooth signed boundary. Create one vertex per crossing cell, then form
# quads around the four cells adjacent to each sign-changing grid edge.
field=ndi.gaussian_filter(solid.astype(np.float32),.82)-.5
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
with (folder/(kind+'-surface.obj')).open('w') as file:
    np.savetxt(file,vertices,fmt='v %.7f %.7f %.7f')
    np.savetxt(file,faces,fmt='f %d %d %d %d')
