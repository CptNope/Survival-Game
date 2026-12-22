"""Paint reduced TRELLIS shells and fit separately articulated parts in game axes."""
from pathlib import Path
import numpy as np, json
from scipy.spatial import cKDTree
from math import cos,sin,pi
folder=Path(__file__).resolve().parent
def joint(name,parent,at):
    names.append(name)
    parents.append(parent)
    joints.append(list(at))
    return len(joints)-1
def init(kind):
    global points,faces,colors,skin,names,parents,joints
    points,faces,colors,skin,names,parents,joints=[],[],[],[],[],[],[]
    p,f=map(np.array,json.loads((folder/(kind+'-low.json')).read_text()))
    tex=np.load(folder/(kind+'-paint.npz'))
    tree=cKDTree((tex['coords']+.5)/tex['res']-.5)
    paint=tex['rgb'][tree.query(p[f].mean(1),k=15)[1]].mean(1)
    faces.extend(f.tolist())
    return p,f,paint
def vertex(p,bone):
    points.append(list(p))
    skin.append([bone,bone,0] if type(bone)==int else bone)
    return len(points)-1
def blend(a,b,t):
    t=np.clip(t,0,1)
    return [a,b,int(round(255*t*t*(3-2*t)))]
def tri(a,b,c,color):
    faces.append([a,b,c])
    colors.append(color)
def loft(bone,centers,radii,color,n=6,scale=(1,1,1)):
    direction=np.subtract(centers[-1],centers[0])
    direction/=np.linalg.norm(direction)
    u=np.cross(direction,[0,0,1] if abs(direction[2])<.8 else [0,1,0])
    u/=np.linalg.norm(u)
    v=np.cross(direction,u)
    prev=None
    for j,(center,r) in enumerate(zip(centers,radii)):
        ring=[vertex(center+r*np.array(scale)*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)),bone) for i in range(n if r else 1)]
        if prev:
            for i in range(n):
                a,b=prev[i%len(prev)],prev[(i+1)%len(prev)]
                c,d=ring[i%len(ring)],ring[(i+1)%len(ring)]
                shade=np.array(color[j-1] if np.ndim(color)==2 else color)*(.95+.05*cos(i*4.9))
                if a!=b:tri(a,c,b,shade)
                if c!=d:tri(c,d,b,shade)
        prev=ring
def shaft(bone,a,b,r,c,n=6,profile=((0,0),(.06,1),(.4,.61),(.84,.74),(.94,1),(1,0)),scale=(1,1,1)):
    a,b=np.array(a,dtype=float),np.array(b,dtype=float)
    loft(bone,[a+t*(b-a) for t,w in profile],[r*w for t,w in profile],c,n,scale)
def oval(bone,at,rad,c,n=7):
    x,y,z=at
    shaft(bone,[x,y-rad[1],z],[x,y+rad[1],z],1,c,n,((0,0),(.21,.83),(.56,1),(.82,.75),(1,0)),rad)
def save(kind):
    assert len(colors)==len(faces) and len(skin)==len(points)
    assert len(points)<65535
    data=dict(p=np.rint(np.array(points)*10000).astype(int).ravel().tolist(),f=np.ravel(faces).tolist(),
              c=np.clip(np.rint(colors),0,255).astype(int).ravel().tolist(),skin=np.ravel(skin).tolist(),
              joints=joints,names=names,parents=parents)
    (folder/(kind+'-skin.json')).write_text(json.dumps(data,separators=(',',':')))
    print(kind,len(faces),'triangles',len(names),'bones',np.min(points,0),np.max(points,0))

def ramp(x):
    u=max(0,min(1,x))
    return u*u*(3-2*u)
def height(y):
    return np.interp(y,[-.497,-.43,-.226,-.023,.093,.25,.317,.5],[0,.12,.51,.93,1.117,1.47,1.56,1.947])
def face(x,y,z):
    return np.array([x*2.19,height(y),z*2.22])
