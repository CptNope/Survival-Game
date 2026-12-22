"""Fit TRELLIS panels to the four-metre grid and restore edges after Blender reduction."""
from pathlib import Path
import json
from math import sin,cos,pi
import numpy as np
from scipy.spatial import cKDTree
folder=Path(__file__).resolve().parent
models={}
def load(name,thin):
    global points,faces,colors,p,f,paint,centres
    points,faces,colors=[],[],[]
    p,f=map(np.array,json.loads((folder/(name+'-low.json')).read_text()))
    tex=np.load(folder/(name+'-paint.npz'))
    q=(tex['coords']+.5)/tex['res']-.5
    paint=tex['rgb'][cKDTree(q).query(p[f].mean(1),k=15)[1]].mean(1)
    # Change handedness for Babylon. Keep vertical panels upright.
    p[:,0]*=-1
    short=int(np.argmin(np.ptp(p,axis=0)))
    if short!=thin:p[:,[thin,short]]=p[:,[short,thin]]*[1,-1]
    p[:]=(p-(p.max(0)+p.min(0))*.5)/np.ptp(p,axis=0)
    centres=p[f].mean(1)

def save(name):
    xyz=np.round(points,4)
    F=np.array(faces)
    paint=np.clip(np.rint(colors),0,255).astype(int)
    a,b,d=xyz[F].transpose(1,0,2)
    assert np.all(np.linalg.norm(np.cross(b-a,d-a),axis=1)>1e-8)
    used,indices=np.unique(F,return_inverse=True)
    models[name]=dict(p=xyz[used].tolist(),f=indices.reshape(-1,3).tolist(),c=paint.tolist())
    print(name,len(F),xyz.min(0),xyz.max(0))

def tri(a,b,c,rgb):
    faces.append([a,b,c])
    colors.append(rgb)

def extrude(rings,shades,end):
    # Profiles are counterclockwise in XY and advance along local Z.
    start=len(points)
    n=len(rings[0])
    points.extend(rings[0])
    for row,ring in enumerate(rings[1:]):
        prev=len(points)-n
        points.extend(ring)
        for j in range(n):
            a,b=prev+j,prev+(j+1)%n
            col=np.array(shades[j])*(1+.017*sin(row*2+j))
            tri(a,a+n,b,col)
            tri(b,a+n,b+n,col)
    last=len(points)-n
    for i in range(1,n-1):
        tri(start,start+i,start+i+1,end)
        tri(last,last+i+1,last+i,end)

def beam(m,s,rgb,across=False):
    x,y,z=np.array(s)*.5
    if across:x,z=z,x
    r=min(.024,x*.23,y*.24)
    path=np.array([(-x+r,-y),(x-r,-y),(x,-y+r),(x,y-r),(x-r,y),(-x+r,y),(-x,y-r),(-x,-y+r)])
    rings=[]
    # Chamfer the overhanging ends to avoid coincident faces along a tiled eave.
    fascia=abs(m[1]-3.10)<.001
    ends=[-z,-1.74,1.74,z] if fascia else [-z,z]
    for h in ends:
        section=path*[.865,.86] if fascia and abs(h)>1.74 else path
        ring=np.column_stack([section,np.full(8,h)])
        if across:ring=ring[:,[2,1,0]]*[1,1,-1]
        rings.append(ring+m)
    extrude(rings,np.outer([.73,.84,.92,1.19,1,1.12,.87,.82],rgb),np.array(rgb)*1.09)
def spindle(a,b,radius,rgb,n,profile):
    a,b=np.array(a),np.array(b)
    v=b-a
    w=v/np.linalg.norm(v)
    x=np.cross(w,[0,0,1] if abs(w[2])<.9 else [1,0,0])
    x/=np.linalg.norm(x)
    y=np.cross(w,x)
    prev=[]
    for h,r in profile:
        ring=[]
        for i in range(n if r else 1):
            angle=2*pi*i/n
            ring.append(len(points))
            points.append(a+h*v+r*radius*(cos(angle)*x+sin(angle)*y))
        if prev:
            for i in range(n):
                u,z=prev[i%len(prev)],prev[(i+1)%len(prev)]
                l,m=ring[i%len(ring)],ring[(i+1)%len(ring)]
                col=np.array(rgb)*(.84+.21*h+.08*sin(i*4.7))
                if u!=z:tri(u,l,z,col)
                if l!=m:tri(l,m,z,col)
        prev=ring

