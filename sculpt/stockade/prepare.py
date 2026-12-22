"""Retopologize the four reduced TRELLIS models in game units. Reproject face paint."""
from pathlib import Path
import json
from math import sin,cos,pi
import numpy as np
from scipy.spatial import cKDTree
folder=Path(__file__).resolve().parent
models={}
def load(name):
    global points,faces,colors,p,f,paint,centres
    points,faces,colors=[],[],[]
    p,f=map(np.array,json.loads((folder/(name+'-low.json')).read_text()))
    tex=np.load(folder/(name+'-paint.npz'))
    q=(tex['coords']+.5)/tex['res']-.5
    paint=tex['rgb'][cKDTree(q).query(p[f].mean(1),k=15)[1]].mean(1)
    # Change handedness for Babylon. Keep vertical panels upright.
    p[:,0]*=-1
    if name=='chest':p[:]=p[:,[2,1,0]]*[-1,1,1]
    p[:]=(p-(p.max(0)+p.min(0))*.5)/np.ptp(p,axis=0)
    centres=p[f].mean(1)
    global tree
    tree=cKDTree(centres)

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
    for h in [-z,z]:
        ring=np.column_stack([path,np.full(8,h)])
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

def sampled(q,base,w=.38):
    return (1-w)*np.array(base)+w*paint[tree.query(q,k=7)[1]].mean(0)

iron=[61,66,72]
bronze=[196,122,47]
brass=[234,171,75]
rope=[188,129,66]
# Faceted nail heads, with the shank buried in a board.
def nail(v,n,r=.024,col=iron):
    v,n=np.array(v),np.array(n)
    spindle(v-r*.5*n,v+.68*r*n,r,col,7,[(0,0),(.2,1),(.55,.91),(1,0)])
def scar(v,s,col):
    # Tapered grain mark embedded in the face.
    x,y,z=v
    a,b,c=s
    spindle((x-a*.5,y-b*.5,z-c*.5),(x+a*.5,y+b*.5,z+c*.5),.009,col,4,[(0,0),(.32,1),(1,0)])
def plank(y,z,w,h,d,rgb,x=0):
    beam([x,y,z],[w,h,d],rgb,True)
    for side in [-1,1]:
        for j in range(3):
            t=j*4.7+y*9+side
            scar([x+.27*w*sin(t),y+h*.25*cos(t),z+side*d*.5],[w*(.16+.08*cos(t)),.014*sin(t),0],np.array(rgb)*(.74 if j==1 else 1.18))


load('chest')
# Fit the crown to the highest samples in successive slices across the lid.
zrow=np.linspace(-.5,.5,11)
ridge=np.array([p[np.abs(p[:,2]-z)<.055,1].max() for z in zrow])
curve=np.polyfit(zrow,(ridge+ridge[::-1])*.5,2)
def crown(z):
    return .986+np.polyval(curve,z)-np.polyval(curve,0)
for j in range(3):
    y=.125+j*.25
    plank(y,0,1.505,.249,.93,sampled([.13,y-.5,.46],[[123,69,40],[149,85,47],[132,74,43]][j],.27))
beam([0,.751,0],[1.47,.038,.92],[57,39,29],True)
# Build five curved lid boards and two continuous metal straps.
def arch(x,w,a,b,bot,top,col):
    path=[]
    for z in np.linspace(a,b,5):
        y0,y1=bot(z),top(z)
        h=w*.5
        r=min(.014,(y1-y0)*.24)
        path.append(np.array([[-h+r,y0], [h-r,y0],[h,y0+r],[h,y1-r],[h-r,y1],[-h+r,y1],[-h,y1-r],[-h,y0+r]])+np.array([x,0]))
    rings=[np.column_stack([v,np.full(8,z)]) for v,z in zip(path,np.linspace(a,b,5))]
    extrude(rings,np.outer([.66,.82,.96,1.17,1,1.19,.93,.83],col),np.array(col)*.89)
for j in range(5):
    a=-.502+j*.201
    col=sampled([.12,.46,a+.1],[[73,107,74],[80,119,82],[90,124,86],[76,108,76],[80,116,78]][j],.24)
    arch(0,1.58,a,a+.2011,lambda z:.76,crown,col)
    for x in [-.23,.62]:
        z=a+.087+.035*sin(64*x+j)
        scar([x,crown(z),z],[.19,0,.008],col*1.28)
