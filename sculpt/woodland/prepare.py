"""Align TRELLIS samples to the game axes and fit the rest rigs."""
import json, math
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
folder=Path(__file__).resolve().parent

def smooth(v):
    v=np.clip(v,0,1)
    return v*v*(3-2*v)

def build(kind,scale,forward,rear,front,neck,tail,eye):
    p,f=map(np.array,json.loads((folder/(kind+'-low.json')).read_text()))
    tex=np.load(folder/(kind+'-paint.npz'))
    tree=cKDTree((tex['coords']+.5)/tex['res']-.5)
    colors=tex['rgb'][tree.query(p[f].mean(1),k=18)[1]].mean(1)
    p[:,1]-=p[:,1].min()
    p*=scale
    p[:,2]+=forward
    hare=kind=='rabbit'
    boar=kind=='boar'
    x,y,z=p.T
    if hare:
        # Turn the angled face back towards travel without twisting the paws.
        weight=smooth((y-.39)/.32)*smooth((z+.04)/.22)
        angle=.49*weight
        x[:],z[:]=x*np.cos(angle)-(z-.414)*np.sin(angle),x*np.sin(angle)+(z-.414)*np.cos(angle)+.414
        x+=.033*smooth((.43-y)/.3)*smooth((z-.05)/.16)
        z-=.035*np.sign(-x)*smooth((.4-y)/.24)*smooth((z-.05)/.16)
    joints=[[0,0,0]]
    for j in range(3):
        for i in range(4):
            a,b,c=(front if i%2 else rear)[j]
            joints.append([a*(-1 if i<2 else 1),b,c])
    joints.extend([neck,tail])
    if hare:joints.extend([[-.085,.934,.365],[.085,.934,.365]])
    skin=[]
    for x,y,z in p:
        i=2*int(x>0)+int(z>(.10 if hare else .01))
        a,b,c=[joints[i+j] for j in (1,5,9)]
        if hare:
            head=smooth((y-.38)/.24)*smooth((z-.01)/.22)
            rump=smooth((-z-.42)/.12)*smooth((y-.11)/.1)
            leg=smooth((.49-y)/.26)*smooth((abs(x)-.01)/.13)
            if i%2:leg*=smooth((z-.09)/.11)
            band=.055
        elif boar:
            head=smooth((z-.72)/.34)*smooth((y-.32)/.22)
            rump=smooth((-z-.77)/.14)*smooth((y-.42)/.12)
            leg=smooth((.92-y)/.47)*smooth((abs(z)-.09)/.26)*smooth((abs(x)-.02)/.15)
            band=.082
        else:
            head=smooth((z-.83)/.57)*smooth((y-.84)/.38)
            rump=smooth((-z-1.27)/.13)*smooth((y-.88)/.12)
            leg=smooth((1.47-y)/.85)*smooth((abs(z)-.12)/.33)*smooth((abs(x)-.05)/.21)
            band=.115
        if hare and y>.95:
            j,k,t=13,15+int(x>0),smooth((y-.95)/.08)
        elif head>0:j,k,t=0,13,head
        elif rump>0:j,k,t=0,14,rump
        elif y<c[1]+band*.7:j,k,t=5+i,9+i,smooth((c[1]+band*.7-y)/band)
        elif y<b[1]+band and leg>.45:j,k,t=1+i,5+i,smooth((b[1]+band-y)/(2*band))
        else:j,k,t=0,1+i,leg
        skin.append([k,k,0] if t>=.999 else [j,j,0] if t<=.001 else [j,k,round(t*255)])
    for i in range(4):
        foot=np.array([a==i+9 or b==i+9 for a,b,t in skin])
        floor=p[foot,1].min()
        p[foot,1]-=floor*smooth((joints[9+i][1]-p[foot,1])/(joints[9+i][1]-floor))
        print(kind,i,foot.sum(),p[foot].mean(0).round(3))
    x,y,z=p[f].mean(1).T
    if hare:
        colors=colors*[1.04,1.08,1.24]+[5,6,10]
        colors[(z<-.48)&(y>.19)]=[226,211,185]
        colors[(z>.645)&(y<.80)]=[199,169,132]
        colors[(y>.75)&(z>.48)&(colors.mean(1)<68)]=[137,103,76]
    elif boar:
        colors=colors*[1.36,1.42,1.48]+[9,11,12]
        colors[(abs(x)>.175)&(z>1.435)&(y<.86)]=[242,217,168]
        colors[(z>1.675)]=[90,52,47]
    else:
        colors=colors*[1.33,1.39,1.38]+[7,9,9]
        colors[z>2.238]=[33,24,21]
    points,faces,paint=p.tolist(),f.tolist(),colors.round().clip(0,255).astype(int).tolist()
    # Restore the blunt nose that collapses to a point at this resolution.
    if not boar:
        at=np.array([-.006,.752,.709] if hare else [0,1.55,2.28])
        radii=np.array([.045,.028,.031] if hare else [.127,.088,.095])
        rings=[]
        for latitude in [-90,-38,6,44,90]:
            ring=[]
            lat=math.radians(latitude)
            for j in range(10 if abs(latitude)<90 else 1):
                lon=math.pi*j/5
                ring.append(len(points))
                points.append((at+radii*[math.cos(lat)*math.cos(lon),math.sin(lat),math.cos(lat)*math.sin(lon)]).tolist())
                skin.append([13,13,0])
            if rings:
                last=rings[-1]
                for j in range(10):
                    a,b=last[j%len(last)],last[(j+1)%len(last)]
                    c,d=ring[j%len(ring)],ring[(j+1)%len(ring)]
                    for tri in [[a,b,c],[c,b,d]]:
                        if len(set(tri))==3:
                            faces.append(tri)
                            paint.append([107,59,52] if hare else [31,23,21])
            rings.append(ring)
    # Intersect each cheek at the eye line, then inset a faceted dark rim.
    h,d,w,r,nz=eye
    for side in [-1,1]:
        intersections=[]
        for a,b,c in p[f]:
            m=np.stack([b-a,c-a],axis=1)[1:]
            if abs(np.linalg.det(m))<1e-9:continue
            u,v=np.linalg.solve(m,[h,d]-a[1:])
            if min(u,v,1-u-v)>=0:intersections.append(side*(a+u*(b-a)+v*(c-a))[0])
        at=np.array([side*max(intersections),h,d])
        print('eye',at)
        n=np.array([side*math.sqrt(1-nz*nz),0,nz])
        right=np.array([nz,0,-n[0]])
        def pt(u,v,depth):
            points.append((at+w*(u*right+depth*n)+[0,v*r,0]).tolist())
            skin.append([13,13,0])
            return len(points)-1
        def disc(u,v,radius,depth,color):
            ring=[pt(u+radius*math.cos(i*math.pi/5),v+radius*math.sin(i*math.pi/5),depth) for i in range(10)]
            mid=pt(u,v,depth+.09)
            for i in range(10):
                faces.append([mid,ring[(i+1)%10],ring[i]])
                paint.append(color)
            return ring
        rim=disc(0,0,1,.21,[27,18,16])
        center=pt(0,0,-.86)
        for i in range(10):
            faces.append([center,rim[i],rim[(i+1)%10]])
            paint.append([40,27,18])
        disc(0,0,.77,.308,[93,55,30] if hare else [167,91,32])
        disc(-side*.07,.06,.59,.41,[14,11,11])
        disc(-side*.26,.30,.165,.515,[246,241,214])
    asset=dict(p=np.rint(np.array(points)*10000).astype(int).ravel().tolist(),f=np.ravel(faces).tolist(),
               c=np.ravel(paint).tolist(),skin=np.ravel(skin).tolist(),joints=joints,eyeStart=int(f.size))
    (folder/(kind+'-skin.json')).write_text(json.dumps(asset,separators=(',',':')))

build('bear',[-3.46,3.62,3.82],.41,
      [[.39,1.22,-.79],[.39,.61,-.71],[.39,.18,-.92]],
      [[.55,1.22,.68],[.55,.63,.58],[.55,.18,.765]],
      [0,1.62,1.08],[0,1.28,-1.28],[1.762,1.94,.069,.046,.74])
build('boar',[-3,2.43,2.82],.31,
      [[.34,.755,-.48],[.34,.39,-.425],[.34,.108,-.595]],
      [[.32,.76,.61],[.32,.405,.54],[.32,.108,.64]],
      [0,.94,.83],[0,.86,-.79],[.926,1.313,.048,.034,.60])
build('rabbit',[-1.34,1.33,1.31],.045,
      [[.192,.374,-.208],[.192,.211,-.106],[.192,.082,-.256]],
      [[.135,.339,.275],[.135,.198,.226],[.135,.079,.284]],
      [0,.541,.294],[0,.29,-.433],[.823,.552,.043,.041,.49])
