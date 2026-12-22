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
scene.timeline_markers.new('Spider lunge',frame=97)
scene.timeline_markers.new('Walk / scuttle / flight',frame=1)
scene.timeline_markers.new('Strike / bite / swoop',frame=49)
mat=bpy.data.materials.new('Cavern colours')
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
    rig.location.x={'skeleton':-2.1,'spider':0,'bat':2.8}[kind]
    if kind=='bat':rig.location.z=1.26
    bones=[rig.pose.bones[name] for name in names]
    for b in bones:b.rotation_mode='XYZ'
    def X(a):return Quaternion((1,0,0),a)
    def Y(a):return Quaternion((0,0,-1),a)
    def Z(a):return Quaternion((0,1,0),a)
    for clip,start in enumerate([1,49,97] if kind=='spider' else [1,49]):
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
            if kind=='skeleton':
                walk=int(clip==0)
                swing=sin(phase)*walk
                offset[1]=-.032-.026*walk*cos(2*phase)-.068*strike
                poses[1]=Y(.14*swing-.51*prep+.42*strike)@X(.066-.21*prep+.28*strike)@Z(.045*swing)
                poses[2]=Y(-.115*swing+.39*prep-.24*strike)@X(-.06+.023*walk*sin(2*phase)-.17*strike)
                for i,s in enumerate([-1,1]):
                    n=i*6+3
                    h,k,a=joints[n:n+3]
                    u=(t+.5*i)%1
                    stance=.55
                    if u<stance:
                        travel=1.18*(stance/2-u)
                        lift=0
                    else:
                        v=(u-stance)/(1-stance)
                        travel=1.18*(smooth(v)-(1-stance)*v-stance/2)
                        lift=.145*sin(pi*v)**2
                    l1=hypot(h[1]-k[1],k[2])
                    l2=hypot(k[1]-a[1],k[2])
                    drop=h[1]+offset[1]-a[1]-walk*lift
                    z=walk*travel
                    flex=math.acos(min(1,(drop*drop+z*z-l1*l1-l2*l2)/(2*l1*l2)))
                    angle=atan2(z,drop)+atan2(l2*sin(flex),l1+l2*cos(flex))
                    upper=atan2(k[2],h[1]-k[1])-angle
                    lower=flex-atan2(k[2],h[1]-k[1])-atan2(k[2],k[1]-a[1])
                    poses[n]=X(upper)
                    poses[n+1]=X(lower)
                    poses[n+2]=X(-upper-lower)
                    if s==1:
                        poses[n+3]=X(-.17-.23*walk*cos(phase)-1.28*prep-.8*strike)@Z(.17*prep)
                        poses[n+4]=X(-.10-.39*prep+.12*strike)
                        poses[n+5]=X(-.12*walk*sin(phase)-.12*prep+1.05*strike)
                    else:
                        poses[n+3]=X(.44*walk*cos(phase)+.36*strike-.46*prep)
                        poses[n+4]=X(-.13-.12*swing-.31*prep)
                        poses[n+5]=X(.22+.1*swing)
            if kind=='spider':
                leap=sin(pi*t)**2 if clip==2 else 0
                walk=int(clip==0)
                offset[1]=.018*walk*(cos(phase*2)-1)-.105*prep+.042*strike+.12*leap
                poses[1]=X(.049*walk*sin(phase*2-.8)+.21*prep-.1*strike-.15*leap)
                poses[2]=X(.064*walk*sin(phase*2)-.38*prep+.36*strike-.14*leap)
                for i in range(8):
                    s=-1 if i<4 else 1
                    n=3+i*2
                    hip,knee=map(Vector,joints[n:n+2])
                    base=knee-hip
                    dx,dz=base.x/.44,base.z/.44
                    length=hypot(dx,dz)
                    u=(t+.5*((i+i//4)%2))%1
                    if u<.55:
                        travel=.99*(.275-u)
                        lift=0
                    else:
                        v=(u-.55)/.45
                        travel=.99*(smooth(v)-.45*v-.275)
                        lift=.152*sin(pi*v)**2
                    target=dz+travel*walk+leap*(.12 if i%4<2 else -.12)
                    down=hip.y+offset[1]-lift*walk-leap*.24
                    r=hypot(dx,target)
                    l1=base.length
                    l2=hypot(.56*length,knee.y)
                    bend=math.acos(min(1,(r*r+down*down-l1*l1-l2*l2)/(2*l1*l2)))
                    theta=atan2(-down,r)+atan2(l2*sin(bend),l1+l2*cos(bend))
                    rest1=atan2(base.y,.44*length)
                    rest2=atan2(-knee.y,.56*length)
                    home=atan2(-s*dz,abs(dx))
                    yaw=atan2(-s*target,abs(dx))
                    poses[n]=Y(yaw)@Z(s*(theta-rest1))@Y(-home)
                    poses[n+1]=Y(home)@Z(s*(rest1-rest2-bend))@Y(-home)
            if kind=='bat':
                offset[1]=-.042*sin(phase-.38)+.035*prep-.112*strike
                poses[0]=X(.08*cos(phase)-.27*prep+.37*strike)
                poses[1]=X(-.057*cos(phase-.21)+.19*prep-.24*strike)
                for n,s in [(2,-1),(5,1)]:
                    poses[n]=Z(s*(.76*sin(phase)-.08))@Y(s*.116*cos(phase))@X(-.145*cos(phase))
                    poses[n+1]=Z(s*(.48*sin(phase-.92)-.12))@Y(s*.15*sin(phase-.93))
                    poses[n+2]=Z(s*.33*sin(phase-1.47))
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

models=[create(kind) for kind in ['skeleton','spider','bat']]
scene.frame_set(1)
bpy.context.view_layer.objects.active=models[0][0]
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Caverns.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
