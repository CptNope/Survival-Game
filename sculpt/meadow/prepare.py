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

# Ground cover uses eight bent strips following the reconstructed tuft's outline.
# Sample the top, then the most separated high points around its perimeter.
load('grass')
fit(.66,.64,.69,.09)
points,faces,colors,groups=[],[],[],[]
palette=[[.27,.43,.19],[.35,.49,.21],[.44,.51,.24],[.24,.36,.19]]
tips=[]
for i in range(8):
    distance=np.min(np.linalg.norm(p[:,None]-tips,axis=2),axis=1) if tips else 0
    tip=p[np.argmax(t*.38+distance)]
    tips.append(tip)
    d=tip*[1,0,1]
    side=np.cross([0,1,0],d)
    side*= (.047+.011*sin(i*3.8))/np.linalg.norm(side)
    root=d*.18+[0,-.09,0]
    elbow=d*.45+[0,tip[1]*.69,0]
    start=len(points)
    points.extend([root-side,root+side,elbow-side*.81,elbow+side*.81,tip])
    slot=[1,2,0,3,1,0,2,3][i]
    for triad in [(0,1,2),(1,3,2),(2,3,4)]:
        a,b,c=[points[start+k] for k in triad]
        if np.cross(c-a,b-a)[1]<0:triad=triad[::-1]
        faces.append([start+k for k in triad])
        groups.append(slot)
        colors.append(np.array(palette[slot])*255*(.67+.87*max(0,(a+b+c)[1]/3)))
save('grass')

load('grass')
fit(.91,.83,.88,.082)
surface()
colors=raw*[.42,.54,.55]+[13,30,18]
detail()
reed=[(0,0),(.1,1),(.95,.67),(1,0)]
bud=[(0,0),(.29,.95),(.62,.88),(1,0)]
for i,h in enumerate([1.12,1.34,1.03,1.26,1.16]):
    a=i*2.4
    d=np.array([cos(a),0,sin(a)])*[.32,.15,.39,.28,.41][i]
    shoulder=d*.76+[0,h-.29,0]
    spindle(d*.1+[0,.06,0],shoulder+[0,.063,0],.021,[113,142,50],4,reed)
    spindle(shoulder,d+[0,h,0],.061,[225,172+6*i,76],6,bud)
save('fiber')

# Reuse one cap and stem at four ages. Seat each spot in its own sloping facet.
load('mushroom')
fit(.52,.74,.52,.052)
surface()
u=t[f].mean(1)
cap=(u>.49)&((raw[:,1]<88)|((u>.55)&(norm[:,1]>-.21)))
colors=np.where(cap[:,None],[172,42,26],[218,187,143])*(.75+.34*u[:,None])
colors[~cap]+=(raw[~cap]-[180,148,95])*.34
colors[cap]+=np.outer(norm[cap,1],[18,14,9])
detail()
for i in range(6):
    a=i*2*pi/5
    d=np.array([cos(a)*.74,.67,sin(a)*.74]) if i<5 else np.array([0,1,0])
    k=(norm@d*.24+centres@d-.2*(~cap)).argmax()
    m=centres[k]
    spindle(m-norm[k]*.019,m+norm[k]*.017,.029+.011*cos(i*5.1),[254,234,186],6,[(0,0),(.6,1),(1,0)])
base,F,C=np.array(points),np.array(faces),np.array(colors)
points,faces,colors,groups=[],[],[],[]
for x,z,a,w,h in [(0,0,0,1,1),(.44,-.12,2.6,.72,.66),(-.34,-.295,4,.63,.57),(-.165,.443,1.1,.77,.79)]:
    q=base*[w,h,w]
    q[:,0],q[:,2]=q[:,0]*cos(a)-q[:,2]*sin(a),q[:,0]*sin(a)+q[:,2]*cos(a)
    q+=np.outer(.73+.43*q[:,1],[x,0,z])
    faces.extend(F+len(points))
    points.extend(q)
    colors.extend(C*(.9+.1*h))
    groups.extend([-1]*len(F))
save('mushroom')

