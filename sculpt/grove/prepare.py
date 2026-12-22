"""Fit the reduced TRELLIS forms to the original interaction scale and seasonal palette."""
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
    groups=groups.tolist()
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
               groups=np.array(groups)[mask].tolist(),palette=palette)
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
def attach(direction,bias):
    # Find an outward-facing facet near the requested part of the surface.
    direction=np.array(direction)
    direction/=np.linalg.norm(direction)
    score=centres@direction-.47*np.linalg.norm(centres-bias,axis=1)
    return centres[score.argmax()]
def roots(shade,scale):
    # Sculpt the ridges of the trunk as tapered root buttresses.
    for i in range(6):
        a=2*pi*i/6+.17*sin(i*15)
        axis=np.array([cos(a),0,sin(a)])
        side=np.array([-sin(a),0,cos(a)])
        tip=scale*(.99+.14*sin(i*4.071))
        start=len(points)
        points.append(.12*axis+[0,scale*(1.24+.36*sin(i*7)),0])
        prev=[start]
        for d,h,r,sway in [(.37,.545,.158,.04),(.68,.162,.164,-.056),(tip,-.061,0,.032)]:
            at=scale*(axis*d+side*sway+[0,h,0])
            ring=[]
            for v in ([-side*.86-axis*.55,axis+[0,.87,0],side*.86-axis*.55] if r else [np.zeros(3)]):
                ring.append(len(points))
                points.append(at+v*r*scale)
            for j in range(3):
                a0,a1=prev[j%len(prev)],prev[(j+1)%len(prev)]
                b0,b1=ring[j%len(ring)],ring[(j+1)%len(ring)]
                color=np.array(shade)*[1.17,.94,.69][j]*(1+.09*sin(i*7))
                if a0!=a1:tri(a0,b0,a1,color)
                if b0!=b1:tri(b0,b1,a1,color)
            prev=ring
def fir(snow):
    global colors,palette
    load('pine')
    fit(4.13,8.1,3.97,.115,True)
    # Preserve a sturdy rooted centre and give the snow-covered boughs a little more weight.
    x,y,z=p.T
    radius=np.hypot(x,z)
    stem=(t<.32)&(radius<.67)
    x[stem]*=.85
    z[stem]*=.85
    # Curl individual needle fans and vary the grooves in the bark.
    fan=np.arctan2(x,z)*9+y*1.34
    flare=np.clip((radius-.39)/1.32,0,1)
    y+=flare*(.15*np.cos(fan)-.07)*np.clip((t-.12)*12,0,1)
    x*=1+.07*np.cos(fan)*flare
    z*=1+.07*np.cos(fan)*flare
    if snow:
        y-=.106*radius*np.clip((t-.14)*10,0,1)
        x*=1.05
    surface()
    R,G,B=raw.T
    x,y,z=centres.T
    radius=np.hypot(x,z)
    leaf=(y>1.12)&((G>R*.91)|(radius>.62)|(y>2.88))
    tier=np.digitize(y+(.106 if snow else 0)*radius+.11*radius,[2.76,3.75,4.83,5.69])
    groups[leaf]=tier[leaf]
    palette=[[.15,.33,.253],[.205,.395,.286],[.139,.315,.256],[.206,.394,.29],[.25,.44,.285]]
    if snow:palette=[[.17,.327,.307] if i in [0,2] else [.90,.93,.96] for i in range(5)]
    tip=np.clip((radius/np.array([2.13,1.86,1.66,1.21,.82])[tier]-.44)*1.75,0,1)
    shade=np.clip(.48+.0021*G+.14*norm[:,1]+.36*tip,.42,1.21)
    if snow:shade=np.where((tier%2==1)|(tier==4),.865*shade+.052,shade)
    colors=np.array([91,51,29])*np.clip(.46+R[:,None]*.006+.125*np.sin(12*np.arctan2(x,z)[:,None]),.56,1.41)
    colors[leaf]=255*np.array(palette)[groups[leaf]]*shade[leaf,None]
    detail()
    roots([99,56,32],1)
    save('snowpine' if snow else 'pine')
