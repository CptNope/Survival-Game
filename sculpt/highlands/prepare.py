"""Build Highlands landmark meshes and modular POI details in world units."""
from pathlib import Path
import json
from math import sin,cos,pi
import numpy as np

folder=Path(__file__).resolve().parent
models={}
points,faces,colors=[],[],[]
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

timber=[127,74,42]
dark=[76,46,34]
stone=[116,122,122]
moss=[97,121,58]
red=[164,56,32]
teal=[40,107,112]
bone=[231,209,158]
canvas=[196,143,73]
def rod(a,b,r,col=timber,n=6):
    spindle(a,b,r,col,n,[(0,0),(0,1),(1,1),(1,0)])
def pillar(x,z,y,h,r,col=stone,n=8):
    spindle((x,y,z),(x,y+h,z),r,col,n,[(0,0),(0,.87),(.12,1),(.86,.98),(1,.87),(1,0)])
def block(x,y,z,w,h,d,col=stone,lean=0):
    # Clip each corner and inset the top and bottom edges.
    rings=[]
    for j,s in [(0,.86),(.11,1),(.84,.97),(1,.84)]:
        angle=.024*sin(x*3+y*5+z*7)
        ring=[]
        for u,v in [(-.8,-1),(.72,-1),(1,-.68),(1,.8),(.68,1),(-.73,1),(-1,.76),(-1,-.7)]:
            a,b=u*w*s*.5,-v*d*s*.5
            ring.append([x+a*cos(angle)+b*sin(angle)+lean*j,y+j*h,z+b*cos(angle)-a*sin(angle)])
        rings.append(ring)
    extrude(rings,np.outer([1.1,.9,1.03,.93,1,.87,.98,.84],col),np.array(col)*1.12)
def finish(name):
    save(name)
    clear()
def copy(source,kind,m,s,turn=0):
    data=json.loads((folder.parent/source/'forms.json').read_text())[kind]
    p=np.array(data['p'])
    p=((p-p.min(0))/np.ptp(p,axis=0)-[.5,0,.5])*s
    c,t=cos(turn),sin(turn)
    p=p@np.array([[c,0,-t],[0,1,0],[t,0,c]])+m
    faces.extend(np.array(data['f'])+len(points))
    points.extend(p)
    colors.extend(data['c'])
def diamond(x,y,z,size,col=brass):
    rotated([x,y,z],[size,size,.055],pi/4,col)

# Ember Camp. Curved canvas edges, split flap, stitched ridge and tied stays.
cx=-.32
for i in range(8):
    beam([cx+(i-3.5)*.27,.071,.1],[.263,.17,2.38],np.array(timber)*(.85+.19*sin(i*3)))
for side in [-1,1]:
    x=cx+side*1.12
    for k in range(5):
        z=(k-2)*.51+.1
        rotated([cx+side*.56,.976,z],[.056,2.19,.523],side*.54,np.array(canvas)*(.94+.07*cos(3*k)))
        if k in (0,4):
            rotated([cx+side*.58,.992,z+(.19 if k==4 else -.19)],[.078,2.22,.124],side*.54,red)
    rod((x,.06,-1.23),(x,.06,1.43),.066,dark)
    for z in (-1.21,1.41):
        rod((x,.02,z),(cx,.02+1.92,z),.06,timber)
        rod((cx+side*.83,.57,z),(x+side*.47,.09,z),.018,bone,4)
        rod((x+side*.46,-.22,z),(x+side*.53,.23,z),.059,dark)
        # An angled edge to the tied-open entrance.
        rod((cx,1.85,z),(cx+side*.70,.14,z),.04,red)
        rod((cx+side*.57,.19,z),(cx+side*.71,.19,z),.065,brass)
    for z in (-.75,.94):
        rod((x,.066,z),(cx,1.95,z),.027,bone)
    for i in range(3):
        rotated([cx+side*(.88-i*.06),.58+i*.14,.1],[.066,.26,.32-i*.09],side*.54,red)
