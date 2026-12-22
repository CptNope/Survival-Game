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
def scorpion():
    p,f,paint=init('scorpion')
    root=joint('Carapace',-1,[0,.341,0])
    # Articulate the arch from its base up to the hook.
    for n,at in enumerate([[.03,.414,-.495],[.036,.696,-.795],[.016,1.13,-.763],[-.092,1.333,-.414],[-.129,1.281,.028]]):
        joint('Tail.'+str(n+1) if n<4 else 'Stinger',n,at)
    for s,side in [(-1,'L'),(1,'R')]:
        arm=joint('Pedipalp.'+side,root,[s*.236,.308,.498])
        claw=joint('Pincer.'+side,arm,[s*.582,.304,.855])
        joint('Finger.'+side,claw,[s*.636,.282,1.113])
    for x,y,z in p:
        arm=6+3*int(x<0)
        w=np.clip((z-.057)/.146,0,1)*max(np.clip((abs(x)-.083)/.11,0,1),np.clip((z-.207)/.05,0,1))
        tail=np.clip((y+.012)/.185,0,1)
        xx=-(x-(.008+.119*min(z,.024))*(1-w)-tail*(.065+.185*z))*2.35
        yy=(y+.306)*2.217+.19*w
        zz=(z+.132)*2.49+(.103 if x<0 else -.091)*w
        if y>.058 or (z<-.291 and y>-.12):
            if z<-.32:
                if y<-.003:ids=blend(root,1,(-z-.283)/.128)
                elif y<.166:ids=blend(1,2,(y+.003)/.082)
                else:ids=blend(2,3,(y-.166)/.096)
            elif z<-.089:ids=blend(3,4,(z+.32)/.104)
            else:ids=blend(4,5,(z+.089)/.092)
        elif (abs(x)>.117 and z>.015) or z>.236:
            if zz<.807:ids=blend(root,arm,(abs(x)-.117)/.064)
            elif zz<1.084:ids=blend(arm,arm+1,(zz-.807)/.132)
            else:ids=blend(arm+1,arm+2,min((zz-1.084)/.129,(.59-abs(xx))/.098))
        else:ids=root
        vertex([xx,yy,zz],ids)
    x,y,z=p[f].mean(1).T
    coat=paint*[1.18,1.48,.93]+[11,10,1]
    tip=(y>.057)&(z>-.083)
    coat[tip]=paint[tip]*[1.33,.71,.72]+[54,7,3]
    colors.extend(coat)
    for s,side in [(-1,'L'),(1,'R')]:
        oval(root,[s*.126,.462,.641],[.057,.047,.048],[45,21,10])
        oval(root,[s*.126,.479,.671],[.038,.029,.033],[255,171,19])
        oval(root,[s*.126,.491,.696],[.017,.012,.012],[255,230,111],5)
        for i,(base,reach,tip,h) in enumerate([(.363,.818,.619,.501),(.19,.944,.24,.538),(.005,.925,-.169,.576),(-.169,.801,-.59,.583)]):
            hip=np.array([s*.217,.334,base])
            toe=np.array([s*reach,0,tip])
            knee=.49*toe+.51*hip
            knee[1]=h
            arm=joint('Femur%d.'%i+side,root,hip)
            leg=joint('Tibia%d.'%i+side,arm,knee)
            shell=[148,67,29]
            trim=[77,37,26]
            shaft(arm,hip,knee,.061,[trim,trim,shell,[179,85,32],trim],6,
                  ((0,0),(.11,.96),(.36,.82),(.69,1.04),(.94,.76),(1,0)))
            oval(leg,knee,[.061,.067,.064],trim,5)
            shaft(leg,knee,toe,.061,[shell,[192,95,32],shell,trim,[98,43,23],trim],6,
                  ((0,0),(.07,1.13),(.32,.96),(.45,.72),(.51,.81),(.81,.49),(1,0)))
    save('scorpion')