p,f,paint=init('explorer')
joint('Hips',-1,[0,.95,0])
joint('Chest',0,[0,1.08,0])
joint('Hood',1,[0,1.56,0])
joint('Rucksack',1,[0,1.402,-.17])
for side,label in [(-1,'L'),(1,'R')]:
    upper=joint('Shoulder.'+label,1,[side*.268,1.465,0])
    joint('Elbow.'+label,upper,[side*.268,1.165,0])
    thigh=joint('Hip.'+label,0,[side*.105,.93,0])
    shin=joint('Knee.'+label,thigh,[side*.105,.51,0])
    joint('Boot.'+label,shin,[side*.105,.12,0])
for x,y,z in p:
    side=1 if x<0 else -1
    n=9 if side==1 else 4
    r=abs(x)
    xx=r*2.19
    yy=height(y)
    zz=z*2.22
    # The reference stands in an A-pose. Bring its palms down to the
    # grip nodes and remove the forearm sweep before binding the shoulder.
    arm=(r>.16 or (y>.091 and r>.105)) and y>-.094
    if arm:
        u=r-.124
        v=.243-y
        length=.543*u+.84*v
        width=.84*u-.543*v
        w=ramp((.293-y)/.112)*ramp((r-.092)/.046)
        if y<.178:w=1
        # Straighten the lower forearms. Their centre narrows toward the palms.
        offset=np.interp(length,[.012,.124,.206,.264,.32,.359],[0,.004,.006,-.002,-.024,-.041])
        xx=xx*(1-w)+(.268+(width-offset)*1.84)*w
        yy=yy*(1-w)+(1.465-1.92*length)*w
        zz+=w*np.interp(length,[0,.126,.205,.32,.358],[.031,.045,.011,-.067,-.078])
        if length<.105:
            ids=blend(1,n,min((r-.094)/.042,(.284-y)/.105))
        else:ids=blend(n,n+1,(length-.105)/.091)
    elif y<.085:
        # Keep the boot ends flat. Match the separated shins to the
        # original hip spacing without bending the leather soles.
        xx-=ramp((.04-y)/.23)*np.interp(y,[-.50,-.308,-.19,-.04],[.083,.074,.045,.014])
        zz+=np.interp(y,[-.50,-.33,-.225,-.03,.085],[.043,.052,.019,-.015,0])
        if yy<.20:ids=blend(n+3,n+4,(.20-yy)/.087)
        elif yy<.632:ids=blend(n+2,n+3,(.632-yy)/.229)
        else:ids=blend(0,n+2,min((1.038-yy)/.228,(r-.002)/.029+max(0,(.816-yy)/.11)))
    elif y<.195:ids=blend(0,1,(y-.085)/.088)
    else:ids=blend(1,2,(y-.282)/.068)
    vertex([side*xx,yy,zz],ids)

# Relax the shoulder and hem gradients across adjacent faces. This
# preserves the sleeve/torso boundary where the two surfaces are close.
a,b=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]).T
a,b=np.r_[a,b],np.r_[b,a]
dist=np.linalg.norm(p[a]-p[b],axis=1)
weight=1/np.maximum(dist,.006)
total=np.maximum(np.bincount(a,weight,minlength=len(p)),1e-6)
for side,n in [(-1,4),(1,9)]:
    X,Y,Z=np.array(points).T
    for bone,parent,mask in [
        (n,1,(X*side>.128)&(Y>1.303)&(Y<1.555)),
        (n+2,0,(X*side>.004)&(Y>.754)&(Y<1.025)&(X*side<.248))]:
        w=np.array([(1-t/255)*(i==bone)+(t/255)*(j==bone) for i,j,t in skin])
        allowed=np.array([(i in (bone,parent) or t==255) and (j in (bone,parent) or t==0) for i,j,t in skin])
        apply=mask[:len(p)]&allowed
        for _ in range(6):
            avg=np.bincount(a,weight*w[b],minlength=len(p))/total
            w[apply]=.48*w[apply]+.52*avg[apply]
        for i in np.flatnonzero(apply):
            skin[i]=[parent,bone,int(round(255*w[i]))]