load('cactus')
fit(1.58,2.48,.71,.096)
crown=(p[:,1]>2.11)&(p[:,0]<.33)
p[crown,1]=2.11+.44*(p[crown,1]-2.11)
surface()
u=t[f].mean(1)
colors=np.tile([48.,106.,58.],(len(f),1))
colors+=np.outer(np.clip((raw[:,1]-62)*.024,-.4,.6)+u-.5,[35,40,16])

detail()
# Small tapered areoles. Keep a clear margin around the crown and the ground.
indices=np.where((u>.12)&(u<.84)&(abs(norm[:,1])<.43))[0]
dist=np.ones(len(indices))
for i in range(37):
    k=indices[dist.argmax()]
    a=centres[k]
    d=norm[k]+[0,.26,0]
    spindle(a-d*.022,a+d*.057,.021,[238,207,130],4,[(0,0),(.29,1),(1,0)])
    dist=np.minimum(dist,np.linalg.norm(centres[indices]-a,axis=1))
for i in range(3):
    a=i*2*pi/3+.36
    d=np.array([cos(a),0,sin(a)])
    base=np.array([-.027,2.145,.008])
    spindle(base+.071*d,base+.177*d+[0,.34 if i else .39,0],.113,[207+9*i,36+8*i,76+8*i],7,
            [(0,0),(.45,.8),(.74,1),(1,0)])
save('cactus')

load('herb')
fit(1.21,1,1.14,.07)
surface()

# Keep the reconstructed rosette, trim the fused flower heads at the stalks.
# Reuse edge intersections so the cut can be closed with a fan per stem.
rim={}
def cut(a,b):
    key=tuple(sorted([a,b]))
    if key not in rim:
        rim[key]=len(points)
        points.append(p[a]+(p[b]-p[a])*(.49-p[a,1])/(p[b,1]-p[a,1]))
    return rim[key]
points,faces,colors,groups=p.tolist(),[],[],[]
loops={}
for face,rgb in zip(f,raw):
    verts=[]
    for a,b in zip(face,np.roll(face,-1)):
        if p[a,1]<.49:verts.append(a)
        if (p[a,1]<.49)!=(p[b,1]<.49):verts.append(cut(a,b))
    for a,b in zip(verts,verts[1:]+verts[:1]):
        if min(a,b)>=len(p):loops[b]=a
    for i in range(2,len(verts)):
        tri(verts[0],verts[i-1],verts[i],rgb*[.59,.76,.56]+[10,29,36])
stalks=[]
while loops:
    ring=[]
    k=next(iter(loops))
    while k in loops:
        ring.append(k)
        k=loops.pop(k)
    assert k==ring[0]
    centre=np.mean([points[j] for j in ring],0)
    stalks.append(centre)
    points.append(centre)
    for a,b in zip(ring,ring[1:]+ring[:1]):tri(a,b,len(points)-1,[71,119,45])
# Restore petal lobes at the five gold regions in the original TRELLIS paint.
for j,(x,y,z) in enumerate([(.246,.724,.14),(.238,.817,-.211),(-.334,.81,.021),(-.077,.756,.278),(-.082,.897,-.251)]):
    head=np.array([x*1.13,y+.14,z*1.19])
    origin=min(stalks,key=lambda item:np.linalg.norm(item-head))
    spindle(origin-[0,.034,0],head,.024,[66,137,61],5,reed)
    d=np.array([x*.96,.5,z*1.11])
    d/=np.linalg.norm(d)
    right=np.cross(d,[0,0,1])
    right/=np.linalg.norm(right)
    front=np.cross(d,right)
    for i in range(5):
        a=j+i*2*pi/5
        direction=cos(a)*right+sin(a)*front
        start=len(points)
        spindle(head-.018*direction,head+.159*direction+.062*d,.071,[184+12*sin(a),113+13*cos(a),236],5,
                [(0,0),(.36,.73),(.74,1),(1,0)])
        # Cup the petals towards the light.
        for k in range(start,len(points)):
            v=points[k]-head
            points[k]-=.69*d*(d@v-.32*(v@direction))
    spindle(head-d*.034,head+d*.068,.051,[255,187,52],7,[(0,0),(.5,1),(.8,.8),(1,0)])
save('herb')

(folder/'forms.json').write_text(json.dumps(models,separators=(',',':')))
