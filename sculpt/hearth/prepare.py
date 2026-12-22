"""Fit the reduced TRELLIS forms to the original building dimensions and palette."""
from pathlib import Path
import numpy as np,json
from scipy.spatial import cKDTree
from math import sin,cos,pi
folder=Path(__file__).resolve().parent
models={}
def load(name):
    global points,faces,colors,groups,palette,p,f,raw,t,centres,norm
    p,f=map(np.array,json.loads((folder/(name+'-low.json')).read_text()))
    tex=np.load(folder/(name+'-paint.npz'))
    q=(tex['coords']+.5)/tex['res']-.5
    tree=cKDTree(q)
    raw=tex['rgb'][tree.query(p[f].mean(1),k=24)[1]].mean(1)
    # Blender's right-handed front faces become clockwise when viewed in game space.
    p[:,0]*=-1
    t=(p[:,1]-p[:,1].min())/np.ptp(p[:,1])
    palette=[]
    groups=np.full(len(f),-1)
def fit(width,h,depth,below,trunk=False):
    global centres,norm
    centre=(p.min(0)+p.max(0))/2
    if trunk:
        centre=np.median(p[(t>.04)&(t<.195)],axis=0)
    p[:]=(p-centre)*[width,1,depth]/np.ptp(p,0)
    p[:,1]=t*(h+below)-below
def surface():
    global centres,norm
    a,b,c=p[f].transpose(1,0,2)
    centres=(a+b+c)/3
    norm=np.cross(c-a,b-a)
    norm/=np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),1e-9)
def detail():
    global colors,groups,points,faces
    points=p.tolist()
    faces=f.tolist()
    colors=colors.tolist()
    groups=[-1]*len(f)
def save(name):
    xyz=np.round(np.array(points),4)
    F=np.array(faces)
    c=np.clip(np.rint(colors),0,255).astype(int)
    a,b,d=xyz[F].transpose(1,0,2)
    mask=np.linalg.norm(np.cross(b-a,d-a),axis=1)>1e-8
    _,idx,cnt=np.unique(np.sort(F,axis=1),axis=0,return_inverse=True,return_counts=True)
    mask&=cnt[idx.ravel()]==1
    used,indices=np.unique(F[mask],return_inverse=True)
    forms=dict(p=xyz[used].tolist(),f=indices.reshape(-1,3).tolist(),c=c[mask].tolist(),
               )
    print(name,len(forms['f']),np.round(xyz.min(0),2),np.round(xyz.max(0),2),np.unique(groups,return_counts=True))
    models[name]=forms
def tri(i,j,k,rgb):
    faces.append([int(i),int(j),int(k)])
    colors.append(rgb)
    groups.append(-1)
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

def append(model,scale,offset):
    start=len(points)
    points.extend(np.array(model['p'])*scale+offset)
    faces.extend(np.array(model['f'])+start)
    colors.extend(model['c'])
    groups.extend([-1]*len(model['f']))

def rod(a,b,r,rgb,n=8):
    spindle(a,b,r,rgb,n,[(0,0),(.01,1),(.99,.974),(1,0)])

def lump(m,r,h,rgb,n=6):
    spindle(m-[0,h,0],m+[0,h,0],r,rgb,n,[(0,0),(.39,1),(.74,.79),(1,0)])

def lash(a,b,r,n=3):
    d=np.array(b)-a
    d/=np.linalg.norm(d)
    for j in range(n):
        m=a+j*.042*d
        rod(m,m+.038*d,r,[190,135,72])

# Seat the ring over the ground. Preserve both crossed charred logs.
load('fire')
fit(2.32,.52,2.32,.11)
angle=np.arctan2(p[:,2],p[:,0])
outer=np.clip((np.hypot(p[:,0],p[:,2])-.616)/.25,0,1)
p[:,1]-=outer*t*(.27+.04*np.cos(8*angle+.5))
p[:,[0,2]]*=1-.135*outer[:,None]
surface()
x,y,z=centres.T
u=t[f].mean(1)
radius=np.hypot(x,z)
stone=(raw[:,2]>44)&(radius>.625)
wood=(~stone)&((np.abs(x)<.172)|(np.abs(z-.037)<.164))&(y>.292)
ends=(raw[:,0]>85)&(y>.3)
colors=np.array([104,113,120])+(raw-[65,65,65])*1.27+np.outer(u-.45,[36,35,36])
colors[wood]=raw[wood]*[1.19,1,.86]+[12,8,6]
colors[ends]=raw[ends]*[1.7,1.38,1.1]
coal=(~stone)&(~wood)&(~ends)&(radius<.72)
colors[coal]=[63,37,26]
# Avoid colouring narrow facets which span both stone and charcoal.
span=np.ptp(np.hypot(p[f,0],p[f,2]),1)
colors[(radius>.515)&(span>.36)&~ends]=[89,83,78]
colors[stone]+=np.outer(np.cos(np.arctan2(z[stone],x[stone])*4),[13,5,-4])
detail()
# Recover the eight distinct fieldstones along the ring after surface reduction.
for i in range(8):
    a=i*pi/4+.032*sin(i*4.2)
    d=np.array([cos(a),0,sin(a)])
    m=d*(.878+.015*sin(i*2)) + [0,.153,0]
    start=len(points)
    lump(m,.364,.324+.056*cos(4.2*i),([124,131,142],[131,108,91],[101,110,119],[119,118,124])[i%4],7)
    for k in range(start,len(points)):
        v=points[k]-m
        points[k]-=.228*(v@d)*d
        points[k]+=np.array([.017*sin(k*13),.036*cos(k*7.1),.02*cos(5*k)])