rod((cx,1.94,-1.45),(cx,1.94,1.68),.084,dark,8)
rod((cx,-.12,1.32),(cx,2.09,1.32),.07)
extrude([[(cx-1.08,.11,z),(cx+1.08,.11,z),(cx,1.91,z)] for z in [1.28,1.32]],[dark]*3,[133,78,42])
beam([cx,.19,.4],[1.32,.088,1.38],teal)
rod((cx-.65,.36,.93),(cx+.65,.36,.93),.17,teal,9)
copy('stockade','chest',[-1.8,-.07,-2.3],[1.08,.73,.91],.2)
finish('landCamp')

# The old watch post. Dressed blocks with staggered joints, lichen and a
# corbel under the broken end of the lintel.
for row in range(5):
    count=6+row%2
    for k in range(count):
        w=6/count
        x=-3+w*(k+.5)
        col=np.array(stone)*(.87+.16*cos(k+row*7))
        block(x,row*.56-(.46 if not row else 0),2.2,w-.006,(1.02 if not row else .56)-(.18 if row==4 and k%3==1 else 0),.72,col)
        if row==4 and k%3!=1:block(x,2.74,2.19,.88,.155,.8,moss)
for side in [-1,1]:
    x=side*1.7
    block(x,-.49,-.6,1.24,.87,1.36)
    for k in range(4 if side>0 else 6):
        block(x,.37+k*.51,-.6,.88,.514,1.04,np.array(stone)*(.95+.11*cos(k*4)))
    block(x,.84,-.61,1,.12,1.21,iron)
    block(x,2.25,-.61,.99,.16,1.16,iron)
    diamond(x,1.66,-1.14,.39,iron)
    diamond(x,1.66,-1.18,.23,brass)
    if side==1:
        block(x,2.4,-.6,.78,.92,.94,[94,94,90],-.19)
    block(x-side*.082,3.16,-.6,1.15,.28,1.22)
block(-.18,3.37,-.6,4.28,.5,1.18)
block(-.19,3.84,-.6,4.35,.16,1.24,moss)
block(0,3.23,-.62,.69,.84,1.41,[83,88,94])
diamond(0,3.65,-1.35,.34,brass)
diamond(0,3.65,-1.39,.19,teal)
for i in range(5):
    size=.84+i%2*.39
    block(-2+i*1.1,-.31,-2.5,size,.76+.23*(i%2),.83,stone,.08*sin(i))
    block(-2+i*1.1,.39+.23*(i%2),-2.5,.77,.14,.77,moss)
copy('grove','rock',[2.75,-.26,1.32],[1.23,1.26,1.24])
block(0,-.16,.1,.88,.55,.88)
block(0,.39,.1,.71,.2,.71,bronze)
diamond(0,.32,-.36,.23,brass)
finish('landRuin')

copy('stockade','chest',[0,-.04,.75],[1.55,.91,.88],pi)
for i in range(3):
    x=-2.7+.08*(i%2)
    y=.14+.26*i
    rod((x,y,-2.1),(x,y,.1),.158,dark,8)
    rod((x,y,-2.11),(x,y,.11),.118,canvas,8)
    for z in [-1.9,-.27]:rod((x,y,z),(x,y,z+.06),.17,rope,8)
finish('landShelter')

for i in range(6):
    angle=i*pi/3
    x,z=3*cos(angle),3*sin(angle)
    block(x,-.51,z,1.12,.82,1.1)
    block(x,.19,z,.79,2.24+.15*sin(i*4),.76,np.array(stone)*(.95+.1*sin(i)),.08*cos(i))
    block(x,.49,z,.87,.19,.85,moss)
    block(x,1.91,z,.86,.12,.83,bronze)
    for side in [-1,1]:
        diamond(x,1.48,z+side*.385,.33,iron)
        diamond(x,1.48,z+side*.416,.19,brass)
pillar(0,0,-.32,.64,.98)
pillar(0,0,.27,.55,.71,iron)
pillar(0,0,.78,.22,.88)
pillar(0,0,.99,.08,.64,bronze)
spindle((0,.97,0),(0,1.88,0),.49,brass,6,[(0,0),(.23,1),(.64,.79),(1,0)])
finish('landCircle')