def toad():
    p,f,paint=init('toad')
    root=joint('Back',-1,[0,.44,.038])
    head=joint('Head',root,[0,.641,.284])
    sac=joint('Throat',head,[0,.403,.573])
    for s,side in [(-1,'L'),(1,'R')]:
        thigh=joint('Thigh.'+side,root,[.445*s,.415,-.33])
        shin=joint('Shin.'+side,thigh,[.707*s,.242,-.037])
        joint('Web.'+side,shin,[.709*s,.099,-.159])
        arm=joint('Arm.'+side,root,[.369*s,.421,.444])
        joint('Palm.'+side,arm,[.388*s,.088,.663])
    p*=np.array([-1.89,1.87,1.87])
    p[:,1]=np.maximum(0,p[:,1]-p[:,1].min()-.021)
    p[:,2]+=.077
    # Recess the old eye facets under the amber lenses.
    x,y,z=p.T
    u=abs(x)-.226
    r=np.hypot(u,y-.96)
    area=(r<.136)&(z>.707)
    z[area]=np.minimum(z[area],.82-.43*u[area])
    for x,y,z in p:
        r=abs(x)
        leg=3+5*int(x>0)
        if z>.29 and y<.54 and r>.279 and r<.64:
            if y<.169:ids=blend(leg+3,leg+4,(.169-y)/.093)
            else:ids=blend(root,leg+3,(.54-y)/.27*min(1,(r-.279)/.081))
        elif (z<.3 or r>=.64) and r>.322 and y<.648:
            if y<.134:ids=blend(leg+1,leg+2,(.134-y)/.073)
            elif y<.292:ids=blend(leg,leg+1,(.318-y)/.212)
            else:ids=blend(root,leg,(.648-y)/.274*min(1,(r-.322)/.22))
        elif y<.664 and z>.51 and r<.323:
            ids=blend(root,sac,min((z-.51)/.225,(.664-y)/.136,(.323-r)/.094,(y-.124)/.13))
        else:ids=blend(root,head,min((z-.16)/.236,(y-.374)/.253))
        vertex([x,y,z],ids)
    x,y,z=p[f].mean(1).T
    light=paint.mean(1)
    coat=paint*[.91,1.42,1.21]+[11,13,7]
    belly=(abs(x)<.35)&(y<.58)&(z>.46)
    coat[belly]=light[belly,None]*[1.59,1.34,.79]+[19,21,19]
    colors.extend(coat)
    for s in [-1,1]:
        at=np.array([s*.226,.961,.832])
        start=len(points)
        oval(head,at,[.103,.107,.088],[225,140,27],10)
        oval(head,at+[0,.002,.079],[.081,.021,.022],[20,12,7],9)
        oval(head,at+[-.029,.047,.073],[.021,.018,.013],[255,242,174],6)
        for q in points[start:]:
            q[2]-=.42*s*(q[0]-s*.226)
            q[1]+=.107*s*(q[0]-s*.226)
    save('toad')
