"""Build editable Blender armatures for the existing dungeon creature clips."""
from pathlib import Path
import bpy, math, json
from mathutils import Vector, Quaternion
from math import sin, cos, pi, atan2, hypot, sqrt
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=32
scene.frame_start=1
scene.frame_end=129
scene.timeline_markers.new('Scorpion lunge',frame=97)
scene.timeline_markers.new('Scuttle / hop / march',frame=1)
scene.timeline_markers.new('Sting / spit / slam',frame=49)
mat=bpy.data.materials.new('Frontier colours')
mat.use_nodes=True
paint=mat.node_tree.nodes.new('ShaderNodeVertexColor')
paint.layer_name='Fur'
shader=mat.node_tree.nodes.get('Principled BSDF')
mat.node_tree.links.new(paint.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.9
def blender(v):
    return Vector((-v[0],-v[2],v[1]))
def chunks(items,n):
    return [items[i:i+n] for i in range(0,len(items),n)]
def create(kind):
    data=json.loads((folder/(kind+'-skin.json')).read_text())
    joints=data['joints']
    names,parents=data['names'],data['parents']
    mesh=bpy.data.meshes.new(kind+' skin')
    mesh.from_pydata([blender(x)/10000 for x in chunks(data['p'],3)],[],chunks(data['f'],3))
    layer=mesh.color_attributes.new('Fur','FLOAT_COLOR','CORNER')
    for i,rgb in enumerate(chunks(data['c'],3)):
        color=[(n/255)**2.2 for n in rgb]+[1]
        for j in range(3):
            layer.data[3*i+j].color=color
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(kind.title(),mesh)
    scene.collection.objects.link(obj)
    arm=bpy.data.armatures.new(kind+' skeleton')
    arm.display_type='STICK'
    rig=bpy.data.objects.new(kind+' rig',arm)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    for n,at in enumerate(joints):
        bone=arm.edit_bones.new(names[n])
        bone.head=blender(at)
        bone.tail=bone.head+Vector((0,.19,0))
        if parents[n]>=0:
            bone.parent=arm.edit_bones[names[parents[n]]]
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.parent=rig
    obj.modifiers.new('Skin','ARMATURE').object=rig
    groups=[obj.vertex_groups.new(name=name) for name in names]
    for v,(a,b,weight) in enumerate(chunks(data['skin'],3)):
        groups[a].add([v],1-weight/255,'REPLACE')
        if weight:groups[b].add([v],weight/255,'REPLACE')
    rig.location.x={'scorpion':-3.3,'toad':3.32,'warden':0}[kind]
    stride={'scorpion':1.065,'toad':1.38,'warden':1.59}[kind]
    rig['stride']=stride
    if kind=='warden':
        weights=chunks(data['skin'],3)
        fists=[[v.co.copy() for v in mesh.vertices if weights[v.index][1]==n and v.co.z<1.35] for n in (5,11)]
        assert all(fists)
    bones=[rig.pose.bones[name] for name in names]
    for b in bones:b.rotation_mode='XYZ'
    def X(a):return Quaternion((1,0,0),a)
    def Y(a):return Quaternion((0,0,-1),a)
    def Z(a):return Quaternion((0,1,0),a)
    for clip,start in enumerate([1,49,97] if kind=='scorpion' else [1,49]):
        for f in range(33):
            t=(f%32)/32
            phase=t*2*pi
            frame=start+f
            poses=[Quaternion() for _ in bones]
            offset=[0,0,0]
            def smooth(x):
                x=max(0,min(1,x))
                return x*x*(3-2*x)
            # Anticipation peaks before the game's attack, contact at sample 21.
            prep=smooth(t/.42)*(1-smooth((t-.42)/.23625)) if clip==1 else 0
            strike=smooth((t-.42)/.23625)*(1-smooth((t-.65625)/.34375)) if clip==1 else 0
            walk=int(clip==0)
            if kind=='warden':
                # A broad wind-up and a delayed elbow swing. Solve the final
                # pelvis drop from the two fist surfaces at the impact pose.
                pitch=.052*walk+.035*walk*sin(2*phase)-.22*prep+.762*strike
                poses[1]=X(pitch)@Y(.101*walk*sin(phase))
                poses[2]=X(-pitch*.69-.086*strike)@Y(-.061*walk*sin(phase))
                floor=10
                for i,s in enumerate([-1,1]):
                    n=3+i*6
                    poses[n]=X(-.148*walk-.225*s*walk*cos(phase)-1.95*prep-.745*strike)@Z(s*(.245*prep-.095*strike))
                    poses[n+1]=X(-.116*walk-.711*prep-.18*strike)
                    poses[n+2]=X(-.18*prep+.055*strike)
                    if strike>0:
                        # Evaluate the rigid knuckles along the joint chain.
                        for point in fists[i]:
                            v=point.copy()
                            for j in [n+2,n+1,n,1]:
                                center=blender(joints[j])
                                v=center+poses[j]@(v-center)
                            floor=min(floor,v.z)
                offset[1]=-.069-.066*walk*cos(2*phase)-.055*prep
                if strike>0:offset[1]=(1-strike)*offset[1]+strike*max(-.578,.003-floor)
                for i in range(2):
                    n=6+i*6
                    h,k,a=joints[n:n+3]
                    u=(t+.5*i)%1
                    stance=.61
                    if u<stance:
                        travel=stride*(stance/2-u)
                        lift=0
                    else:
                        v=(u-stance)/(1-stance)
                        travel=stride*(smooth(v)-(1-stance)*v-stance/2)
                        lift=.195*sin(pi*v)**2
                    l1=hypot(h[1]-k[1],k[2]-h[2])
                    l2=hypot(k[1]-a[1],a[2]-k[2])
                    drop=h[1]+offset[1]-a[1]-walk*lift
                    z=walk*travel+a[2]-h[2]
                    flex=math.acos(min(1,(drop*drop+z*z-l1*l1-l2*l2)/(2*l1*l2)))
                    angle=atan2(z,drop)+atan2(l2*sin(flex),l1+l2*cos(flex))
                    rest=atan2(k[2]-h[2],h[1]-k[1])
                    upper=rest-angle
                    lower=flex-rest-atan2(k[2]-a[2],k[1]-a[1])
                    poses[n]=X(upper)
                    poses[n+1]=X(lower)
                    poses[n+2]=X(-upper-lower)
            elif kind=='toad':
                u=min(1,t/.74)
                flight=4*u*(1-u)*walk
                thrust=sin(pi*min(1,t/.4))**2*walk
                land=sin(pi*max(0,min(1,(t-.38)/.36)))**2*walk
                tilt=.143*flight*(u*2-1)
                offset[1]=.235*flight+.039*strike
                offset[2]=-.055*prep+.115*strike
                poses[0]=X(tilt)
                poses[1]=X(-.11*flight-.235*prep+.087*strike)
                # Expand the pale throat only, then deflate at bolt release.
                air=.29*prep-.132*strike+.037*walk*sin(phase-.5)
                bones[2].scale=(1+.51*air,1+air,1+.43*air)
                bones[2].keyframe_insert(data_path='scale',frame=frame)
                for i in range(2):
                    n=3+i*5
                    poses[n]=X(.278*thrust-.123*land)
                    poses[n+1]=X(-.357*thrust+.273*land)
                    poses[n+2]=X(.204*thrust-.217*land)
                    poses[n+3]=X(.29*thrust-.28*land)
                    poses[n+4]=X(.045*thrust+.23*land)
            else:
                leap=sin(pi*t)**2 if clip==2 else 0
                offset[1]=.012*walk*(cos(2*phase)-1)-.048*prep+.034*strike+.106*leap
                # Tension moves from the base to the tip of the tail.
                for j in range(5):
                    poses[1+j]=X(.026*walk*cos(phase-j*.54)-[.125,.19,.155,.135,.13][j]*prep
                        +[.38,.194,.083,-.064,-.07][j]*strike+.058*leap)@Y(.035*walk*sin(phase-j*.39))
                for i,s in enumerate([-1,1]):
                    n=6+3*i
                    poses[n]=Y(s*(.041*walk*sin(phase)-.24*strike+.185*prep-.152*leap))@X(-.14*prep-.102*leap+.038*walk*sin(phase+s))
                    poses[n+1]=Y(s*(.053*walk*cos(phase)-.183*strike+.10*prep))
                    poses[n+2]=Y(s*(.061*walk*sin(phase-.4)+.328*strike-.15*prep+.229*leap))
                for i in range(8):
                    s=-1 if i<4 else 1
                    n=12+i*2
                    hip,knee=map(Vector,joints[n:n+2])
                    base=knee-hip
                    dx,dz=base.x/.49,base.z/.49
                    length=hypot(dx,dz)
                    u=(t+.5*((i+i//4)%2))%1
                    if u<.55:
                        travel=stride*(.275-u)
                        lift=0
                    else:
                        v=(u-.55)/.45
                        travel=stride*(smooth(v)-.45*v-.275)
                        lift=.124*sin(pi*v)**2
                    target=dz+travel*walk+leap*(.12 if i%4<2 else -.12)
                    down=hip.y+offset[1]-lift*walk-leap*.179
                    r=hypot(dx,target)
                    l1=base.length
                    l2=hypot(.51*length,knee.y)
                    bend=math.acos(min(1,(r*r+down*down-l1*l1-l2*l2)/(2*l1*l2)))
                    theta=atan2(-down,r)+atan2(l2*sin(bend),l1+l2*cos(bend))
                    rest1=atan2(base.y,.49*length)
                    rest2=atan2(-knee.y,.51*length)
                    home=atan2(-s*dz,abs(dx))
                    yaw=atan2(-s*target,abs(dx))
                    poses[n]=Y(yaw)@Z(s*(theta-rest1))@Y(-home)
                    poses[n+1]=Y(home)@Z(s*(rest1-rest2-bend))@Y(-home)
            bones[0].location=blender(offset)
            bones[0].keyframe_insert(data_path='location',frame=frame)
            for b,q in zip(bones,poses):
                b.rotation_euler=q.to_euler('XYZ')
                b.keyframe_insert(data_path='rotation_euler',frame=frame)
    for c in rig.animation_data.action.fcurves:
        for point in c.keyframe_points:
            point.interpolation='BEZIER'
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
        c.update()
    rig.animation_data.action.name=kind.title()+' locomotion and attack'
    return rig,obj

models=[create(kind) for kind in ['scorpion','toad','warden']]
scene.frame_set(1)
bpy.context.view_layer.objects.active=models[0][0]
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Frontier.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