# Lookout. Socketed feet, cross bracing, rails and a bound hip roof.
for sx in [-1,1]:
    for sz in [-1,1]:
        x,z=sx*2.1,sz*2.1
        block(x,-.73,z,.81,1.04,.81)
        block(x,.29,z,.65,.16,.65,iron)
        for h in [.5,4.83,5.11]:
            d=2.1-.75*h/6.2
            pillar(sx*d,sz*d,h,.124,.235,rope)
        rod([sx*1.97,8.22,sz*1.97],[0,9.77,0],.073,dark)
        rod([sx*1.71,5.98,sz*1.71],[sx*1.71,7.34,sz*1.71],.096)
    rod([sx*2,1,-2],[sx*1.5,4.88,1.5],.11)
    rod([sx*2,1,2],[sx*1.5,4.88,-1.5],.11)
    for h,r in [(5.96,1.61),(8.17,1.94),(8.71,1.32),(9.21,.69)]:
        beam([0,h,sx*r],[2*r+.22,.15,.136],dark,True)
        beam([sx*r,h,0],[.136,.15,2*r+.22],dark)
    for i in range(7):
        x=(i-3)*.46
        beam([x,6.77,sx*1.65],[.078,.97,.078],timber)
        if sx<0:beam([-1.65,6.77,x],[.078,.97,.078],timber)
    beam([sx*1.56,5.19,0],[.21,.2,3.45],timber)
    beam([0,5.19,sx*1.56],[3.45,.2,.21],timber,True)
for i in range(9):beam([.38*(i-4),6.31,0],[.372,.062,3.52],np.array(timber)*(.83+.16*cos(i*4)))
pillar(0,0,10.21,.23,.103,brass)
finish('detailTower')

for y,h,r,c in [(-.47,.55,2.02,iron),(.18,.16,1.62,iron),(.29,.1,1.48,bronze),(.35,.18,1.16,stone),(.46,.31,.87,iron),(.76,.13,.69,brass),(3.27,.16,.505,bronze),(3.43,.13,.51,iron)]:
    pillar(.11 if y>3 else 0,0,y,h,r,c,9)
for side in [-1,1]:
    for a in [-1,1]:
        rod((.07,2.92,.49*side),(.07+.42*a,2.2,.49*side),.045,brass)
        rod((.07+.42*a,2.2,.49*side),(.07,1.48,.54*side),.045,brass)
    diamond(.07,1.22,side*.56,.205,teal)
for i in range(5):
    a=i*2*pi/5+.5
    x,z=2.5*cos(a),2.5*sin(a)
    pillar(x,z,-.69,.9,.45,iron,6)
    pillar(x*1.034,z*1.034,.63+i%2*.5,.09,.212,brass,6)
finish('detailWaystone')

# Bring the den's entrance forward of the earth mound.
spindle((0,-.41,2.06),(0,1.71,2.06),1.16,[29,24,28],10,[(0,0),(.09,1),(.51,1),(.84,.74),(1,0)])
for i in range(9):
    a=i*pi/8
    x,y=1.28*cos(a),.46+1.32*sin(a)
    rotated([x,y,2.19],[.73,.66,.85],a,np.array(stone)*(.7+.17*sin(i*2)))
    if i in [2,3,5,6]:rotated([x,y+.22,2.21],[.78,.31,.92],a,moss)
for x in [-1.27,1.27]:
    block(x,-.52,2.24,.81,1,.945)
    rod((x*.56,.15,2.88),(x*.89,1.24,2.72),.092,bone)
for x in [-.4,.4]:copy('grove','rock',[x*5,-.22,1.08],[2.23,1.74,1.9],x)
finish('detailDen')

def hoops(x,z):
    for y in [.11,.71,.884]:pillar(x,z,y,.071,.37,iron,9)
    pillar(x,z,.93,.017,.296,timber,9)
def lamp(x,y,z):
    for d in [-.17,.17]:pillar(x,z,y+d,.065,.184,bronze,6)
    for d in [-.116,.116]:rod((x+d,y-.16,z),(x+d,y+.21,z),.023,iron)