for i in range(4):
    a=pi/4+i*pi/2
    for j in range(4):
        b=a-.31+.19*j
        r=.49+.078*cos(3.4*j+i)
        m=np.array([r*cos(b),.317+.031*sin(5*i+j),.032+r*sin(b)])
        lump(m,.122,.095,([255,117,18],[238,60,9],[255,158,24],[170,42,12])[j],5)
save('fire')

# Preserve the arch and bronze lugs. Hang the arch from the crossbar, with a small air gap below the bowl.
load('cookpot')
fit(1.04,1.152,1.01,0)
p[:,1]+=.551
surface()
x,y,z=centres.T
radial=np.hypot(x,z)
colors=raw*[.83,.93,1.1]+[3,5,11]
lugs=(abs(x)>.39)&(abs(z)<.138)&(raw[:,0]>92)
colors[lugs]=raw[lugs]*[1.28,1.26,1]
stew=(radial<.35)&(y>1.01)&(y<1.235)&(norm[:,1]>.12)
colors[stew]=raw[stew]*[.41,.27,.15]+[112,48,11]
detail()
for i in range(7):
    r=.105+.016*i
    lump(np.array([r*cos(2.4*i),1.196,r*sin(2.4*i)]),.048,.037,
         ([246,175,68],[111,147,51],[195,87,27])[i%3],5)
append(models['fire'],[.739,.74,.739],[0,0,0])
for s in [-1,1]:
    x=s*.94
    rod([x,-.12,0],[x,1.86,0],.082,[118,69,38])
    lash(np.array([x,1.457,0]),[x,1.8,0],.095)
    rod([x,1.857,0],[x,1.869,0],.062,[204,146,81])
    lash(np.array([x-.045,1.72,0]),[x+.1,1.72,0],.099)
rod([-1.14,1.72,0],[1.14,1.72,0],.074,[114,64,32])
for s in [-1,1]:
    rod([s*1.134,1.72,0],[s*1.152,1.72,0],.056,[210,152,89])
rod([-.065,1.72,0],[.065,1.72,0],.087,[54,56,61])
save('cookpot')


# The reconstruction closed the entrance. Keep the irregular thatch and eaves,
# trim the two fused walls and fit open timbers to the original collision layout.
load('shelter')
p[:,[0,2]]=p[:,[2,0]]*[1,-1]
fit(4.5,3.3,4.04,.06)
p[:,1]=np.interp(t,[0,.085,.15,.245,.62,.82,1],[-.14,.032,.231,.48,2.18,2.805,3.32])
surface()
grass=(raw[:,1]>.794*raw[:,0])
colors=raw*[1.05,1.07,1.05]+[7,5,12]
colors[grass]=raw[grass]*[.85,1.04,1]+[6,16,35]
colors[grass]+=np.outer(np.clip(norm[grass,1],-.55,.75),[24,24,14])
paint=colors
points,faces,colors,groups=p.tolist(),[],[],[]
cuts,loops={},{}
level=1.86
def cut(i,j):
    key=tuple(sorted([i,j]))
    if key not in cuts:
        cuts[key]=len(points)
        points.append(p[i]+(p[j]-p[i])*(level-p[i,1])/(p[j,1]-p[i,1]))
    return cuts[key]
for face,rgb in zip(f,paint):
    poly=[]
    for i,j in zip(face,np.roll(face,-1)):
        if p[i,1]>level:poly.append(i)
        if (p[i,1]>level)!=(p[j,1]>level):poly.append(cut(i,j))
    for i,j in zip(poly,poly[1:]+poly[:1]):
        if min(i,j)>=len(p):loops[j]=i
    for i in range(2,len(poly)):
        tri(poly[0],poly[i-1],poly[i],rgb)
while loops:
    k=next(iter(loops))
    path=[]
    while k in loops:
        path.append(k)
        k=loops.pop(k)
    assert k==path[0]
    points.append(np.mean([points[j] for j in path],0)-[0,.015,0])
    for i,j in zip(path,path[1:]+path[:1]):tri(i,j,len(points)-1,[98,55,27])
