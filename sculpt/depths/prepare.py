"""Paint reduced TRELLIS meshes and fit separately articulated parts in game axes."""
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
    tree=cKDTree((tex['coords'][::2]+.5)/tex['res']-.5)
    paint=tex['rgb'][::2][tree.query(p[f].mean(1),k=15)[1]].mean(1)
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
def wraith():
    p,f,paint=init('wraith')
    root=joint('Mantle',-1,[0,1.353,0])
    head=joint('Hood',root,[0,1.54,.012])
    for s,side in [(-1,'L'),(1,'R')]:
        shoulder=joint('Shoulder.'+side,root,[s*.224,1.414,.006])
        sleeve=joint('Sleeve.'+side,shoulder,[s*.36,1.215,.085])
        joint('Claw.'+side,sleeve,[s*.51,1.132,.35])
    for i in [-1,0,1]:joint('Hem.'+str(i),root,[.172*i,.847,-.055])
    p*=np.array([-2.06,2.085,2.52])
    p[:,1]-=p[:,1].min()-.032
    p[:,2]+=.065
    # Tuck the fused fingertip mass back into the cuff before fitting claws.
    for v in p:
        x,y,z=v
        if abs(x)>.36 and y>.996 and z>.37:
            t=np.clip((z-.37)/.085,0,1)
            v[0]=x-.37*(x-np.sign(x)*.569)*t
            v[1]=y-.38*(y-1.123)*t
            v[2]=z-.34*(z-.37)*t
    for x,y,z in p:
        r=abs(x)
        if y>1.525:ids=blend(root,head,(y-1.525)/.13)
        elif r>.242 and .49<y<1.49 and (r>.402 or y>1.11 or (r>.32 and z>.16)):
            j=2+3*int(x>0)
            if z>.382 and y>.981:ids=blend(j+1,j+2,(z-.382)/.114)
            elif y<1.292:ids=blend(j,j+1,(1.292-y)/.158)
            else:ids=blend(root,j,(r-.242)/.127)
        elif y<.895:ids=blend(root,9 if r<.12 else 8+2*int(x>0),(.895-y)/.527)
        else:ids=root
        vertex([x,y,z],ids)
    x,y,z=p[f].mean(1).T
    coat=paint*[1.02,1.15,1.14]+[8,13,12]
    edge=np.clip((.58-y)/.49,0,1)
    coat+=edge[:,None]*[2,117,90]
    claw=(y>1)&(abs(x)>.46)&(z>.377)&(paint[:,1]>39)
    coat[claw]=[126,174,201]
    coat[(y>1.61)&(y<1.837)&(z>.02)&(abs(x)<.104)]=[6,5,15]
    colors.extend(coat)
    for s in [-1,1]:
        start=len(points)
        oval(head,[s*.061,1.777,.144],[.049,.016,.019],[68,225,255],6)
        oval(head,[s*.064,1.778,.159],[.031,.01,.009],[218,255,255],6)
        for q in points[start:]:
            q[1]+=.49*s*(q[0]-.061*s)
        hand=4 if s<0 else 7
        for j in [-1.5,-.5,.5,1.5]:
            start=np.array([s*(.558+.033*j),1.137,.437])
            knuckle=start+[s*.012*j,-.021,.105-.012*abs(j)]
            end=knuckle+[-.007*s,-.076+.015*abs(j),.038]
            loft(hand,[start,start+[0,0,.026],knuckle,end,end+[-.013*s,-.052,-.022]],
                 [0,.021,.018,.013,0],[[124,173,196],[155,205,222],[134,187,217],[193,236,238]],5)
        start=np.array([s*.502,1.119,.419])
        loft(hand,[start,start+[-s*.036,0,.033],start+[-s*.062,-.032,.077],start+[-s*.043,-.09,.086]],
             [0,.024,.019,0],[153,203,224],5)
    save('wraith')