for side in [-1,1]:
    z=-.4+side*.99
    for i in range(8):
        a=i*pi/4
        rod((-2.5,.62,z),(-2.5+.51*cos(a),.62+.51*sin(a),z),.041,canvas)
        rod((-2.5+.53*cos(a),.62+.53*sin(a),z),(-2.5+.53*cos(a+pi/4),.62+.53*sin(a+pi/4),z),.069,timber)
    rod((-2.5,.62,z-.12),(-2.5,.62,z+.12),.127,bronze,8)
    for i in range(3):beam([-2.2,1.145+i*.18,-.4+side*.767],[2.64,.148,.054],timber,True)
for i in range(9):
    x=.84+i*.29
    c=teal if i%2 else bone
    rod((x,2.193,-.34),(x,2.64,1.75),.151,c,8)
    beam([x,2.476,1.78],[.288,.293+.052*(i%2),.062],c)
    diamond(x,2.39,1.82,.081,bronze)
for x in [.9,3.1]:
    for z in [1.6,-.2]:pillar(x,z,-.4,.72,.115,dark)
    rod((x,2.43,1.6),(x,2.64,1.6),.11,rope)
for x in [-1,1]:
    rod((2+.16*x,1.31,-.1),(2+.32*x,1.08,.24),.109,[99,57,85])
    rod((2+.32*x,1.08,.24),(2+.32*x,1.11,.37),.082,canvas)
    rod((2+.076*x,1.63,.039),(2+.076*x,1.63,.105),.022,dark)
pillar(2,-.1,1.31,.115,.283,teal)
pillar(2,-.1,1.82,.066,.239,bronze)
# Ribbed canvas over the cart bed. Extrude the rounded canopy along X.
arch=[(-.84,1.46),(.84,1.46),(.84,2.09),(.74,2.42),(.44,2.74),(0,2.84),(-.44,2.74),(-.74,2.42),(-.84,2.09)]
for x in [-3.48,-2.84,-2.2,-1.56]:
    cloth=np.array(bone)*(.99+.055*cos(x*5))
    # Local X becomes -Z, extrusion direction +X.
    extrude([[[u,h,-.4-z] for z,h in arch] for u in [x,x+.64]],np.outer([.62,.9,.96,1,1,1,.99,.87,.84],cloth),cloth*.75)
for x in [-3.48,-2.84,-2.2,-1.56,-.92]:
    for j in range(1,len(arch)):
        z,h=arch[j]
        b,y=arch[(j+1)%len(arch)]
        rod([x,h,-.4-z],[x,y,-.4-b],.043,dark if x in [-3.48,-.92] else bronze)
for x in [-3.45,-.96]:
    for side in [-1,1]:
        beam([x,1.31,-.4+side*.79],[.13,.76,.13],dark)
        nail([x,1.31,-.4+side*.852],[0,0,side],.048,brass)
hoops(.3,2.2)
lamp(.9,2.2,1.6)
finish('detailTrader')

pillar(0,0,-.46,.53,1.68,iron)
pillar(0,0,.18,.056,1.46,bronze)
for y in [.84,2.14]:
    beam([0,y,-.2],[1.88,.13,1.41],iron,True)
    beam([0,y+.067,-.2],[1.83,.057,1.36],brass,True)
for x in [-.62,.62]:
    for y in [1.02,2.03]:block(x,y-.07,-.2,.34,.126,1.03,bronze)
    diamond(x,1.52,.277,.22,brass)
for x in [-.072,.072]:diamond(x,1.69,.034,.05,brass)
pillar(0,-.2,3,.31,.108,brass)
pillar(0,.95,.33,.06,.33,brass)
pillar(0,.95,.39,.03,.249,dark)
for y in [1.86,2.91]:beam([1.63,y,.2],[.58,.064,.071],brass,True)
for z in [.162,.238]:
    diamond(1.62,2.4,z,.254,bone)
    diamond(1.62,2.4,z+.042*np.sign(z-.2),.135,bronze)
finish('detailShrine')

for m,x,y,z in [('Cairn',1.1,2.05,.26),('Cache',1.22,1.5,-.3)]:
    for h in [-.11,.12]:
        pillar(x-.21,z,y+h,.061,.065,rope)
    for k in [-1,1]:
        rotated([x+.29,y+k*.096,z],[.262,.126,.044],k*.29,red)
        diamond(x,y,z+k*.027,.127,bone)
    for i in range(7):
        a=i*2*pi/7
        block(cos(a)*.87,-.26,sin(a)*.73,.39,.452+.1*sin(i),.31,np.array(stone)*(.86+.11*sin(i)))
    finish('detail'+m)

