"""Reduce the dense TRELLIS surface before bringing it into Blender."""
from pathlib import Path
import itertools
import numpy as np
from scipy import ndimage as ndi
folder=Path(__file__).resolve().parent
import sys
kind=sys.argv[1]
points=np.load(folder/(kind+'-cloud.npy'))
size=172
grid=np.zeros((size+12,)*3,dtype=bool)
grid[tuple(np.rint((points+.5)*size+6).astype('int32').T)]=True
# Some reconstructed crowns have open seams between adjacent tiers.
# Preserve the negative spaces in the front silhouette while closing
# the interior along depth. Rounder forms can use both horizontal axes.
def span(axis):
    return np.maximum.accumulate(grid,axis=axis)&np.flip(np.maximum.accumulate(np.flip(grid,axis),axis=axis),axis)
solid=span(2)
if kind in ('pine','rock','berry'):
    solid=grid|(solid&span(0))
    # Widen the interior only where both horizontal silhouettes agree.
    for axis in [0,2]:
        solid=ndi.binary_closing(solid,structure=np.ones((7,1,1) if axis==0 else (1,1,7)))
solid=ndi.binary_closing(solid,iterations=2)
solid=ndi.binary_fill_holes(solid)
print('Occupancy',int(grid.sum()),int(solid.sum()))
# Smooth signed boundary. Create one vertex per crossing cell, then form
# quads around the four cells adjacent to each sign-changing grid edge.
solid=ndi.binary_fill_holes(ndi.binary_closing(solid,structure=np.ones((5,5,5))))
if kind=='berry':
    solid=ndi.binary_fill_holes(ndi.binary_closing(solid,iterations=5))
field=ndi.gaussian_filter(solid.astype(np.float32),1.64 if kind=='berry' else 1.32)-.43
# A checkerboard on a voxel face would generate four triangles sharing
# one edge. Connect the two closest lobes before building the surface.
for step in range(12):
    inside=field>0
    count=0
    for axis in range(3):
        block=np.moveaxis(inside,axis,0)
        a,b,c,d=block[:,:-1,:-1],block[:,1:,:-1],block[:,:-1,1:],block[:,1:,1:]
        i,j,k=np.nonzero((a==d)&(b==c)&(a!=b))
        if len(i)==0:continue
        count+=len(i)
        v=np.moveaxis(field,axis,0)
        other=a[i,j,k].astype(int)
        first=v[i,j,k+other]
        second=v[i,j+1,k+1-other]
        hi=(second>first).astype(int)
        v[i,j+hi,k+(hi^other)]=.055
    if not count:break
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
