"""Retopologize the three reduced TRELLIS models in game units. Reproject face paint."""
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
    # Change handedness for Babylon. Align the major axes.
    p[:,0]*=-1
    if name=='chest' and np.ptp(p[:,0])<np.ptp(p[:,2]):p[:]=p[:,[2,1,0]]*[-1,1,1]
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
def clear():
    points.clear()
    faces.clear()
    colors.clear()
def rotated(m,s,angle,rgb):
    j=len(points)
    beam([0,0,0],s,rgb)
    c,a=cos(angle),sin(angle)
    for k in range(j,len(points)):
        x,y,z=points[k]
        points[k]=np.array([x*c-y*a,x*a+y*c,z])+m
def plank(y,z,w,h,d,rgb,x=0):
    beam([x,y,z],[w,h,d],rgb,True)
    for side in [-1,1]:
        for j in range(3):
            t=j*4.7+y*9+side
            scar([x+.27*w*sin(t),y+h*.25*cos(t),z+side*d*.5],[w*(.16+.08*cos(t)),.014*sin(t),0],np.array(rgb)*(.74 if j==1 else 1.18))

load('brazier')
# Retain the recovered pedestal and bowl, pressing the top below the coals.
shape=p*[.726,1.228,.726]+[0,.614,0]
shape[:,1]-=np.maximum(0,shape[:,1]-1.057)*.79
points.extend(shape)
faces.extend(f)
for (x,y,z),rgb in zip(centres,paint):
    coal=y>.414 and x*x+z*z<.145
    colors.append((rgb*.30+[189,50,5]) if coal else np.array([42,48,60])+rgb*.32)
def collar(y,h,r,c,n=12):
    spindle([0,y-h/2,0],[0,y+h/2,0],r,c,n,[(0,0),(0,.91),(.23,1),(.77,1),(1,.91),(1,0)])
collar(.043,.086,.267,[53,60,71])
collar(.219,.045,.133,bronze)
collar(.79,.049,.127,bronze)
collar(1.023,.125,.355,[58,63,77])
collar(1.099,.056,.38,[104,99,94])
collar(1.128,.048,.313,[237,74,10])
for i in range(12):
    a=(i+.5)*pi/6
    d=np.array([cos(a),0,sin(a)])
    spindle(.328*d+[0,1.024,0],.381*d+[0,1.024,0],.044,[213,145,67],4,[(0,0),(.45,1),(1,0)])
rng=np.random.default_rng(52)
for n,r,h in [(11,.223,1.209),(6,.129,1.236),(1,0,1.25)]:
    for j in range(n):
        a=2*pi*j/n+r
        m=[r*cos(a),1.113,r*sin(a)]
        c=[255,83,13] if j%3==0 else [246,152,24] if j%3==1 else [193,49,13]
        spindle(m,[m[0]+.023,h-rng.uniform(0,.024),m[2]-.015],rng.uniform(.071,.094),c,5,[(0,0),(.37,1),(.77,.76),(1,0)])
save('brazier')

load('chest')
# Fit the recovered lid arc to a hollow trunk and the existing rear hinge.
bins=np.linspace(-.48,.48,13)
crest=np.array([p[np.abs(p[:,2]-z)<.052,1].max() for z in bins])
curve=np.polyfit(bins,(crest+crest[::-1])*.5,4)
def crown(z):
    return .822+.68*(np.polyval(curve,z/.834)-np.polyval(curve,0))
def arch(x,w,a,b,bot,top,col,steps=2):
    rings=[]
    for z in np.linspace(a,b,steps+1):
        y0,y1=bot(z),top(z)
        assert y1>y0
        h=w*.5
        r=min(.012,(y1-y0)*.22)
        path=np.array([[-h+r,y0],[h-r,y0],[h,y0+r],[h,y1-r],[h-r,y1],[-h+r,y1],[-h,y1-r],[-h,y0+r]])+[x,0]
        rings.append(np.column_stack([path,np.full(8,z)]))
    extrude(rings,np.outer([.64,.83,.94,1.15,1,1.17,.91,.77],col),np.array(col)*.89)