# Preserve the reconstructed slab beneath the individual boards. The top edge
# of every plank meets the same grid plane, even when the tile is turned.
load('floor',1)
points.extend(p*[4,.17,4]+[0,.088,0])
faces.extend(f)
colors.extend(paint*[.57,.56,.47]+[37,19,13])
for side in [-1,1]:
    beam([side*1.8,.055,0],[.251,.27,3.999],[82,61,39])
n=9
for i in range(n):
    x=(i-(n-1)/2)*4/n
    half=2/n-.004
    sample=paint[(np.abs(centres[:,0]*4-x)<half)&(centres[:,1]>.20)]
    rgb=np.array([146.,87,44])*(.93+.076*cos(i*3.1))
    if len(sample):rgb+=np.clip((np.median(sample,axis=0)-[127,76,35])*.33,-14,19)
    rings=[]
    for j,z in enumerate(np.linspace(-2,2,8)):
        offset=.037*sin(i*1.25+j*1.48)+.015*cos(j*3.17+i)
        h=.259+.004*cos(3.58*i)
        # These grain lines travel across the top face within its bevel.
        path=[(-half+.014,.14),(half-.014,.14),(half,.164),(half,h-.023),
              (half-.025,h),(.109+offset*.47,h),(.064+offset,h),(.022+offset,h),
              (-.095+offset*.74,h),(-half+.023,h),(-half,h-.024),(-half,.16)]
        rings.append([[x+a,y,z] for a,y in path])
    extrude(rings,np.outer([.63,.77,.71,1.15,.99,1.038,.926,1.047,1,1.13,.68,.61],rgb),rgb*.88)
    for z in [-1.795,1.795]:
        spindle([x,h-.012,z],[x,h+.016,z],.044,[61,56,54],7,[(0,0),(.49,1),(.82,.88),(1,0)])
    if i in [0,2,5,7]:
        z=1.24*cos(i*2.29+.82)
        for radius,dy,shade in [(.054,.006,.73),(.029,.009,.51)]:
            start=len(points)
            spindle([x,h-.004,z],[x,h+dy,z],radius,rgb*shade,8,[(0,0),(.65,1),(1,0)])
            for v in points[start:]:v[2]=z+1.88*(v[2]-z)
save('floor')

# Use the original 25 cm overhang. Ease the perimeter down so adjoining
# shingles overlap at an angle instead of competing on the same plane.
load('roof',1)
def taper(x,z):
    return .082*max(0,(abs(x)-1.70)/.55)**1.38 + .075*max(0,(abs(z)-1.70)/.55)**1.38
points.extend([[4.47*x,3.114+.137*y-.49*taper(4.47*x,4.47*z),4.47*z] for x,y,z in p])
faces.extend(f)
colors.extend(paint*[.47,.41,.45]+[55,31,21])
for side in [-1,1]:
    beam([side*1.8,2.97,0],[.26,.24,4],[107,66,38])
    # Only the lower fascia projects beyond the snap cell. The raised timber
    # rim hides the join when the next tile is rotated a quarter turn.
    beam([side*2.124,3.10,0],[.252,.193,4.5],[127,78,43])
    beam([0,3.10,side*2.124],[3.996,.193,.252],[127,78,43],True)
    beam([side*1.945,3.215,0],[.11,.20,4],[145,93,52])
    beam([0,3.215,side*1.945],[3.78,.20,.11],[145,93,52],True)
