"""Build editable Blender armatures for the player's existing movement and equipment poses."""
from pathlib import Path
import bpy, math, json
from mathutils import Vector, Quaternion
from math import sin, cos, pi, atan2, hypot, sqrt
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=32
scene.frame_start=1
takeNames='Idle Walk Sprint Jump Swim Fly Dodge Chop Sweep Thrust Punch Draw'.split()
scene.frame_end=1+40*(len(takeNames)-1)+32
for n,name in enumerate(takeNames):scene.timeline_markers.new(name,frame=1+40*n)
mat=bpy.data.materials.new('Trail colours')
mat.use_nodes=True
paint=mat.node_tree.nodes.new('ShaderNodeVertexColor')
paint.layer_name='Paint'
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
    layer=mesh.color_attributes.new('Paint','FLOAT_COLOR','CORNER')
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

    rig['takes']=','.join(takeNames)
    bones=[rig.pose.bones[name] for name in names]
    for b in bones:b.rotation_mode='ZXY'
    def smooth(t):
        t=min(1,max(0,t))
        return t*t*(3-2*t)
    def solve(y,z):
        # Ankle target measured down and forward from the hip.
        a,b=.42,.39
        bend=math.acos(max(-1,min(1,(y*y+z*z-a*a-b*b)/(2*a*b))))
        hip=-atan2(z,y)-atan2(b*sin(bend),a+b*cos(bend))
        return hip,bend,-hip-bend
    for clip,name in enumerate(takeNames):
        for f in range(33):
            frame=1+40*clip+f
            t=f/32
            phase=2*pi*t
            step=name in ('Walk','Sprint')
            fast=name=='Sprint'
            breath=sin(phase) if name=='Idle' else 0
            dip=-.006+.003*breath
            shift=yaw=turn=roll=0
            pitch=.008+.013*breath
            neck=-pitch*.8
            glance=.037*sin(phase-.25) if name=='Idle' else 0
            pack=.013*breath
            if step:
                shift=(.016 if fast else .029)*cos(phase-1.27)
                yaw=(.117 if fast else .09)*cos(phase-.26)
                turn=-1.83*yaw
                roll=-shift*1.33
                pitch=(.217 if fast else .078)+.027*cos(phase*2)
                neck=-pitch*.8+.014*sin(phase*2-.45)
                glance=-turn*.4
                pack=.049*sin(phase*2-1.1)
                # Cushion each landing and rise as the foot leaves the ground.
                # Both contact endpoints are reachable without a pelvis snap.
                dip=(-.103-.034*cos(phase*2-1.35) if fast
                     else -.108-.013*cos(phase*2-2.14))
            if name=='Jump':
                pitch=.125+.144*sin(pi*t)
                neck=-pitch*.68
                turn=.21*sin(pi*t)
                pack=-.084*cos(pi*t)
            if name=='Swim':
                roll=.19*cos(phase)
                turn=.1*sin(phase)
                neck=-.62+.065*sin(phase)
                pack=.035*sin(2*phase)
            if name=='Fly':
                neck=-.35+.03*sin(phase)
                turn=.045*sin(phase)
                pack=.032*cos(phase)
            if name=='Dodge':
                duck=sin(pi*t)**.72
                dip-=.233*duck
                pitch=.59*duck
                turn=-.44*duck
                neck=-.34*duck
                pack=-.096*sin(phase)
            prep=smooth(t/.22)*(1-smooth((t-.22)/.22))
            hit=smooth((t-.22)/.22)*(1-smooth((t-.53)/.47))
            chop=name in ('Chop','Sweep')
            heavy=name=='Sweep'
            striking=chop or name in ('Thrust','Punch')
            if striking:
                turn=(.47 if heavy else .315)*prep-(.61 if heavy else .31)*hit
                pitch+=-.092*prep+(.22 if chop else .13)*hit
                neck=-pitch*.72
                glance=-turn*.5
                pack=-.077*prep+.08*hit
            if name=='Draw':
                turn=.117+.047*t
                glance=-turn
            bones[0].location=blender([shift,dip,0])
            bones[0].keyframe_insert(data_path='location',frame=frame)
            def rot(i,x=0,y=0,z=0):
                bones[i].rotation_euler=(x,z,-y)
                bones[i].keyframe_insert(data_path='rotation_euler',frame=frame)
            rot(0,0,yaw)
            rot(1,pitch,turn,roll)
            rot(2,neck,glance)
            rot(3,pack)
            for j,side in enumerate([-1,1]):
                n=4+5*j
                u=(t+j*.5)%1
                a=u*2*pi
                shoulder=.09+.019*breath
                elbow=-.276-.018*breath
                spread=.119+.012*breath
                hip,knee,ankle=solve(.81+dip,.025 if j else -.025)
                if step:
                    # Stance moves backward in local space. During swing
                    # lift the heel early, swing the knee then set the sole.
                    stance=.21875 if fast else .34375
                    distance=3.54 if fast else 2.22
                    toe=0
                    if u<stance:
                        z=(stance/2-u)*distance
                        lift=0
                    else:
                        w=(u-stance)/(1-stance)
                        z=distance*(smooth(w)-(1-stance)*w-stance/2)
                        lift=(.384 if fast else .205)*sin(pi*w)**1.42*(1+.41*cos(pi*w))
                        toe=(.94 if fast else .63)*sin(pi*w)**2*(1+.69*cos(pi*w))
                    # Keep the ankle reachable near heel strike and toe-off.
                    y=.81+dip-lift
                    # Ease into the leg's reach limit during the airborne
                    # recovery. Keep the ankle moving past the contact point.
                    if u>stance:
                        limit=sqrt(.805**2-y*y)
                        gap=.068
                        if abs(z)>limit-gap:
                            soft=math.copysign(limit-gap*math.exp(-(abs(z)-limit+gap)/gap),z)
                            z+=(soft-z)*min(1,(u-stance)*32,(1-u)*32)
                    hip,knee,ankle=solve(y,z)
                    ankle+=toe
                    shoulder=(.76 if fast else .485)*cos(a-.175)+(.21 if fast else .124)
                    elbow=-(1.12 if fast else .415)+.184*cos(a+.3)
                    spread=.14+.034*sin(a)
                elif name=='Jump':
                    rise=sin(pi*t)
                    hip=(-1.03 if j else -.31)*rise-.16
                    knee=(1.03 if j else 1.36)*rise+.23
                    ankle=-.07-.265*rise+.425*rise**3
                    shoulder=side*(.29+.48*rise)
                    elbow=-.58-.231*rise
                    spread=.31+.181*rise
                elif name=='Swim':
                    hip=.27*sin(2*phase+j*pi)
                    knee=.27+.29*sin(2*phase+j*pi-.6)
                    ankle=.47
                    shoulder=-1.64+1.32*sin(a)
                    elbow=-.27-.84*max(0,cos(a))
                    spread=.48+.37*cos(a)
                elif name=='Fly':
                    shoulder=.49+.089*sin(a)
                    spread=.47+.089*sin(phase)
                    hip=.179+.096*sin(a)
                    knee=.276+.14*cos(a)
                    ankle=.287
                elif name=='Dodge':
                    hip,knee,ankle=solve(.81+dip-.055*duck*(1+side*cos(phase)),side*.351*duck)
                    shoulder=.43*duck
                    elbow=-.32-.81*duck
                    spread=.14+.265*duck
                elif striking:
                    if j:
                        if chop:
                            shoulder+=-2.337*prep-.946*hit
                            elbow+=-1.041*prep-.121*hit
                            spread+=(.48 if heavy else .175)*prep+.045*hit
                        else:
                            shoulder+=.26*prep-1.453*hit if name=='Thrust' else -.18*prep-1.677*hit
                            elbow+=(-1.31 if name=='Thrust' else -1.74)*prep+.143*hit
                    else:
                        shoulder+=-.51*prep+.39*hit
                        elbow-=.49*prep
                        spread+=.21*hit
                elif name=='Draw':
                    shoulder=-1.42 if j else -1.5
                    elbow=-1.1-t*1.15 if j else -.06
                    spread=.3 if j else .1
                rot(n,shoulder,0,side*spread)
                rot(n+1,elbow)
                rot(n+2,hip)
                rot(n+3,knee)
                rot(n+4,ankle)
    for c in rig.animation_data.action.fcurves:
        for point in c.keyframe_points:
            point.interpolation='BEZIER'
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
        c.update()
    rig.animation_data.action.name='Explorer movement'
    return rig,obj
rig,obj=create('explorer')
scene.frame_set(1)
bpy.context.view_layer.objects.active=rig
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Explorer.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