for s in [-1,1]:
    for i in range(3):
        rotated([-.23+i*.16,.68+i*.249,s*(.73+.16*i)],[5.66-.54*i,.23,.11],.04*sin(i*2+s),timber)
    rod((.95,5.5,.25),(-2.62,1.2,s*.88),.024,rope)
    rod((.95,5.5,.25),(2.6,1.2,s*.88),.024,rope)
for i in range(6):rotated([-.64+.39*i,5.41,.301],[.057,.28,.05],.15,rope)
for i in range(5):rotated([1.14+.172*i,4.9,.28],[.17,.35+.27*cos(i*3),.049],0,bone)
hoops(2.6,-1.4)
for i in range(5):
    x=-2.55+i*.52
    rotated([x,1.02+.08*(x+1.5),0],[.5,.057,1.8],.08,np.array(timber)*(.75+.16*sin(i*3)))
finish('detailWreck')

for i in range(4):
    a=.6+i*pi*.5
    x,z=3.6*cos(a),3.6*sin(a)
    for j in range(4):
        b=j*pi*.5+i
        rod((x,-.18,z),(x+.57*cos(b),.04,z+.57*sin(b)),.115,dark)
        rod((x,1.32,z),(x+.88*cos(b),2.77,z+.88*sin(b)),.096,timber)
        spindle((x+.91*cos(b),1.96+.15*sin(b),z+.91*sin(b)),(x+.67*cos(b),3.68+.26*cos(b),z+.67*sin(b)),.842,[83+10*j,126+9*j,51],6,[(0,0),(.31,.96),(.62,1),(1,0)])
for y in [.061,.21,.45]:pillar(.4,1.4,y,.071,.377,rope,8)
finish('detailOrchard')
for kind,h,col in [('Spring',.228,[50,149,166]),('Oasis',.207,[36,107,137])]:
    pillar(0,0,-.61,.747,2.77,stone if kind=='Spring' else canvas,11)
    for i in range(3):
        pillar(0,0,h-.03+i*.009,.035,2.28-i*.42,np.array(col)*(1.18-.16*i),11)
    for i in range(12):
        a=i*pi/6
        x,z=cos(a)*2.93,sin(a)*2.93
        block(x,-.5,z,.91,.92+.21*cos(3*i),.81,iron if kind=='Spring' else [182,138,81])
        for j in range(4):
            dx,dz=cos(a+j),sin(a+j)
            spindle([x,.08,z],[x+.54*dx,.84+.45*cos(j*3+i),z+.54*dz],.088,moss if kind=='Oasis' else [131,157,143],4,[(0,0),(.39,1),(1,0)])
    finish('detail'+kind)
for side in [-1,1]:
    for z in [-1.42,1.42]:
        pillar(1.6*side,z,-.86,1.42,.218,dark)
        pillar(1.6*side,z,.36,.115,.249,rope)
        beam([1.641*side,3.26,z],[.21,2.16,.21],dark)
        rod([2.13*side,4.25,z*1.5],[0,5.89,0],.088,timber)
    rod([side*1.61,.4,1.41],[side*1.51,2.11,-1.34],.096,timber)
    for k in range(8):
        c=np.array(timber)*(.74+.15*sin(k*2))
        beam([1.05*side,2.414+k*.24,1.594],[1.29,.223,.102],c,True)
        beam([1.694*side,2.414+k*.24,0],[.1,.223,2.96],c)
    for y,r in [(4.26,2.13),(4.72,1.55),(5.21,.94)]:
        beam([side*r,y,0],[.12,.13,2*r+.14],dark)
        beam([0,y,side*r],[2*r+.14,.13,.12],dark,True)
    beam([1.77*side,3.36,0],[.08,1.05,1.22],dark)
    for j in [-1,1]:
        beam([1.82*side,3.36,j*.244],[.04,.77,.38],canvas)
        beam([1.83*side,3.36+j*.46,0],[.13,.11,1.42],timber)
lamp(.9,3.95,1.72)
finish('detailHut')
(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