for side in [-1,1]:
    x=side*.475
    arch(x,.126,-.519,.519,lambda z:crown(z)-.044,lambda z:crown(z)+.044,iron)
    for z in [-.36,.02,.36]:
        nail([x,crown(z)+.044,z],[0,1,0],.029,brass)
    for d in [-1,1]:
        beam([x,.375,d*.464],[.124,.75,.054],iron)
        beam([x,.805,.495*d],[.126,.122,.056],iron)
        for y in [.105,.613,.806]:
            nail([x,y,d*(.49 if y<.7 else .523)],[0,0,d],.028,brass)
        beam([side*.703,.069,d*.423],[.158,.138,.14],iron)
        nail([side*.714,.069,d*.493],[0,0,d],.019,bronze)
beam([0,.738,.49],[.278,.194,.066],bronze)
beam([0,.683,.535],[.117,.236,.042],brass)
beam([0,.622,.558],[.052,.055,.017],[68,43,28])
spindle([-.084,.753,.548],[.084,.753,.548],.037,brass,8,[(0,0),(.01,1),(.99,1),(1,0)])
for x in [-.098,.098]:nail([x,.774,.523],[0,0,1],.018,brass)
for d in [-1,1]:
    for y in [.125,.375,.625]:
        for k in [-1,1]:
            scar([.751*d,y+.045*k,.104*k],[0,.013,.42],[91,49,28] if k==1 else [167,101,63])
            nail([.752*d,y,.349*k],[d,0,0],.02)
    for y in [.25,.5]:
        scar([.751*d,y,0],[0,0,.95],[62,36,21])
    beam([d*.706,.806,.466],[.178,.113,.095],iron)
    nail([d*.719,.804,.514],[0,0,1],.02,bronze)
save('chest')


load('garden')
# Keep the reduced earth surface. Anchor both existing rows of roots at .26.
soil=p*[2.59,.36,1.77]+[0,.18,0]
for i,(x,y,z) in enumerate(soil):
    if y>.16:
        bed=.262+.014*cos((abs(z)-.42)*pi/.206)
        soil[i,1]=bed+np.clip((y-.264)*.44,-.01,.012)
    else:
        soil[i,1]=y*.22
points.extend(soil)
faces.extend(f)
for q,c in zip(centres,paint):
    colors.append(np.array([58,39,28])*.63+.37*np.minimum(c,[99,69,51]))
# Draw the furrows into the surface with narrow ridges of tilled earth.
rng=np.random.default_rng(291)
for z in [-.695,-.42,-.14,.14,.42,.695]:
    start=len(points)
    col=sampled([0,.24,z/1.94],[89,59,39],.42)
    profile=[(0,0)]+[(t,rng.uniform(.88,1.09)) for t in np.linspace(.04,.96,12)]+[(1,0)]
    spindle([-1.265,.23,z],[1.265,.23,z],.131,col,7,profile)
    for k in range(start,len(points)):
        v=points[k]
        v[1]=.23+(v[1]-.23)*.51+rng.uniform(-.009,.009)
        v[2]+=.017*sin(5*v[0]+z*12)
for i in range(27):
    x,z=rng.uniform([-1.17,-.73],[1.17,.73])
    r=rng.uniform(.022,.052)
    spindle([x,.232,z],[x+.009,.285+.65*r,z],r,[139,94,58] if i%4==0 else [98,67,46],5,[(0,0),(.55,1),(1,0)])
for d in [-1,1]:
    for j in range(2):
        y=.09+.181*j
        plank(y,.889*d,2.8,.18,.16,sampled([.1,y/.4-.5,.48*d],[137+16*j,78+12*j,43+7*j]))
        beam([1.319*d,y,0],[.16,.18,1.635],sampled([.48*d,y/.4-.5,.1],[139+13*j,83+9*j,47+6*j]))
        for v in [-1,1]:
            nail([v*1.19,y,d*.969],[0,0,d],.026)
            nail([d*1.399,y,.735*v],[d,0,0],.026)
    for s in [-1,1]:
        beam([1.25*d,.218,.809*s],[.191,.35,.19],[112,66,39])
        beam([1.25*d,.386,.809*s],[.19,.028,.188],[201,147,88])
save('garden')