x,y,z=p[f].mean(1).T
r,g,b=paint.T
coat=paint*[1.24,1.31,1.36]+[6,6,7]
green=(g>.854*r)&(y>-.068)&(b<.8*g)
coat[green]=paint[green]*[1.18,1.58,1.72]+[3,14,16]
skinarea=((y>.329)&(z>.017)&(abs(x)<.055)&(r>95))|((abs(x)>.226)&(y<.01)&(r>117))
coat[skinarea]=paint[skinarea]*[1.045,1.115,1.17]+[6,6,8]
eyearea=(y>.395)&(y<.421)&(abs(x)<.032)&(z>.044)
coat[eyearea]=[179,109,71]
colors.extend(coat)
# The voxel colour field loses the small facial markings and clasp at
# this resolution. Fit painted facets over the corresponding surfaces.
for s in [-1,1]:
    start=len(points)
    at=face(s*.0188,.408,.061)
    oval(2,at,[.024,.0125,.009],[50,26,16],8)
    oval(2,at+[0,-.001,.004],[.019,.008,.007],[234,210,177],8)
    oval(2,at+[0,0,.012],[.008,.009,.004],[39,23,14],8)
    oval(2,at+[-.002,.003,.016],[.0025,.0025,.0015],[252,230,191],5)
    shaft(2,at+[-s*.025,.018,.006],at+[s*.027,.026,.004],.007,[54,30,18],6,((0,0),(.13,1),(.63,.89),(1,0)))
    for pt in points[start:]:pt[2]-=.396*s*(pt[0]-at[0])
    shaft(2,face(0,.371,.068),face(s*.016,.374,.063),.0031,[97,44,29],6,((0,0),(.04,1),(.6,.82),(1,0)))
oval(1,face(0,.296,.073),[.027,.029,.012],[226,152,46],10)
oval(1,face(0,.296,.078),[.017,.019,.006],[255,206,98],9)

p,f=map(np.array,json.loads((folder/'pack-low.json').read_text()))
tex=np.load(folder/'pack-paint.npz')
tree=cKDTree((tex['coords']+.5)/tex['res']-.5)
paint=tex['rgb'][tree.query(p[f].mean(1),k=15)[1]].mean(1)
faces.extend((f+len(points)).tolist())
for x,y,z in p:
    vertex([.512*x,1.296+.472*y,-.246-.455*z],3)
shade=paint*[1.28,1.46,1.36]+[14,11,9]
x,y,z=p[f].mean(1).T
roll=(y>.206)&(shade[:,1]>54)
shade[roll]=paint[roll]*[1.23,1.52,1.45]+[40,41,24]
colors.extend(shade)
for s in [-1,1]:
    X=s*.105
    for y in [1.247,1.287]:
        shaft(3,[X-.028,y,-.351],[X+.028,y,-.351],.0058,[250,172,60],6,((0,0),(.042,1),(.958,1),(1,0)))
    for x in [X-.023,X+.023]:
        shaft(3,[x,1.243,-.351],[x,1.292,-.351],.0058,[238,156,52],6,((0,0),(.042,1),(.958,1),(1,0)))
# Strip any coincident face pairs and unused vertices after reduction.
index,count=np.unique(np.sort(faces,axis=1),axis=0,return_inverse=True,return_counts=True)[1:]
ok=count[index.ravel()]==1
kept=np.array(faces)[ok]
pts=np.rint(np.array(points)*10000).astype(float)[kept]
valid=np.linalg.norm(np.cross(pts[:,0]-pts[:,1],pts[:,0]-pts[:,2]),axis=1)>0
colors=np.array(colors)[ok][valid].tolist()
ids,indices=np.unique(kept[valid],return_inverse=True)
faces=indices.reshape(-1,3).tolist()
points=np.array(points)[ids].tolist()
skin=np.array(skin)[ids].tolist()
save('explorer')