P=np.array(points)
# Preserve the silhouette while bringing the underside up above head height.
P[:,1]=np.maximum(2.40+.128*P[:,2]+.14*(P[:,1]-1.86),P[:,1])
P[:,1]+=.085
F,C=faces,colors
def board(m,s,rgb):
    # Rectangular timber with a narrow bevel on its four long edges.
    x,y,z=np.array(s)*.5
    e=min(x,y,z)*.26
    start=len(points)
    for h in [-1,1]:
        for v,w in [(-y+e,-z),(y-e,-z),(y,-z+e),(y,z-e),(y-e,z),(-y+e,z),(-y,z-e),(-y,-z+e)]:
            points.append(np.array(m)+[x*h,v,w])
    for i in range(8):
        a,b=start+i,start+(i+1)%8
        col=np.array(rgb)*[1,1.14,1.02,1.1,.92,.84,.76,.9][i]
        tri(a,a+8,b,col)
        tri(b,a+8,b+8,col)
        if 1<=i<=6:
            tri(start,a,b,np.array(rgb)*1.22)
            tri(start+8,b+8,a+8,np.array(rgb)*1.22)
for name in ['shelter','hide']:
    landmark=name=='hide'
    points=(P*([1.06,.965,1.05] if landmark else [1,1,1])+([0,0,-.12] if landmark else [0,0,0])).tolist()
    faces,colors,groups=F.copy(),C.copy(),[-1]*len(F)
    w,back,front=(2,-1.85,1.5) if landmark else (1.85,-1.5,1.35)
    for z,h in [(front,2.69 if landmark else 2.78),(back,2.36 if landmark else 2.46)]:
        for x in [-w,w]:
            rod([x,-.16,z],[x,h,z],.146,[125,72,41],9)
            lash(np.array([x,h-.363,z]),[x,h,z],.165)
            lash(np.array([x,.12 if landmark else .26,z]),[x,.7,z],.164,2)
        rod([-w-.282,h-.126,z],[w+.282,h-.126,z],.154,[108,60,33],9)
        for side in [-1,1]:
            rod([side*(w+.274),h-.126,z],[side*(w+.292),h-.126,z],.113,[203,139,77])
            rod([side*w,h-.69,z],[side*(w-.53),h-.15,z],.068,[115,67,34],6)
    for i in range(8):
        board([0,.107+i*.284,back],[2*w+.065,.279,.164],np.array([123,75,43])*(1+.113*cos(4*i)))
    if not landmark:
        for i in range(11):
            board([0,.103,(i-5)*.3],[4,.251,.296],np.array([136,83,46])*(.93+.118*sin(i*4.3)))
        for x in [-1.74,1.74]:rod([x,-.052,-1.633],[x,-.052,1.633],.148,[79,46,29])
        board([0,.276,-.45],[1.849,.103,1.27],[154,119,67])
        for i in range(10):
            board([0,.34,-.965+.121*i],[1.8,.033,.118],[193,147+11*(i%2),75])
        rod([-.89,.459,-.946],[.89,.459,-.946],.146,[206,149,70],10)
        for x in [-.67,.66]:rod([x-.037,.459,-.946],[x+.037,.459,-.946],.15,[126,79,40],10)
    save(name)

load('watchfire')
fit(.967,.58,.967,0)
p[:,1]+=1.866
surface()
x,y,z=centres.T
r=np.hypot(x,z)
u=t[f].mean(1)
rim=(raw[:,0]>88)&(raw[:,1]>60)&(r>.244)
coal=((u>.52)&(r<.37))|((raw[:,0]>1.56*raw[:,1])&~rim)
colors=raw*[.67,.93,1.05]+[21,22,24]
colors[rim]=raw[rim]*[1.23,1.24,1.18]
colors[coal]=np.array([203,68,18])+np.outer(np.sin(3.7*np.arange(coal.sum())),[56,48,14])
detail()
rod([0,2.321,0],[0,2.357,0],.446,[99,70,52],16)
rod([0,1.925,0],[0,1.956,0],.332,[156,98,56],16)
for i in range(3):
    a=i*2*pi/3
    d=np.array([cos(a),0,sin(a)])
    rod(d*.794-[0,.084,0],d*.164+[0,1.917,0],.078,[118,69,38],7)
    for j in [.16,.23,1.59,1.66]:
        m=d*(.768-.315*j)+[0,j,0]
        rod(m,m-d*.018+[0,.056,0],.089,[184,121,60] if j<1 else [55,58,63])
    nxt=np.array([cos(a+2*pi/3),0,sin(a+2*pi/3)])
    rod(d*.364+[0,1.286,0],nxt*.364+[0,1.286,0],.041,[87,48,26],6)
for i in range(5):
    a=i*2*pi/5+.28
    lump(np.array([.765*cos(a),.095,.765*sin(a)]),.209+.035*sin(2*i),.207,[107,111,118])
for i in range(8):
    a=i*pi/4
    lump(np.array([.244*cos(a),2.365+.04*sin(i*5),.244*sin(a)]),.123,.101,[254,88+35*sin(i),16],5)
save('watchfire')
(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