# Regularize the shafts around each reconstructed tip. A slanted cut line
# lets bark facets finish at slightly different heights around the wood.
def stake(base,tip,r,cut,col,wood,seed,n=10):
    base=np.array(base)
    tip=np.array(tip)
    a=len(points)
    points.append(base)
    for t,scale in [(0,1),(.13,1.02),(.75*cut,.97),(cut,.93)]:
        for j in range(n):
            theta=2*pi*j/n+seed*.18
            h=t+(.037*sin(j*2.61+seed) if t==cut else 0)
            radial=np.array([cos(theta),0,-sin(theta)])*r*scale*(1+.041*sin(seed+j*3.2))
            points.append(base+h*(tip-base)+radial)
    top=len(points)
    points.append(tip)
    for j in range(n):
        u=a+1+j
        v=a+1+(j+1)%n
        tri(a,u,v,np.array(col)*.73)
        tone=np.array(col)*(.94+.116*sin(j*4.71+seed))
        for k in range(3):
            tri(u,u+n,v,tone*(.77+.097*k))
            tri(v,u+n,v+n,tone*(.86+.076*k))
            u+=n
            v+=n
        tri(u,top,v,np.array(wood)*(.98+.123*cos(j*4.4+seed)))
def cord(a,b,r,shade):
    spindle(a,b,r,shade,6,[(0,0),(.03,1),(.97,1),(1,0)])

load('spikes')
for g in [-1,0,1]:
    beam([0,.078,.49*g],[1.9,.154,.196],sampled([.3,-.39,.25*g],[129,78,45]),True)
    beam([.49*g,.191,0],[.19,.143,1.9],sampled([.25*g,-.3,.3],[144,84,47]))
    for d in [-1,1]:
        nail([.49*g,.262,.817*d],[0,1,0],.023)
        nail([.819*d,.155,.49*g],[0,1,0],.023)
    for h in [-1,0,1]:
        q=p[(abs(p[:,0]-.35*g)<.125)&(abs(p[:,2]-.35*h)<.125)]
        pick=q[q[:,1].argmax()]
        tip=pick*[1.93,.96,1.93]+[.051*g,.49,.051*h]
        a=np.array([.451*g,.025,.451*h])
        u=tip-a
        shade=sampled([.31*g,.025,.31*h],[152,86,45])
        end=sampled([.335*g,.31,.335*h],[245,191,119],.23)
        stake(a,tip,.116,.62,shade,end,3*g+h,9)
        for t in [.291,.347]:
            spindle(a+t*u,a+(t+.06)*u,.137,rope if t<.3 else [202,149,81],9,[(0,0),(.15,1),(.82,.99),(1,0)])
save('spikes')

load('palisade')
for i in range(7):
    x=(i-3)*.6
    q=p[np.abs(p[:,0]-x/4.2)<.063]
    peak=q[q[:,1].argmax()]
    height=2.79+.22*(i%2)
    tip=[x+np.clip(peak[0]*4.2-x,-.039,.039),height,peak[2]*.45]
    shade=sampled([x/4.2,-.2,.22],[131,82,48])*(1+.075*sin(i*3.54))
    end=sampled([x/4.2,peak[1]-.068,.08],[231,175,102])
    stake([x,0,0],tip,.253,1-.55/height,shade,end,i,12)
    for d in [-1,1]:
        for j in range(3):
            a=.132*sin(i*1.64+j*6.73+d)
            z=d*(.236-.36*abs(a))
            y=[.39,.84,1.9][j]+.11*sin(i+1.68*j)
            spindle([x+a,y-.19,z],[x+a+.013,y+.22,z],.033,shade*(.65 if j!=1 else 1.18),5,[(0,0),(.35,1),(1,0)])
plank(1.35,.261,4.1,.252,.18,[99,61,39])
# Rope passes over each tall log and folds around the rail.
for x in [-1.2,0,1.2]:
    for d in [-1,1]:
        z=.375+.023*d
        for shift in [-.023,.023]:
            col=rope if shift<0 else [207,153,82]
            a=[x-d*.133+shift,1.204,z]
            b=[x+d*.133+shift,1.497,z]
            cord(a,b,.027,col)
            cord([x-d*.16+shift,1.211,.096],a,.027,col)
            cord(b,[x+d*.16+shift,1.489,.096],.027,col)
save('palisade')
(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