# Stagger the joints by half a shake in alternate rows. Give each front lip
# an individual chip and a worn, warmer bevel.
for j in range(5):
    start=-1.92+j*.757
    finish=start+.777
    cuts=np.linspace(-1.904,1.904,10)
    if j%2:cuts=np.r_[cuts[0],(cuts[:-1]+cuts[1:])/2,cuts[-1]]
    for i,(a,b) in enumerate(zip(cuts,cuts[1:])):
        k=i*47+j*73
        m=(a+b)*.5
        w=(b-a)*.5-.003
        z=(start+finish)/2
        patch=paint[(np.abs(centres[:,0]*4.48-m)<w)&(np.abs(centres[:,2]*4.48-z)<.48)&(centres[:,1]>.12)]
        base=np.array([[86,105,57],[103,113,56],[69,94,58],[112,121,65],[91,110,68]])[(k//3+i)%5]
        shade=np.median(patch,0) if len(patch) else np.median(paint,0)
        rgb=base+np.clip((shade-np.median(paint,0))*.42,-10,10)
        rings=[]
        for row in range(3):
            h=[3.206,3.302,3.277][row]+.009*sin(1.74*k)
            z0=[start,finish-.053,finish-.016][row]
            path=[(-w,-.097),(w,-.097),(w,-.021),(w-.016,0),(.3*w,.004),(-.3*w,.004),(-w+.016,0),(-w,-.021)]
            ring=[]
            for n,(x,y) in enumerate(path):
                x+=m
                z=z0+.018*cos(k*4+n*1.94)*(row>0)+.012*sin(1.2*k)
                ring.append([x,h+y-.39*taper(x,z),z])
            rings.append(ring)
        extrude(rings,np.outer([.58,.69,1.18,.94,1.05,1,1.23,.68],rgb),rgb*[1.08,.91,.82])
save('roof')

# Retopologize the TRELLIS wall as the five stacked logs in the game.
# Reproject its bark colour and surface relief. Keep the cut ends on the grid.
load('wall',2)
if np.ptp(centres[:,0])<.5:raise ValueError('Missing timber span')
tree=cKDTree(centres)
path=[-2,-1.976,-1.55,-1.04,-.52,0,.52,1.04,1.55,1.976,2]
for i in range(5):
    y=.398+i*.55
    n=12
    rings=[]
    for step,x in enumerate(path):
        ring=[]
        for j in range(n):
            a=j*2*pi/n
            pos=[x/4,y/2.86-.5,-.32*cos(a)]
            pos[1]+=.087*sin(a)
            near=tree.query(pos,k=4)[1]
            relief=np.clip((np.abs(centres[near,2]).mean()-.27)*.26,-.045,.044)
            r=.872 if abs(x)==2 else 1+relief+.025*sin(j*4.9+step+i)
            ring.append([x,y+.289*max(.963,r)*sin(a),-.205*r*cos(a)])
        rings.append(ring)
    start=len(points)
    points.extend(rings[0])
    for k,ring in enumerate(rings[1:]):
        prev=len(points)-n
        points.extend(ring)
        for j in range(n):
            a,b=prev+j,prev+(j+1)%n
            sample=(np.array(points[a])+points[b+n])*.5
            s=sample/[4,2.86,.645]-[0,.5,0]
            pigment=np.median(paint[tree.query(s,k=7)[1]],0)
            shade=.92+.095*cos(j*1.7+i)+.047*sin(i*3.6+k)
            rgb=(np.array([97,56,31])+pigment*[.36,.34,.31])*shade
            if k in [0,len(path)-2]:rgb=np.array([173,110,61])
            tri(a,a+n,b,rgb)
            tri(b,a+n,b+n,rgb*(1+.052*sin(k+j*3)))
    # Flush end-grain rings. No overlapping decal surfaces.
    for side,first in [(-1,start),(1,len(points)-n)]:
        prev=first
        for radius,tint in [(.664,[194,133,76]),(.573,[149,88,47]),(.305,[192,123,66])]:
            base=len(points)
            for j in range(n):
                a=j*2*pi/n
                points.append([2*side,y+.262*radius*sin(a),-.201*radius*cos(a)])
            for j in range(n):
                l,m=(j,(j+1)%n) if side==-1 else ((j+1)%n,j)
                tri(prev+l,prev+m,base+l,tint)
                tri(prev+m,base+m,base+l,tint)
            prev=base
        for j in range(1,n-1):
            l,m=(j,j+1) if side==-1 else (j+1,j)
            tri(prev,prev+l,prev+m,[156,94,47])
for x in [-1.8,1.8]:
    for z in [-.175,.175]:
        spindle([x,-.045,z],[x,2.89,z],.12,[165,98,48],9,[(0,0),(.006,.95),(.54,.99),(.993,1),(1,0)])
        for h in [.265,2.57]:
            for j in range(3):
                yy=h+.057*j
                spindle([x,yy,z],[x,yy+.055,z],.134,[216,155+9*(j%2),77],9,[(0,0),(.21,1),(.81,1),(1,0)])
save('wall')
(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