for boss in [False,True]:
    clear()
    band=np.array([218,151,55] if boss else [107,119,126])
    trim=np.array([135,79,37] if boss else [53,58,68])
    stud=np.array([255,211,106] if boss else [182,166,143])
    black=[23,16,19]
    def timber(j):
        c=sampled([.12,j*.21-.36,.458],[151,69,36],.34)
        return (c*[.32,.43,.72]+[27,12,33] if boss else c)*(1+.08*sin(j*4.2))
    beam([0,.07,0],[1.18,.12,.806],trim,True)
    beam([0,.167,0],[1.044,.103,.698],[49,29,28],True)
    for d in [-1,1]:
        for i in range(3):
            y=.21+.161*i
            plank(y,.352*d,1.133,.16,.082,timber(i))
            beam([d*.527,y,0],[.082,.16,.633],timber(2-i)*.93)
        # Two short straps leave the interior open.
        for e in [-1,1]:
            beam([d*.412,.363,e*.39],[.09,.504,.047],band)
            beam([d*.535,.10,e*.35],[.126,.167,.132],trim)
            for y in [.195,.519]:
                nail([d*.412,y,e*.414],[0,0,e],.021,stud)
            nail([d*.539,.107,e*.416],[0,0,e],.018,band)
            beam([d*.531,.385,e*.353],[.083,.443,.084],timber(2)*.86)
        beam([0,.592,d*.351],[1.144,.05,.089],trim,True)
        beam([d*.531,.592,0],[.092,.05,.622],trim)
        spindle([d*.412-.074,.614,-.4],[d*.412+.074,.614,-.4],.036,band,8,[(0,0),(.05,1),(.95,1),(1,0)])
    rotated([0,.465,.412],[.218,.218,.04],pi/4,trim)
    rotated([0,.465,.432],[.187,.187,.013],pi/4,band)
    for side in [-1,1]:
        nail([.092*side,.465,.439],[0,0,1],.014,stud)
    spindle([0,.485,.435],[0,.485,.447],.033,black,9,[(0,0),(.12,1),(.96,1),(1,0)])
    beam([0,.436,.441],[.033,.061,.01],black)
    save('hoard' if boss else 'chest')
    clear()
    # Inset underside inside the open cavity and leave the lock on the body.
    beam([0,.646,0],[1.156,.052,.796],trim,True)
    for i in range(4):
        beam([0,.619,(i-1.5)*.147],[.949,.032,.146],timber(i)*.84,True)
    for side in [-1,1]:
        beam([side*.411,.595,0],[.056,.027,.582],band*.84)
        for z in [-.22,.22]:
            nail([side*.411,.581,z],[0,-1,0],.015,stud)
    for j in range(7):
        z=(j-3)*.111
        arch(0,1.136,z-.055,z+.055,lambda t:.645,crown,timber(j%3)*1.08)
    for side in [-1,1]:
        x=.412*side
        arch(x,.094,-.403,.403,lambda z:.621,lambda z:crown(z)+.026,band,10)
        for z in [-.305,0,.305]:
            nail([x,crown(z)+.025,z],[0,1,z*1.4],.021,stud)
        for d in [-1,1]:
            beam([side*.544,.667,.353*d],[.102,.09,.114],trim)
            nail([side*.545,.667,.41*d],[0,0,d],.017,stud)
    beam([0,.643,.415],[.086,.107,.043],band)
    save('crown' if boss else 'lid')

load('shrine')
# The entrance has its own guardian. This bust is seated on the shrine only.
points.extend(p*[1.49,1.87,1.681]+[0,2.34,.112])
faces.extend(f)
for (x,y,z),color in zip(centres,paint):
    ink=.84+.23*np.clip((y+.4)*1.3,0,1)
    if z>.428:ink*=.68
    if .137<z<.237 and ((abs(x)-.177)/.058)**2+((y-.112-.32*(abs(x)-.177))/.024)**2<1:
        ink*=.49
    colors.append((color*.86+[27,31,31])*ink)
def step(y,h,size,rgb,corner=.115):
    rings=[]
    bevel=min(.023,h*.22)
    for dy,r in [(0,bevel),(bevel,0),(h-bevel,0),(h,bevel)]:
        a=size/2-r
        b=a-corner
        path=[(-b,-a),(b,-a),(a,-b),(a,b),(b,a),(-b,a),(-a,b),(-a,-b)]
        rings.append(np.array([[x,y+dy,-z] for x,z in path]))
    start=len(colors)
    extrude(rings,np.outer([1,.91,.94,.89,.97,.92,1,.89],rgb),np.array(rgb)*1.11)
    for i in range(16):
        colors[start+i]*=.69
        colors[start+32+i]*=1.18
stone=np.array([64,79,86])
for args in [(0,.216,1.7,stone),(.21,.145,1.45,stone*1.39),(.35,.071,1.246,bronze),(.416,.842,1.14,stone*.84),(1.25,.06,1.239,bronze),(1.309,.15,1.46,stone*1.4)]:
    step(*args)
for d in [-1,1]:
    for x in [-.407,.407]:
        beam([x,.836,d*.572],[.059,.831,.067],bronze)
        for y in [.494,1.171]:
            nail([x,y,d*.604],[0,0,d],.026,brass)
    rotated([0,.835,.568*d],[.478,.478,.049],pi*.25,bronze)
    rotated([0,.835,.594*d],[.408,.408,.022],pi*.25,[24,36,42])
    for h in [-1,1]:
        rotated([0,.835+.264*h,.605*d],[.063,.063,.028],pi*.25,brass)
    beam([d*.57,.836,0],[.036,.75,.117],stone*1.18)
save('shrine')
clear()
spindle([0,-.177,0],[0,.177,0],.117,[104,244,218],6,[(0,0),(.41,1),(.56,1),(1,0)])
save('rune')
(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
