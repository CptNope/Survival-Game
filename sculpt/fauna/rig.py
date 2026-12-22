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
scene.frame_end=81
scene.timeline_markers.new('Walk',frame=1)
scene.timeline_markers.new('Trot',frame=49)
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
names=['Body']+[part+'.'+side for part in ('Upper','Lower','Foot') for side in ('rear.L','fore.L','rear.R','fore.R')]+['Neck','Tail']
parents=[-1,0,0,0,0,1,2,3,4,5,6,7,8,0,0]

def create(kind):
    deer=kind=='deer'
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
    rig.location.x=1.15 if deer else -1.15
    rig['cycle_metres']=[1.36,2.04] if deer else [1.12,1.68]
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
    for fast,start in enumerate([1,49]):
        cycle=rig['cycle_metres'][fast]
        for f in range(33):
            frame=start+f
            t=(f%32)/32
            phase=2*pi*t
            # The chest settles after contact. The neck compensates a beat
            # later while the tail follows the lateral shift of the rump.
            bob=(.028 if fast else .013)*cos(phase*2+.65)
            key(0,'height',bob)
            key(13,0,-(.038 if fast else .023)*sin(phase*2-.55)+(.06 if fast else 0))
            key(13,2,.021*sin(phase-.2))
            key(14,2,(.09 if deer else .16)*sin(phase-.86))
            key(14,0,(.055 if deer else .10)*sin(phase*2-.95)+(.14 if fast else .03))
            for i in range(4):
                fore=i%2
                h,k,a=[joints[j+i] for j in [1,5,9]]
                dy1,dz1=h[1]-k[1],k[2]-h[2]
                dy2,dz2=k[1]-a[1],a[2]-k[2]
                first,second=hypot(dy1,dz1),hypot(dy2,dz2)
                rest=atan2(dz1,dy1)
                fold=atan2(dz2,dy2)-rest
                p=(t+(.5 if i in [1,2] else 0)+(0 if fast else .115*fore))%1
                stance=.50 if fast else .62
                if p<stance:
                    travel=cycle*(stance/2-p)
                    lift=0
                else:
                    u=(p-stance)/(1-stance)
                    travel=cycle*(u*u*(3-2*u)-(1-stance)*u-stance/2)
                    lift=sin(pi*u)**2
                # Two-link inverse kinematics. Keep stance feet level and
                # move them backwards by precisely the distance travelled.
                bend=fold+lift*(.85 if fast else .58)*(1 if fore else -1)
                forward=travel+.38*(a[2]-h[2])
                reach2=first**2+second**2+2*first*second*cos(bend)
                down=sqrt(reach2-forward**2)
                theta=atan2(forward,down)-atan2(second*sin(bend),first+second*cos(bend))
                upper=rest-theta
                lower=fold-bend
                elevation=(.215 if deer else .18) if fast else (.14 if deer else .115)
                key(i+1,0,upper)
                key(i+1,'height',a[1]+down+lift*elevation-h[1]-bob)
                key(i+5,0,lower)
                key(i+9,0,-upper-lower)
    for c in rig.animation_data.action.fcurves:
        for point in c.keyframe_points:
            point.interpolation='BEZIER'
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
        c.update()
    rig.animation_data.action.name=kind.title()+' walk and trot'
    return rig,obj

models=[create(kind) for kind in ['wolf','deer']]
scene.frame_set(1)
bpy.context.view_layer.objects.active=models[0][0]
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Wildlife.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
