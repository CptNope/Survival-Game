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
def skeleton():
    p,f,paint=init('skeleton')
    root=joint('Pelvis',-1,[0,.915,0])
    spine=joint('Spine',root,[0,1.08,0])
    skull=joint('Skull',spine,[0,1.62,-.04])
    # Preserve the original height and widen the skull for readability.
    p*=np.array([-1.34,1.24,1.26])
    p[:,1]+=1.398
    p[:,0]*=1+.09*np.clip((p[:,1]-1.61)/.08,0,1)
    for x,y,z in p:
        vertex([x,y,z],blend(spine,skull,(y-1.60)/.055) if y>1.54 else blend(root,spine,(y-1.02)/.115))
    colors.extend(np.clip(paint*[1.13,1.46,1.74]+[6,11,16],0,255))
    # Recover the small nasal opening and tooth line lost in simplification.
    shaft(skull,[0,1.734,.177],[0,1.788,.178],.029,[39,26,22],5,
          ((0,0),(.1,1),(.46,.67),(1,0)),(1,1,.74))
    oval(skull,[0,1.699,.162],[.078,.036,.041],[54,36,24],10)
    for col in range(6):
        u=col-2.5
        for row in [-1,1]:
            oval(skull,[.021*u,1.698+row*.013+.002*u*u,.201-.0048*u*u],
                 [.0106,.014,.009],[234,218,181] if row==1 else [198,179,141],5)
    ivory=[220,199,163]
    warm=[187,159,122]
    for s,side in [(-1,'L'),(1,'R')]:
        oval(skull,[s*.074,1.817,.136],[.032,.029,.028],[246,47,16])
        oval(skull,[s*.074,1.822,.157],[.014,.015,.012],[255,191,58],5)
        hip=[s*.152,.915,0]
        knee=[s*.152,.485,.075]
        ankle=[s*.152,.068,0]
        thigh=joint('Thigh.'+side,root,hip)
        shin=joint('Shin.'+side,thigh,knee)
        foot=joint('Foot.'+side,shin,ankle)
        shaft(thigh,hip,knee,.063,ivory,7)
        oval(shin,knee,[.061,.058,.065],warm,6)
        shaft(shin,knee,ankle,.052,ivory)
        offset=np.array([s*.043,0,-.02])
        shaft(shin,knee+offset,ankle+offset,.022,warm,5)
        oval(foot,[s*.152,.061,.04],[.077,.061,.129],warm,6)
        for i in range(-2,3):
            a=s*(.15+.029*i)
            shaft(foot,[a,.062,.057],[a,.025,.235-i*.012],.021,ivory,5,((0,0),(.18,1),(.86,.82),(1,0)))
        shoulder=[s*.247,1.506,-.012]
        elbow=[s*.359,1.186,.013]
        wrist=[s*.366,.978,.29]
        upper=joint('Arm.'+side,spine,shoulder)
        lower=joint('Forearm.'+side,upper,elbow)
        hand=joint('Hand.'+side,lower,wrist)
        oval(upper,shoulder,[.072,.072,.069],ivory)
        shaft(upper,shoulder,elbow,.05,ivory)
        oval(lower,elbow,[.049,.05,.05],warm,6)
        for dx in [-.023,.023]:
            shift=np.array([dx,0,0])
            shaft(lower,elbow+shift,wrist+shift,.029,ivory)
        oval(hand,wrist,[.054,.068,.055],warm,6)
        for i in range(4):
            at=np.array(wrist)+[0,.045-.029*i,.008]
            end=at+[-s*.015,-.012,.075]
            shaft(hand,at,end,.018,ivory,5,((0,0),(.12,1),(.86,1),(1,0)))
            shaft(hand,end,end+[-s*.052,-.021,.009 if s==1 else .059],.017,ivory,5,((0,0),(.16,1),(.84,.68),(1,0)))
        if s==1:
            grip=np.array(wrist)+[-.024,0,.048]
            axis=np.array([0,.68,.733])
            brass=[181,117,49]
            shaft(hand,grip-.16*axis,grip+.17*axis,.033,[82,51,35],7)
            oval(hand,grip-.135*axis,[.047]*3,brass,6)
            guard=grip+.14*axis
            shaft(hand,guard-[.157,0,0],guard+[.157,0,0],.04,brass,6)
            oval(hand,guard,[.059]*3,brass,6)
            shaft(hand,guard,guard+.721*axis,.072,[176,196,214],4,
                ((0,0),(.045,1),(.16,1),(.20,.76),(.21,1),(.77,.81),(.96,.27),(1,0)),(1,.36,.36))
    save('skeleton')
