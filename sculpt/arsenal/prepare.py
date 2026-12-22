"""Reproject local TRELLIS paint, fit grip axes, and finish small details."""
from pathlib import Path
from scipy.spatial import cKDTree
from math import pi,cos,sin
import json,numpy as np
folder=Path(__file__).resolve().parent
tools={}
def start(kind):
    global points,faces,colors
    points,faces,colors=[],[],[]
    if kind=='float':return
    p,f=map(np.array,json.loads((folder/(kind+'-low.json')).read_text()))
    # Collapse can leave a detached pair of coincident, opposed faces.
    _,index,count=np.unique(np.sort(f,axis=1),axis=0,return_inverse=True,return_counts=True)
    f=f[count[index.reshape(-1)]==1]
    source='spear' if kind=='arrow' else kind
    t=np.load(folder/(source+'-paint.npz'))
    tree=cKDTree((t['coords']+.5)/t['res']-.5)
    rgb=t['rgb'][tree.query(p[f].mean(1),k=10)[1]].mean(1)
    faces.extend(f.tolist())
    return p,f,rgb
def vert(p):
    points.append(list(p))
    return len(points)-1
def tri(a,b,c,color):
    faces.append([a,b,c])
    colors.append(color)
def tube(a,b,r,shade,n=8,scale=(1,1,1),end=None):
    a,b=np.array(a,float),np.array(b,float)
    d=b-a
    d/=np.linalg.norm(d)
    u=np.cross(d,[1,0,0] if abs(d[0])<.8 else [0,1,0])
    u/=np.linalg.norm(u)
    v=np.cross(d,u)
    s=len(points)
    for center,w in [(a,r),(b,r if end is None else end)]:
        for i in range(n):
            vert(center+w*np.array(scale)*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)))
    for i in range(n):
        j=(i+1)%n
        c=np.array(shade)*(.956+.044*cos(4*i))
        tri(s+i,s+n+i,s+j,c)
        tri(s+j,s+n+i,s+n+j,c)
        if 0<i<n-1:
            tri(s,s+i,s+j,c)
            tri(s+n,s+n+j,s+n+i,c)
def finish(kind,target=None):
    d=dict(p=np.round(points,6).tolist(),f=faces,c=np.rint(np.clip(colors,0,255)).astype(int).tolist())
    if target is not None:d['target']=np.round(target,6).tolist()
    assert len(faces)==len(colors)
    tools[kind]=d
    print(kind,len(faces),np.min(points,0),np.max(points,0))
gold=[217,144,53]
teal=[30,137,139]
cord=[217,161,97]
for kind in ('stone','iron'):
    p,f,c=start(kind)
    iron=kind=='iron'
    x,y,z=p.T
    X,Y,Z=p[f].mean(1).T
    if iron:
        q=np.array([z*.97,y*.96-.028,(x+.096)*1.136]).T
        steel=(Y>.133)&((X>-.048)|(Y>.292)&(Y<.45))
        v=c.mean(1)
        c[steel]=v[steel,None]*[1,1.19,1.42]+[7,10,18]
        edge=steel&(X>.054)&((v>131)|(X>.158))
        c[edge]=v[edge,None]*[.69,.72,.72]+[83,92,104]
    else:
        q=np.array([-z*.92,y*.956-.024,(.049-x)*1.30]).T
        flint=(Y>.17)&((X<-.018)|(X>.119)|(c[:,0]<1.22*c[:,2]))
        c[flint]=c[flint].mean(1)[:,None]*[1,1.2,1.43]+[8,10,12]
        c[flint&(X<-.143)]+=[45,46,40]
    points.extend(q.tolist())
    colors.extend(c*[1.04,1.06,1.065])
    if iron:
        for y,z in [(-.365,-.013),(-.105,.001)]:
            tube([0,y,z],[0,y+.019,z],.05,gold,10)
        tube([-.069,.351,-.01],[.069,.351,-.01],.025,gold,8)
    else:
        # Crossed binding, including the back of the poll.
        for side in [-1,1]:
            for s in [-1,1]:
                tube([.046*side,.228,.064*s],[.049*side,.41,-.061*s],.021,cord,6,(.56,1,1))
        tube([0,.166,0],[0,.191,0],.059,cord,10,(.93,1,1.22))
    finish(kind)

