"""Paint reduced TRELLIS shells and fit separately articulated parts in game axes."""
from pathlib import Path
import numpy as np, json
from scipy.spatial import cKDTree
import math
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
def eye(points,faces,colors,skin,at,sign,iris):
    # Paint the iris and catchlight as small facets of the same head mesh.
    # The original voxel colours are too coarse to survive reduction here.
    n=np.array([sign*(.63),0,.777])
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
    rim=fan(0,0,.077,.041,.019,[25,18,15])
    inner=pt(0,0,-.061)
    for i in range(8):
        faces.append([inner,rim[i],rim[(i+1)%8]])
        colors.append([37,26,19])
    fan(0,0,.035,.031,.028,iris)
    fan(-sign*.004,.004,.015,.022,.037,[15,12,11])
    fan(-sign*.014,.015,.009,.009,.046,[248,241,210])


def inherited(path):
    global points,faces,colors,skin,names,parents,joints
    d=json.loads((folder.parent/(path+'-skin.json')).read_text())
    points=(np.reshape(d['p'],(-1,3))/10000).tolist()
    faces,colors,skin=[np.reshape(d[k],(-1,3)).tolist() for k in ('f','c','skin')]
    names,parents,joints=d.get('names',[]),d.get('parents',[]),d['joints']

def canine(kind):
    global colors,names,parents,joints
    old=kind=='rime'
    first=kind=='first'
    if first:
        inherited('fauna/wolf')
        c=np.array(colors)
        value=c.mean(1)[:,None]
        fur=value*[.29,.34,.45]+[9,7,7]+np.maximum(value-140,0)*[.98,.71,.49]
        fur[-80:]=c[-80:]
        colors=list(fur)
        for q in points:
            q[0]*=1+.14*np.clip((q[1]-.71)/.56,0,1)*np.clip((1.29-q[2])/.4,0,1)
    else:
        p,f,paint=init('icewolf')
        joints=[[0,0,0]]
        for part in range(3):
            for i in range(4):
                front=i%2
                x=(.253 if front else .28)*(-1 if i<2 else 1)
                y=[1.065,.565,.16][part]
                z=([.623,.555,.621] if front else [-.592,-.547,-.737])[part]
                joints.append([x,y,z])
        joints.extend([[0,1.351,.737],[0,1.20,-.806]])
        # Use the separate tail island below the rump to avoid borrowing
        # skin weights from the overlapping rear legs.
        from scipy.sparse import csr_matrix
        from scipy.sparse.csgraph import connected_components
        g=csr_matrix((np.ones(f.size),(f.ravel(),np.roll(f,1,1).ravel())),shape=(len(p),len(p)))
        sub=np.where(p[:,1]<-.042)[0]
        _,label=connected_components(g[sub][:,sub],directed=False)
        tailids=set(sub[label==label[p[sub,2].argmin()]])
        for n,(x,y,z) in enumerate(p):
            tail=n in tailids if y<-.042 else z<-.28
            front=z>0
            i=(2 if x<0 else 0)+int(front)
            low=np.clip((-.065-y)/.262,0,1)
            if tail:
                x+=.022
                z-=.009
            else:
                x-=np.interp(z,[-.29,-.1,.21,.38,.494],[-.012,.009,.017,.007,-.01])
                x*=1-.22*low
                if not front:z+=(.029 if i==2 else -.029)*low
                elif i==1:z-=.013*low
            x*=-2.65
            y=max(0,(y+.379)*2.723)
            z*=3.143
            if old:
                x*=1+.173*np.clip((y-.8)/.5,0,1)*np.clip((1.29-z)/.32,0,1)
                y+=.097*np.clip((y-1.07)/.54,0,1)*np.clip((1.22-z)/.41,0,1)
            if tail:ids=blend(0,14,(-z-.843)/.241)
            elif y>1.184 and z>.28:ids=blend(0,13,min((y-1.03)/.415,(z-.34)/.48))
            elif y<.25:ids=blend(5+i,9+i,(.25-y)/.125)
            elif y<.69:ids=blend(1+i,5+i,(.69-y)/.25)
            else:ids=blend(0,1+i,min((1.184-y)/.451,(abs(z)-.16)/.282,(abs(x)-.012)/.14))
            vertex([x,y,z],ids)
        x,y,z=p[f].mean(1).T
        light=paint.mean(1)[:,None]
        coat=light*[1.14,1.06,.96]+[-43,1,48]
        if old:
            coat=light*[1.14,1.08,.98]+[-14,15,44]
            mask=(y>.217)&(y<.298)&(z>.37)&(abs(x)>.021)
            coat[mask]=light[mask]*[.25,.49,.68]+[6,16,22]
        coat[(z>.471)|((z>.401)&(light[:,0]<44))]=[17,24,37]
        colors.extend(coat)
        for s in [-1,1]:
            eye(points,faces,colors,skin,np.array([s*.119,1.721,1.30-.016*s]),s,[50,243,255] if not old else [172,252,255])
    names=['Body']+[part+'.'+side for part in ('Upper','Lower','Foot') for side in ('rear.L','fore.L','rear.R','fore.R')]+['Neck','Tail']
    parents=[-1,0,0,0,0,1,2,3,4,5,6,7,8,0,0]
    # Layered guard hairs sweep down the cheek and out over the shoulders.
    if first or old:
        shades=([[87,67,54],[134,100,66],[179,144,89]] if first else
                [[85,144,188],[154,208,235],[222,247,255]])
        for s in [-1,1]:
            for i in range(3):
                x=s*(.231+.043*i)
                y=1.754-.116*i
                z=1.164-.115*i
                loft(13,[(x*.67,y+.042,z+.02),(x,y,z),(x*1.34,y-.045,z-.13),(x*1.65,y-.12,z-.32)],
                    [0,.129,.11,0],shades,6)
        for i in range(4):
            z=.893-.19*i
            y=1.936-.103*i+(.058 if old else 0)
            loft(blend(0,13,(z-.32)/.49),[(0,y-.32,z+.07),(0,y-.16,z),(0,y-.067,z-.067),(0,y+.032,z-.242)],
                [0,.17,.12,0],shades,7,(1.36,1,1))
    save(kind)

