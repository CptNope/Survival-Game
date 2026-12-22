"""Build editable Blender armatures for the existing wildlife locomotion clips."""
from pathlib import Path
import bpy, math, json
from mathutils import Vector
from math import sin, cos, pi, atan2, hypot, sqrt
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=32
scene.frame_start=1
scene.frame_end=129
scene.timeline_markers.new('Wind-up and release (bear and boar)',frame=97)
scene.timeline_markers.new('Walk / hop',frame=1)
scene.timeline_markers.new('Run / bound',frame=49)
mat=bpy.data.materials.new('Woodland coat')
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
base_names=['Body']+[part+'.'+side for part in ('Upper','Lower','Foot') for side in ('rear.L','fore.L','rear.R','fore.R')]+['Neck','Tail']
parents=[-1,0,0,0,0,1,2,3,4,5,6,7,8,0,0,13,13]

def create(kind):
    hare=kind=='rabbit'
    boar=kind=='boar'
    names=base_names+(['Ear.L','Ear.R'] if hare else [])
    data=json.loads((folder/(kind+'-skin.json')).read_text())
    joints=data['joints']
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
    rig.location.x={'bear':-1.95,'boar':.24,'rabbit':1.79}[kind]
    rig['cycle_metres']={'bear':[1.53,2.18],'boar':[1.06,2.32],'rabbit':[1.496,1.496]}[kind]
    bones=[rig.pose.bones[name] for name in names]
    for b in bones:b.rotation_mode='XYZ'
    def key(n,axis,value):
        bone=bones[n]
        if axis=='height':
            bone.location.z=value
            bone.keyframe_insert(data_path='location',index=2,frame=frame)
        else:
            bone.rotation_euler[axis]=value
            bone.keyframe_insert(data_path='rotation_euler',index=axis,frame=frame)
    for fast,start in enumerate([1,49,97] if not hare else [1,49]):
        brace=start==97
        cycle=rig['cycle_metres'][min(fast,1)]
        for f in range(33):
            frame=start+f
            t=(f%32)/32
            phase=2*pi*t
            if hare:
                # Ears trail the launch, then swing forwards on landing.
                u=min(1,t/.78)
                arc=4*u*(1-u)
                amp=1 if fast else .68
                bob=arc*(.32 if fast else .15)
                key(0,'height',bob)
                key(13,0,amp*(.13*sin(phase-.35)-.16*arc))
                key(13,2,.022*sin(phase))
                key(14,0,.25*sin(phase-.56)*amp)
                key(14,2,.041*sin(phase))
                for ear in range(2):
                    key(15+ear,0,amp*(-.42*arc+.18*sin(phase-2.6-.28*ear)))
                for i in range(4):
                    fore=i%2
                    h,k,a=[joints[j+i] for j in [1,5,9]]
                    # Forepaws lead on landing, hind feet gather after.
                    launch=sin(pi*min(1,t/.43))**2
                    reach=sin(pi*max(0,min(1,(t-.30)/.53)))**2
                    gather=sin(pi*max(0,(t-.62)/.38))**2
                    upper=amp*((.40*launch-.47*reach+.08*gather) if fore else (.57*launch-.28*reach-.32*gather))
                    lower=amp*((.20*launch-.12*reach) if fore else (-.17*launch+.28*reach+.2*gather))
                    angle=upper+lower
                    drop=(h[1]-k[1])*cos(upper)+(k[2]-h[2])*sin(upper)+(k[1]-a[1])*cos(angle)+(a[2]-k[2])*sin(angle)
                    lift=amp*(.058*launch-.053*reach if fore else -.034*launch+.088*reach+.021*gather)
                    lift=max(-bob,lift)
                    key(i+1,0,upper)
                    key(i+1,'height',a[1]+drop+lift-h[1])
                    key(i+5,0,lower)
                    key(i+9,0,-angle+amp*(.29*launch+.018*reach))
                continue
            if brace:
                effort=.5-.5*cos(pi*(t/.75 if t<=.75 else (1-t)/.25))
                bob=(-.064 if boar else .082)*effort
                pitch=(.285 if boar else -.32)*effort
            else:
                effort=0
                bob=(.039 if fast else .016)*cos(phase*2+.5)
                pitch=-(.052 if fast else .03)*sin(phase*2-.55)+(.175 if boar and fast else .03*fast)
            key(0,'height',bob)
            key(13,0,pitch)
            key(13,2,0 if brace else .035*sin(phase-.2))
            key(14,2,0 if brace else (.17 if boar else .065)*sin(phase-.86))
            key(14,0,.1*effort if brace else .09*sin(phase*2-.95)+.1*fast)
            for i in range(4):
                fore=i%2
                h,k,a=[joints[j+i] for j in [1,5,9]]
                dy1,dz1=h[1]-k[1],k[2]-h[2]
                dy2,dz2=k[1]-a[1],a[2]-k[2]
                first,second=hypot(dy1,dz1),hypot(dy2,dz2)
                rest=atan2(dz1,dy1)
                fold=atan2(dz2,dy2)-rest
                p=(t+(.5 if i in [1,2] else 0)+(0 if fast else (.19 if not boar else .137)*fore))%1
                stance=(.30 if boar else .49) if fast else .62
                if brace:
                    travel=0
                    lift=0
                elif p<stance:
                    travel=cycle*(stance/2-p)
                    lift=0
                else:
                    u=(p-stance)/(1-stance)
                    travel=cycle*(u*u*(3-2*u)-(1-stance)*u-stance/2)
                    lift=sin(pi*u)**2
                bend=fold+(lift*(.65 if fast else .44)+.33*effort*fore)*(1 if fore else -1)
                forward=travel+(.26 if not brace else 1)*(a[2]-h[2])
                reach2=first**2+second**2+2*first*second*cos(bend)
                down=sqrt(reach2-forward**2)
                theta=atan2(forward,down)-atan2(second*sin(bend),first+second*cos(bend))
                upper=rest-theta
                lower=fold-bend
                elevation=(.145 if boar else .20) if fast else (.09 if boar else .128)
                raise_paw=(.35 if i==1 else .09)*effort*fore if not boar else 0
                key(i+1,0,upper)
                key(i+1,'height',a[1]+down+lift*elevation+raise_paw-h[1]-bob)
                key(i+5,0,lower)
                key(i+9,0,-upper-lower)
    for c in rig.animation_data.action.fcurves:
        for point in c.keyframe_points:
            point.interpolation='BEZIER'
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
        c.update()
    rig.animation_data.action.name=kind.title()+(' hop and bound' if hare else ' walk, run and wind-up')
    return rig,obj

models=[create(kind) for kind in ['bear','boar','rabbit']]
scene.frame_set(1)
bpy.context.view_layer.objects.active=models[0][0]
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Woodland.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