def slime():
    p,f,paint=init('slime')
    root=joint('Puddle',-1,[0,0,0])
    core=joint('Core',root,[0,.218,0])
    top=joint('Crown',core,[0,.672,0])
    joint('Edge.L',root,[-.41,.028,0])
    joint('Edge.R',root,[.41,.028,0])
    p*=np.array([-1.51,2.35,1.47])
    p[:,1]-=p[:,1].min()+.023
    p[:,1]=np.maximum(p[:,1],0)
    # The original sculpt has two raised pupils. Seat the smooth eye caps
    # over a shallow socket so the old facets never poke through a lens.
    x,y,z=p.T
    u,v=abs(x)-.195,y-.513
    zone=(z>.275)&((u/.107)**2+(v/.166)**2<2.1)
    z[zone]=np.minimum(z[zone],(.473-.38*v-.36*u)[zone])
    for x,y,z in p:
        if y>.66:ids=blend(core,top,(y-.66)/.26)
        elif y<.154 and abs(x)>.42:ids=blend(root,3+int(x>0),min((abs(x)-.42)/.23,y/.106))
        else:ids=blend(root,core,(y-.106)/.242)
        vertex([x,y,z],ids)
    x,y,z=p[f].mean(1).T
    g=paint[:,1]
    light=np.clip((g-141)/86,-.53,.9)
    dome=np.clip((y-.21)/.75,0,1)
    coat=np.stack([23+110*dome+42*light,121+94*dome+49*light,51+15*dome+36*light],axis=1)
    # Paint over the projected pupil shadows. Lenses are rigged separately.
    coat[(g<105)&(z>.24)]=np.stack([25+98*dome,127+83*dome,54+13*dome],axis=1)[(g<105)&(z>.24)]
    gleam=((x-.138)/.13)**2+((z-.21)/.092)**2
    coat[(y>.7)&(gleam<1.18)]=[160,246,113]
    coat[(y>.7)&(gleam<.6)]=[228,255,212]
    coat[(y>.7)&(((x+.226)/.066)**2+((z-.208)/.057)**2<1.2)]=[173,245,135]
    coat[y<.13]+=[18,28,16]
    colors.extend(coat)
    for s in [-1,1]:
        start=len(points)
        at=np.array([s*.195,.513,.486])
        oval(core,at,[.107,.166,.061],[12,22,18],12)
        oval(core,at+[-.026,.065,.051],[.032,.043,.013],[221,255,236],7)
        oval(core,at+[.036,-.038,.055],[.013,.017,.009],[143,200,170],6)
        for q in points[start:]:
            q[2]-=.38*(q[1]-at[1])+s*.36*(q[0]-at[0])
    save('slime')
def mimic():
    p,f,paint=init('mimic')
    root=joint('Coffer',-1,[0,0,0])
    lid=joint('Lid',root,[0,.565,-.39])
    tongue=joint('Tongue',root,[0,.505,.225])
    middle=joint('Fold',tongue,[0,.519,.45])
    tip=joint('Tip',middle,[0,.34,.534])
    for x,y,z in p:
        # Hard lid weights everywhere except the leather fold at the hinge.
        if z<-.18:
            ids=blend(root,lid,(y+.103)/.126)
        elif y>.01:ids=lid
        elif abs(x)<.136 and z>.18 and y<-.03:
            if z>.421:ids=blend(middle,tip,(-y-.197)/.105)
            elif z>.31:ids=blend(tongue,middle,(z-.31)/.116)
            else:ids=blend(root,tongue,(z-.18)/.13)
            if y<-.186 and z<.397:ids=root
        else:ids=root
        v=[-x*1.21,max(0,(y+.414+.054*z)*1.52),z*1.24]
        vertex(v,ids)
    x,y,z=p[f].mean(1).T
    r,g,b=paint.T
    coat=paint*[1.36,1.57,1.5]+[11,16,19]
    # Reinforce cool iron, brass fasteners, warm wood and enamel in torchlight.
    iron=(g>r*.61)&(b>r*.55)&(r<148)
    coat[iron]=paint[iron]*[1.33,1.51,1.65]+[24,27,33]
    teeth=(r>124)&(g>r*.57)&(z>.06)&(y<.225)&(y>-.124)
    coat[teeth]=[244,223,185]
    red=(abs(x)<.108)&(z>.1)&(y<-.048)&(r>g*2.4)&(b>=g*.88)
    coat[red]=paint[red]*[1.36,1.45,1.36]+[24,12,25]
    colors.extend(coat)
    for s in [-1,1]:
        start=len(points)
        eye=np.array([s*.218,1.076,.397])
        oval(lid,eye,[.11,.053,.048],[52,19,7],9)
        oval(lid,eye+[0,0,.018],[.092,.043,.046],[255,141,6],9)
        oval(lid,eye+[0,0,.051],[.015,.039,.019],[60,23,4],6)
        for q in points[start:]:q[1]+=s*.31*(q[0]-eye[0])
    save('mimic')

if __name__=='__main__':
    wraith()
    slime()
    mimic()