def tyrant():
    global colors
    inherited('frontier/scorpion')
    # Keep the leg anchors and hip-to-toe lengths. Deepen the claws on
    # either side of the hinge and broaden the upper tail plates.
    for q,(a,b,w) in zip(points,skin):
        x,y,z=q
        if 6<=a<=11:
            q[1]=.32+(y-.32)*1.33
            q[0]=x+np.sign(x)*.057*np.clip((z-.54)/.38,0,1)
        elif 1<=a<=5:q[0]*=1.18
    c=np.array(colors,dtype=float)
    x,y,z=np.array(points)[faces].mean(1).T
    light=c.mean(1)[:,None]
    shell=light*[.59,.46,.47]+[5,5,11]
    rim=((z>.69)&(y>.392)) | ((y>.65)&(np.cos(y*11+z*9)>.0)) | ((y>.456)&(abs(x)<.31)&(z>.01))
    shell[rim]=light[rim]*[1.63,1.04,.36]+[42,24,8]
    shell[(y>.69)&(z>.17)]=[223,63,21]
    eyes=(z>.622)&(abs(x)<.194)&(c[:,1]>114)
    shell[eyes]=c[eyes]
    colors=list(shell)
    gold=[[105,52,22],[211,120,24],[255,204,81]]
    for s in [-1,1]:
        for j in range(3):
            z=.98+.116*j
            x=s*(.802-.054*j)
            loft(7 if s<0 else 10,[(x*.81,.39,z-.06),(x,.435,z),(x*1.08,.507,z-.034),(x*1.21,.626,z-.147)],
                [0,.086,.062,0],gold)
        for j in range(3):
            z=.542-.171*j
            loft(0,[(s*.12,.36,z),(s*.179,.49,z),(s*.2,.535,z-.064),(s*.265,.653,z-.175)],
                [0,.096,.061,0],gold)
    save('tyrant')

def mother():
    global colors
    inherited('frontier/toad')
    for q in points:
        x,y,z=q
        q[0]*=1+.112*np.clip((y-.25)/.45,0,1)
        q[1]+=.09*np.clip((y-.5)/.55,0,1)*np.clip((.6-z)/.5,0,1)
    c=np.array(colors,dtype=float)
    x,y,z=np.array(points)[faces].mean(1).T
    l=c.mean(1)[:,None]
    jade=l*[.39,.96,.83]+[4,13,12]
    stripe=(np.cos(22*abs(x)+3*np.sin(6*z))>.42)&(y>.64)&(z<.66)
    jade[stripe]=l[stripe]*[1.28,1.29,.45]+[19,22,9]
    throat=(y<.57)&(z>.486)&(abs(x)<.366)
    jade[throat]=c[throat]*[1.2,.86,.61]
    jade[-300:]=c[-300:]
    colors=list(jade)
    for s in [-1,1]:
        loft(1,[(s*.23,.947,.736),(s*.259,1.055,.721),(s*.34,1.179,.652),(s*.435,1.31,.534)],
            [0,.163,.108,0],[[20,89,69],[68,146,83],[217,190,62]],8)
        # Fit raised glands to vertices on the upper back.
        p=np.array(points)
        for i in range(5):
            for j in range(2):
                target=[s*(.132+.195*j),1.13-.04*j,-.514+.161*i+.038*j]
                pos=p[np.argmin(np.linalg.norm(p-target,axis=1))]
                r=.062+.019*cos(i*5+j*3)
                oval(0,pos,[r*1.19,r,r],[200,173,65] if j else [102,158,60],6)
    save('miremother')
for kind in ('icewolf','rime','first'):canine(kind)
tyrant()
mother()
