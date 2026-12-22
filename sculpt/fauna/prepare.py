"""Reproject TRELLIS.2 colour, align neutral poses, and assign joint weights."""
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
import json, math
folder=Path(__file__).resolve().parent

def blend(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)

def eye(points,faces,colors,skin,at,sign,deer):
    # Paint the iris and catchlight as small facets of the same head mesh.
    # The original voxel colours are too coarse to survive reduction here.
    n=np.array([sign*(.81 if deer else .63),0,.586 if deer else .777])
    right=np.array([n[2],0,-n[0]])
    def pt(u,v,d):
        points.append(list(at+u*right+[0,v+.16*sign*u,0]+d*n))
        skin.append([13,13,0])
        return len(points)-1
    def fan(u,v,w,h,depth,shade):
        ring=[pt(u+w*math.cos(i*math.pi/4),v+h*math.sin(i*math.pi/4),depth) for i in range(8)]
        mid=pt(u,v,depth+.008)
        for i in range(8):
            faces.append([mid,ring[(i+1)%8],ring[i]])
            colors.append(shade)
        return ring
    rim=fan(0,0,.077,.052 if deer else .041,.019,[25,18,15])
    inner=pt(0,0,-.061)
    for i in range(8):
        faces.append([inner,rim[i],rim[(i+1)%8]])
        colors.append([37,26,19])
    fan(0,0,.043 if deer else .035,.038 if deer else .031,.028,[104,61,31] if deer else [241,161,46])
    fan(-sign*.004,.004,.028 if deer else .015,.028 if deer else .022,.037,[15,12,11])
    fan(-sign*.014,.015,.009,.009,.046,[248,241,210])

def build(kind):
    deer=kind=='deer'
    p,faces=json.loads((folder/(kind+'-low.json')).read_text())
    p=np.asarray(p)
    faces=np.asarray(faces)
    tex=np.load(folder/(kind+'-paint.npz'))
    tree=cKDTree((tex['coords']+.5)/tex['res']-.5)
    rgb=tex['rgb'].astype(float)
    center=p[faces].mean(axis=1)
    colors=rgb[tree.query(center,k=18)[1]].mean(1)
    # The generated buck stands at a diagonal. Undo that yaw and bring its
    # staggered feet under the hips before authoring the contact poses.
    aligned=[]
    for x,y,z in p:
        if deer:
            x,z=.68*x-.733212*z-.055,.733212*x+.68*z+.12
            neck=blend((y-.03)/.18)
            x+=neck*(.045+.31*(z-.34))
            z-=neck*.31*(x+.015)
            side=1 if x>0 else -1
            x-=.014*blend((z-.04)/.16)*blend((.05-y)/.2)
            z-=side*(.035 if z>0 else .065)*blend((-.10-y)/.34)
            x*=1-.21*blend((-y-.2)/.26)
            v=[-x*3.14,(y+.5)*2.96,z*2.95]
        else:
            x-=.014
            x+=.036*blend((-z-.24)/.19)
            x+=.028*blend((z-.29)/.2)
            x-=.015*blend((z-.30)/.09)*blend((.50-z)/.082)
            x*=1-.14*blend((-y-.17)/.17)
            v=[-x*2.86,(y+.383)*2.68,z*3.15]
        aligned.append(v)
    p=np.array(aligned)
    # Body, four thighs, four shins, four feet, neck, tail.
    pivots=[[0,0,0]]
    for part in range(3):
        for i in range(4):
            front=i%2
            side=-1 if i<2 else 1
            if deer:
                x=.21*side
                y=[1.34,.70,.15][part]
                z=([.565,.53,.54] if front else [-.54,-.59,-.66])[part]
            else:
                x=(.25 if front else .28)*side
                y=[1.065,.565,.16][part]
                z=([.63,.59,.65] if front else [-.61,-.56,-.78])[part]
            pivots.append([x,y,z])
    pivots+=[[0,1.77,.81],[0,1.5,-.81]] if deer else [[0,1.35,.74],[0,1.25,-.82]]
    skin=[]
    # The tail overlaps the hind legs in profile. Below the rump its
    # component is separate, so use actual mesh connectivity to identify it.
    tail_ids=set()
    if not deer:
        edges=csr_matrix((np.ones(faces.size),(faces.ravel(),np.roll(faces,-1,1).ravel())),shape=(len(p),len(p)))
        low=np.where(p[:,1]<.96)[0]
        _,labels=connected_components(edges[low][:,low],directed=False)
        tail_ids=set(low[labels==labels[p[low,2].argmin()]])
    for index,(x,y,z) in enumerate(p):
        fore=z>0
        i=(2 if x>0 else 0)+int(fore)
        a,b,c=pivots[1+i],pivots[5+i],pivots[9+i]
        if deer:
            tail=z<-.85 and y>1.02
            neck=blend((y-1.47)/.51) if z>.27 else 0
            body=blend((a[1]+.12-y)/.46)*blend((abs(z)-.21)/.22)*blend((abs(x)-.013)/.14)
        else:
            tail=index in tail_ids if y<.96 else z<-.84
            neck=blend((y-1.04)/.49)*blend((z-.35)/.48)
            body=blend((a[1]+.15-y)/.46)*blend((abs(z)-.17)/.26)*blend((abs(x)-.01)/.16)
        if tail:
            ids=(0,14,blend((-z-(.82 if deer else .84))/.23))
        elif neck>.001:
            ids=(0,13,neck)
        elif y < c[1]+.09:
            ids=(5+i,9+i,blend((c[1]+.09-y)/.135))
        elif y < b[1]+.14:
            ids=(1+i,5+i,blend((b[1]+.14-y)/.28))
        else:
            ids=(0,1+i,body)
        j,k,t=ids
        skin.append([k,k,0] if t>=.999 else [j,j,0] if t<=.001 else [j,k,round(t*255)])
    for i in range(4):
        foot=np.array([a==i+9 or b==i+9 for a,b,t in skin])
        delta=p[foot,1].min()
        print(kind,'foot',i,foot.sum(),p[foot].mean(axis=0).round(3),'offset',round(delta,4))
        p[foot,1]-=delta*np.clip((.23-p[foot,1])/.13,0,1)
    if deer:
        colors=np.clip(colors*[.95,1.13,1.14]+[3,3,3],0,255)
    else:
        light=colors.mean(1)[:,None]
        colors=light*[1.10,1.18,1.26]+np.maximum(light-92,0)*[.62,.40,.10]+[13,14,15]
    for i,(x,y,z) in enumerate(p[faces].mean(axis=1)):
        if deer and 2.1<y<2.28 and 1.03<z<1.25 and colors[i].mean()<54:
            colors[i]=[122,68,35]
        if not deer and z>1.502 and y>1.48:
            colors[i]=[27,24,23]
    colors=np.clip(colors,0,255).round().astype(int)
    pts,tri,paint=p.tolist(),faces.tolist(),colors.tolist()
    for sign in [-1,1]:
        pos=[.007+sign*.169,2.192,1.166] if deer else [.01+sign*.133,1.714,1.30]
        eye(pts,tri,paint,skin,np.array(pos),sign,deer)
    asset={'p':np.rint(np.array(pts)*10000).astype(int).flatten().tolist(),'f':np.array(tri).flatten().tolist(),
           'c':np.array(paint).flatten().tolist(),'skin':np.asarray(skin).flatten().tolist(),'joints':pivots,
           'eyeStart':int(faces.size)}
    print(kind,'bounds',p.min(0),p.max(0))
    (folder/(kind+'-skin.json')).write_text(json.dumps(asset,separators=(',',':')))
for kind in ['wolf','deer']:
    build(kind)