def spider():
    p,f,paint=init('spider')
    root=joint('Thorax',-1,[0,.46,.15])
    belly=joint('Abdomen',root,[0,.48,-.025])
    head=joint('Head',root,[0,.45,.255])
    p=p*[-2.12,1.59,2.29]+[0,.458,.085]
    for x,y,z in p:
        vertex([x,y,z],blend(root,belly,(.1-z)/.24) if z<.12 else blend(root,head,(z-.18)/.18))
    colors.extend(paint*[1.1,1.25,1.27]+[9,14,19])
    for s,side in [(-1,'L'),(1,'R')]:
        for x,y,z,r in [(.09,.482,.546,.049),(.17,.51,.457,.026),(.148,.459,.488,.019)]:
            oval(head,[s*x,y,z],[r,r,.82*r],[244,25,21])
            oval(head,[s*x,y+r*.26,z+r*.65],[.32*r]*3,[255,178,118],5)
        for i,(base,reach,tip,h) in enumerate([(.322,.79,.992,.705),(.235,1.082,.446,.783),(.122,1.105,-.25,.81),(.018,.954,-.925,.836)]):
            hip=np.array([s*.171,.445,base])
            toe=np.array([s*reach,0,tip])
            knee=.44*toe+.56*hip
            knee[1]=h
            arm=joint('Femur%d.'%i+side,root,hip)
            leg=joint('Tibia%d.'%i+side,arm,knee)
            shell=[81,43,77]
            trim=[155,89,60]
            shaft(arm,hip,knee,.083,[shell,shell,trim,shell,[97,51,94],shell],6,
                  ((0,0),(.055,.87),(.33,.87),(.41,.91),(.84,1.21),(.96,1),(1,0)))
            oval(leg,knee,[.095,.085,.096],[106,58,100],6)
            shaft(leg,knee,toe,.078,[shell,trim,shell,[65,40,67],trim,[51,33,54]],6,
                  ((0,0),(.055,1.22),(.118,1.18),(.345,1.03),(.48,.87),(.54,.89),(1,0)))
    save('spider')

def bat():
    p,f,paint=init('bat')
    root=joint('Chest',-1,[0,0,0])
    head=joint('Head',root,[0,.04,.05])
    for side,s in [('L',-1),('R',1)]:
        arm=joint('Arm.'+side,root,[s*.188,.025,-.05])
        wrist=joint('Wrist.'+side,arm,[s*.462,.138,.077])
        joint('Fingers.'+side,wrist,[s*.87,.15,.11])
    for x,y,z in p:
        r=abs(x)
        arm=2 if x>0 else 5
        # Bring the spread wing plane forward into a horizontal flight pose.
        t=np.clip((r-.084)/.091,0,1)
        a=t*.69
        yy=y*cos(a)-(z+.03)*sin(a)
        zz=(z+.03)*cos(a)+y*sin(a)-.03
        if (r<.091 or (r<.121 and y>.075)) and y>.012:skin_id=blend(root,head,(y-.012)/.058)
        elif r<.14:skin_id=blend(root,arm,(r-.071)/.069)
        elif r<.278:skin_id=blend(arm,arm+1,(r-.144)/.089)
        else:skin_id=blend(arm+1,arm+2,(r-.28)/.128)
        vertex([-x*2.52,yy*2.25,zz*3.05],skin_id)
    colors.extend(paint*[1.21,1.27,1.32]+[8,10,13])
    for s in [-1,1]:
        oval(head,[s*.069,.106,.201],[.035,.038,.027],[254,161,27])
        oval(head,[s*.066,.105,.221],[.016,.025,.012],[39,19,11])
        oval(head,[s*.059,.12,.234],[.008]*3,[255,241,212],5)
    save('bat')
skeleton()
spider()
bat()