for kind in ('spear','arrow'):
    p,f,c=start(kind)
    arrow=kind=='arrow'
    x,y,z=p.T
    X,Y,Z=p[f].mean(1).T
    stone=Y>.087
    c[stone]=c[stone]*[1.15,1.27,1.29]+[10,13,19]
    c[stone&(abs(X)>.069)]+=[58,58,51]
    size=.38 if arrow else 1.125
    tip=.68 if arrow else 1.55
    q=np.array([-(x-.003)*size,z*size,(y-.5)*size+tip]).T
    # (-x,z,y) preserves handedness, so reverse the winding.
    faces[:]=f[:,::-1].tolist()
    points.extend(q.tolist())
    colors.extend(c)
    end=.348 if arrow else .53
    tube([0,0,-.55 if arrow else -1.25],[0,0,end],.017 if arrow else .042,[147,85,42],8)
    if arrow:
        for a in np.arange(3)*pi*2/3:
            # Two tapered sides of a feather, split into cream and teal.
            for j,(z1,z2,r1,r2) in enumerate([(-.506,-.469,.023,.079),(-.469,-.396,.079,.069),(-.396,-.283,.069,.019)]):
                startv=len(points)
                for zz,r in [(z1,.013),(z1,r1),(z2,r2),(z2,.013)]:
                    for w in [-.005,.005]:
                        vert([r*cos(a)-w*sin(a),r*sin(a)+w*cos(a),zz])
                for h in range(4):
                    i=startv+2*h
                    l=startv+2*((h+1)%4)
                    color=teal if j==1 else [228,211,173]
                    tri(i,l,l+1,color)
                    tri(i,l+1,i+1,color)
                for h in [0,1]:
                    v=startv+h
                    for ids in [(0,2,4),(0,4,6)]:
                        tri(*(v+m for m in (ids if h==0 else ids[::-1])),color)
        tube([0,0,-.55],[0,0,-.506],.021,cord)
    else:
        for z in [-1.22,-.52,-.14,.44,.583]:
            tube([0,0,z],[0,0,z+.034],.052,teal if z==.44 else cord)
        tube([0,0,-.49],[0,0,-.15],.048,[86,41,23])
        for i in range(5):
            z=-.468+.064*i
            tube([0,0,z],[0,0,z+.014],.05,[123,66,36])
    finish(kind)

p,f,c=start('bow')
x,y,z=p.T
X,Y,Z=p[f].mean(1).T
q=np.array([z*1.52,y*2.06,(x-.034)*2.14]).T
c=c*[1.14,1.22,1.14]
c[(abs(Y)>.082)&(abs(Y)<.096)]=teal
c[abs(Y)>.461]=[229,202,153]
points.extend(q.tolist())
colors.extend(c)
for side in [-1,1]:
    tube([0,.152*side,0],[0,.185*side,0],.082,teal,10,(.84,1,1.26))
    tube([0,.185*side,0],[0,.2*side,0],.081,gold,10,(.84,1,1.25))
# Bend the limbs with a fixed handle. The nock and the split string are
# part of this same shape key, so there is no gap at intermediate weights.
target=np.array(points)
u=np.clip((abs(target[:,1])-.195)/.78,0,1)
target[:,2]-=.189*u**1.84
target[:,1]*=1-.084*u**2.16
target=target.tolist()
for side in [-1,1]:
    a=np.array([0,.962*side,-.308])
    b=np.array([.067,.046,-.31])
    i=len(points)
    tube(a,b,.008,[240,210,160],6)
    for v in points[i:]:
        t=np.clip((v[1]-a[1])/(b[1]-a[1]),0,1)
        target.append(v+np.array([0,-.079*side*(1-t),-.182*(1-t)-.58*t]))
finish('bow',target)

p,f,c=start('torch')
x,y,z=p.T
X,Y,Z=p[f].mean(1).T
q=np.array([-x,y+.074,z]).T
fire=(Y>.26)|((Y>.189)&(c[:,0]>173))
c[~fire]*=[1.07,1.06,1.11]
c[fire]=np.stack([np.full(fire.sum(),255),np.clip(c[fire,1]*1.37+10,55,245),np.clip(c[fire,2]*1.25,8,103)],1)
points.extend(q.tolist())
colors.extend(c)
target=np.array(points)
u=np.clip((target[:,1]-.298)/.261,0,1)
target[:,0]-=.058*u**2
target[:,2]+=.054*u**2
target[:,1]+=.079*u**1.45
finish('torch',target)

start('float')
profile=[(-.124,.012),(-.089,.066),(-.032,.102),(.04,.109),(.073,.108),(.102,.096),(.15,.062),(.163,.026),(.214,.02),(.226,.012)]
for (y,r),(h,s),color in zip(profile,profile[1:],[[108,57,27],[205,192,162],[244,223,186],[35,56,61],[252,182,54],[231,44,22],[238,49,24],[235,213,180],[242,66,27]]):
    tube([0,y,0],[0,h,0],r,color,10,end=s)
finish('float')
(folder/'tools.json').write_text(json.dumps(tools,separators=(',',':')))