def warden():
    p,f,paint=init('warden')
    root=joint('Pelvis',-1,[0,1.69,0])
    chest=joint('Torso',root,[0,1.86,0])
    head=joint('Brow',chest,[0,3.27,.07])
    for s,side in [(-1,'L'),(1,'R')]:
        arm=joint('Shoulder.'+side,chest,[1.121*s,2.826,-.024])
        elbow=joint('Elbow.'+side,arm,[1.366*s,2.29,.019])
        joint('Fist.'+side,elbow,[1.51*s,1.674,.173])
        hip=joint('Thigh.'+side,root,[s*.57,1.727,-.045])
        shin=joint('Shin.'+side,hip,[s*.626,1.075,.102])
        joint('Foot.'+side,shin,[s*.696,.384,-.031])
    p*=np.array([-3.98,4.06,4.11])
    p[:,1]=np.maximum(0,p[:,1]-p[:,1].min()-.034)
    # At knee height the silhouette overlaps the fists. Identify each
    # disconnected forearm by topology below the armpits, not by width.
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import connected_components
    edges=csr_matrix((np.ones(f.size),(f.ravel(),np.roll(f,1,1).ravel())),shape=(len(p),len(p)))
    sub=np.where(p[:,1]<2.387)[0]
    _,label=connected_components(edges[sub][:,sub],directed=False)
    outer={label[np.argmin(p[sub,0])],label[np.argmax(p[sub,0])]}
    arms=set(sub[np.isin(label,list(outer))])
    for index,(x,y,z) in enumerate(p):
        r=abs(x)
        arm=3+6*int(x>0)
        # Blend only at the stone seams. Keep fists and feet rigid.
        if y>3.236 and r<.486:
            ids=blend(chest,head,(y-3.236)/.12)
        elif index in arms or (y>=2.387 and r>.708):
            if y>2.51:ids=blend(chest,arm,(r-.708)/.526)
            elif y>1.90:ids=blend(arm,arm+1,(2.415-y)/.26)
            else:ids=blend(arm+1,arm+2,(1.849-y)/.262)
        elif y<1.857:
            hip=arm+3
            if y>1.26:ids=blend(root,hip,(1.828-y)/.526*min(1,max(.35,(r+.016)/.234)))
            elif y>.627:ids=blend(hip,hip+1,(1.19-y)/.24)
            else:ids=blend(hip+1,hip+2,(.554-y)/.22)
        else:ids=blend(root,chest,(y-1.857)/.272)
        vertex([x,y,z],ids)
    x,y,z=p[f].mean(1).T
    # Smooth weights across each shoulder seam using mesh adjacency.
    weights=np.zeros((len(p),len(joints)))
    for i,(a,b,t) in enumerate(skin):
        weights[i,a]+=1-t/255
        weights[i,b]+=t/255
    band=(p[:,1]>2.245)&(p[:,1]<3.39)&(abs(p[:,0])>.575)&(abs(p[:,0])<1.468)
    for _ in range(4):
        avg=(edges@weights)/np.maximum(1,edges.sum(axis=1).A)
        weights[band]=.32*weights[band]+.68*avg[band]
    for i in np.flatnonzero(band):
        a,b=np.argsort(weights[i])[-2:]
        skin[i]=[int(a),int(b),round(255*weights[i,b]/(weights[i,a]+weights[i,b]))]
    light=paint.mean(1)
    coat=light[:,None]*[1.24,1.36,1.52]+[14,17,22]
    moss=(y>3.02)&(paint[:,1]>paint[:,2]*1.24)&(paint[:,1]>41)
    coat[moss]=light[moss,None]*[1.09,1.39,.63]+[5,19,5]
    colors.extend(coat)
    # A bevelled recess and inset amber crystal over the original core.
    for i,(w,h,d,c) in enumerate([(.308,.441,.789,[42,36,28]),(.268,.39,.841,[185,101,24]),(.227,.345,.88,[255,127,9]),(.108,.174,.924,[255,226,84])]):
        ring=[vertex(q,chest) for q in [[0,2.732+h,d],[-w,2.732,d],[0,2.732-h,d],[w,2.732,d]]]
        mid=vertex([0,2.732,d+.061],chest)
        for n in range(4):
            tri(mid,ring[(n+1)%4],ring[n],np.array(c)*[1,.86,.94,1.16][n])
            if i:
                tri(last[n],last[(n+1)%4],ring[n],c)
                tri(last[(n+1)%4],ring[(n+1)%4],ring[n],c)
        last=ring
    for s in [-1,1]:
        a=len(points)
        oval(head,[s*.125,3.45,.443],[.112,.053,.058],[33,24,15],7)
        oval(head,[s*.125,3.449,.47],[.083,.03,.048],[255,132,15],7)
        oval(head,[s*.125,3.452,.508],[.046,.019,.016],[255,229,100],6)
        for q in points[a:]:q[1]+=s*.29*(q[0]-s*.125)
    save('warden')

if __name__=='__main__':
    scorpion()
    toad()
    warden()