def hardwood(bog):
    global colors,palette
    load('oak')
    fit(6.22,7.8,5.62,.12,True)
    x,y,z=p.T
    # Narrow the bole below the branch fork without pinching the roots.
    taper=np.interp(t,[0,.065,.215,.31,.4],[.78,.67,.64,.89,1])
    x*=taper
    z*=taper
    if bog:
        x+=.39*t*t
        y-=np.maximum(y-3.5,0)*.16+np.hypot(x,z)*.15
        z*=1.09
    surface()
    x,y,z=centres.T
    R,G,B=raw.T
    leaf=((G>R*.913)&(G>B*1.08)&(y>1.81))|(y>(5.44 if bog else 6.28))
    coords=centres.copy()
    coords[:,1]*=1.14
    # Cluster the painted canopy into eight coherent groups for the seasonal tints.
    corners=coords[leaf]
    seeds=[corners[corners[:,1].argmax()]]
    for i in range(7):
        seeds.append(corners[cKDTree(seeds).query(corners)[0].argmax()])
    for iteration in range(12):
        labels=cKDTree(seeds).query(corners)[1]
        seeds=[corners[labels==i].mean(0) for i in range(8)]
    groups[leaf]=labels
    base=np.array([.19,.31,.17] if bog else [.37,.494,.184])
    palette=[(base*v).round(4).tolist() for v in [.99,1.04,.89,1.07,.98,.95,1.08,.91]]
    shade=np.clip(.51+.0029*G+.116*norm[:,1]+.051*np.sin(x*13+z*5),.48,1.2)
    colors=np.array([110,65,37])*np.clip(.55+R[:,None]*.005,.55,1.4)
    colors[leaf]=255*np.array(palette)[labels]*shade[leaf,None]
    colors[~leaf]*=1+.124*np.sin(12*np.arctan2(x,z)[~leaf,None]+y[~leaf,None])
    if bog:colors[~leaf]*=[.64,.82,.87]
    detail()
    roots([78,58,36] if bog else [112,66,35],1.17)
    if bog:
        for i in range(6):
            a=i*2*pi/6+.19*sin(13*i)
            start=attach([cos(a),-.27,sin(a)],[2*cos(a),3.5,2*sin(a)])
            for j in range(2):
                end=start+[(.095+j*.19)*cos(a+j*1.72),-min(start[1]-.85,(1.75+.52*sin(i*8))*(1-j*.37)),(.13+j*.19)*sin(a+j*1.72)]
                spindle(start+[0,.11,0],end,.108-j*.042,[78,102,52],4,[(0,0),(.24,1),(1,0)] if j else [(0,0),(.16,1),(.48,.69),(1,0)])
    save('bogtree' if bog else 'oak')
def dry():
    global colors
    load('deadwood')
    fit(3.93,7.6,3.03,.145,True)
    x,y,z=p.T
    # Keep dry roots broad while giving the limbs different viewing angles.
    spread=np.interp(t,[0,.1,.26,.55,1],[.84,.74,.74,.97,1])
    a=t*1.09-.38
    x[:],z[:]=spread*(x*np.cos(a)+z*np.sin(a)),spread*(z*np.cos(a)-x*np.sin(a))
    surface()
    colors=raw*[.9,.89,.81]+[10,7,6]
    colors*=np.clip(.68+centres[:,1,None]*.065,.66,1.1)
    detail()
    roots([134,90,53],1.02)
    save('deadwood')
def boulder(ore):
    global colors
    load('rock')
    if ore:fit(1.98,1.25,1.71,.17)
    else:fit(2.28,1.43,2.09,.23)
    # Stagger the strata where the lower slabs meet the crown.
    p[:,0]+=.066*np.tanh(24*(p[:,1]-.46-.157*p[:,2]))
    surface()
    x,y,z=centres.T
    R,G,B=raw.T
    grain=np.sin(14*y+2.57*x+1.4*z)
    shade=np.clip(.44+G*.0041+.14*norm[:,1]+.143*y+.061*grain,.54,1.23)
    colors=shade[:,None]*np.array([76,79,91] if ore else [104,116,128])
    if not ore:
        moss=(G>B*1.15)&(y>.49)&(norm[:,1]>-.24)
        moss|=(y>1.06)&(norm[:,1]>.45)&(x-.4*z<.62)
        colors[moss]=(shade[moss,None]+.094*grain[moss,None])*[93,118,53]
    detail()
    if not ore:
        # Lower angular stones around the main block, as on the original piles.
        for i,(angle,radius,h) in enumerate([(.31,.51,.58),(2.16,.38,.44),(3.36,.46,.7),(4.21,.25,.27),(5.22,.41,.42)]):
            v=np.array([cos(angle),0,sin(angle)])
            centre=v*(.94 if i!=3 else 1.06)
            first=len(points)
            spindle(centre-[0,.218,0],centre+v*.105+[0,h,0],radius,
                    [101,113,123] if i%2 else [95,104,114],5,
                    [(0,0),(.19,.96),(.69,.89),(.91,.57),(1,0)])
            for j in range(first,len(points)):
                dx,dy,dz=points[j]-centre
                pts=points[j]
                pts[1]+=.16*dx-.14*dz+.028*sin(4.15*j)
                pts[0]+=.15*dz+.04*sin(4.11*j)
                pts[2]+=.07*cos(1.61*j)
                pts[1]=max(-.23,pts[1])
    if ore:
        # Seat the existing rust and silver veins directly in the exposed facets.
        for i in range(7):
            a=i*2.4
            v=np.array([cos(a),1+.48*cos(a*3),sin(a)])
            v/=np.linalg.norm(v)
            at=attach(v,v*.88+[0,.31,0])
            spindle(at-v*.22,at+v*(.31+.092*sin(a*4)),.172,
                    [180,102,52] if i%2 else [153,182,199],5,
                    [(0,0),(.34,1),(.8,.72),(1,0)])
    save('ore' if ore else 'rock')
def bush():
    global colors
    load('berry')
    fit(1.23,1.074,1.16,.058,True)
    surface()
    x,y,z=centres.T
    R,G,B=raw.T
    stem=(R>1.23*G)&(y<.47)
    shade=np.clip(.31+G*.0038+.396*y+.12*norm[:,1]+.068*np.sin(x*27+z*19),.48,1.31)
    colors=np.array([58,114,43])*shade[:,None]
    colors[:,0]+=np.maximum(0,G-80)*.68+np.maximum(y-.68,0)*50
    colors[stem]=[95,53,32]
    detail()
    for i in range(7):
        a=i*2.4
        v=np.array([cos(a),0,sin(a)])
        lateral=np.array([-sin(a),0,cos(a)])
        bias=[.38*cos(a),.65+.21*sin(i*1.7),.38*sin(a)]
        anchor=attach(v+[0,.21+.52*sin(i*1.7),0],bias)
        at=anchor+.028*v
        for b in range(3):
            centre=at+lateral*(b-1)*.058+[0,.018 if b!=1 else -.053,0]
            if b==1:centre+=v*.026
            spindle(anchor-.05*v+[0,.044,0],centre,.012,[110,59,36],3,[(0,0),(.46,1),(1,0)])
            spindle(centre-[0,.062,0],centre+[0,.062,0],.053,[211,36,51] if b!=1 else [179,19,47],5,
                    [(0,0),(.34,1),(.71,.88),(1,0)])
        # Creased, two-sided leaf blades tucked behind the fruit.
        for side in [-1,1]:
            root=anchor-.03*v+[0,.064,0]
            mid=root+lateral*side*.11+v*.025
            i0=len(points)
            points.extend([root,mid+.046*v,mid+[0,.058,0],mid-.046*v,mid+.10*side*lateral-[0,.045,0]])
            for ia,ib,ic,col in [(0,1,2,[86,151,45]),(0,2,3,[115,160,46]),(1,4,2,[116,169,48]),(2,4,3,[96,149,41])]:
                seq=[i0+ia,i0+ib,i0+ic]
                tri(*(seq if side>0 else seq[::-1]),col)
            points.append(mid-[0,.01,0])
            for ia,ib in [(0,1),(1,4),(4,3),(3,0)]:
                seq=[i0+ia,i0+ib,i0+5]
                tri(*(seq[::-1] if side>0 else seq),[45,85,24])
    save('berry')
fir(False)
fir(True)
hardwood(False)
hardwood(True)
dry()
boulder(False)
boulder(True)
bush()
(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
