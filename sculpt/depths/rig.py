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
scene.timeline_markers.new('Mimic lunge',frame=97)
scene.timeline_markers.new('Glide / ripple / shuffle',frame=1)
scene.timeline_markers.new('Cast / pounce / bite',frame=49)
mat=bpy.data.materials.new('Depths colours')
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
    rig.location.x={'wraith':-2,'slime':0,'mimic':2}[kind]
    if kind=='wraith':rig.location.z=.25
    bones=[rig.pose.bones[name] for name in names]
    for b in bones:b.rotation_mode='XYZ'
    def X(a):return Quaternion((1,0,0),a)
    def Y(a):return Quaternion((0,0,-1),a)
    def Z(a):return Quaternion((0,1,0),a)
    for clip,start in enumerate([1,49,97] if kind=='mimic' else [1,49]):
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
            if kind=='wraith':
                # A floating mantle, trailing robe and two casting sleeves.
                wave=1 if clip==0 else 0
                poses[0]=Y(.076*wave*sin(phase))@X(.026*wave*cos(phase)-.095*prep+.11*strike)
                poses[1]=X(-.038*wave*sin(phase-.4)+.06*prep-.13*strike)@Y(-.06*wave*sin(phase))
                for i,s in enumerate([-1,1]):
                    n=2+i*3
                    beat=wave*sin(phase+s*.55)
                    poses[n]=Y(s*(.08*beat-.26*prep+.53*strike))@X(-.11*beat-.57*prep-.32*strike)@Z(s*(.055*beat+.19*prep))
                    poses[n+1]=X(.11*wave*cos(phase+s*.5)-.41*prep+.09*strike)@Y(s*(.43*prep+.25*strike))
                    poses[n+2]=Z(s*(.15*beat+.32*prep-.39*strike))@X(.14*beat-.19*prep)
                for n,s in enumerate([-1,0,1],8):
                    poses[n]=X(.11*wave*sin(phase-.72+s*.64)+.11*prep-.28*strike)@Z(.096*wave*sin(phase-1.1+s*.42)+s*.08*prep)
            elif kind=='slime':
                # Squash around the contact patch. Lateral stretch compensates
                # height, while the soft crown follows the leading mass.
                walk=int(clip==0)
                float_time=min(1,t/.68)
                lift=sin(pi*float_time)**2
                bounce=walk*(.135*cos(phase-2.75)-.045*cos(2*phase+.06))
                height=1+bounce-.32*prep+.18*strike
                wide=1/sqrt(height)
                bones[0].scale=(wide,wide,height)
                bones[0].keyframe_insert(data_path='scale',frame=frame)
                offset[1]=.108*lift*walk+.073*strike
                offset[2]=-.078*prep+.202*strike
                poses[1]=X(.14*walk*sin(phase-1.15)-.22*prep+.285*strike)@Z(.045*walk*cos(phase))
                poses[2]=X(.145*walk*sin(phase-2.15)-.075*prep+.14*strike)
                poses[3]=Z(.1*walk*sin(phase+.42)-.13*prep)
                poses[4]=Z(-.1*walk*sin(phase-.31)+.13*prep)
            else:
                # The box stays rigid. The hinge drives the bite independently
                # from the tongue, with its tip following the base.
                idle=int(clip==0)
                jump=sin(pi*t)**2 if clip==2 else 0
                snap=smooth((t-.38)/.31)*(1-smooth((t-.69)/.31)) if clip==2 else 0
                tilt=idle*.078*sin(phase)+.22*jump*sin(phase-pi*.55)-.094*prep+.082*strike
                roll=.055*idle*sin(phase)
                offset[1]=.48*abs(sin(tilt))+.62*abs(sin(roll))+.08*idle*sin(phase)**2+.19*jump
                offset[2]=.126*strike
                poses[0]=X(tilt)@Z(roll)
                poses[1]=X(.081*idle*sin(phase-.6)-.265*prep+.265*strike-.24*jump+.41*snap)
                poses[2]=X(-.062*idle*sin(phase)-.17*prep+.078*strike-.18*jump+.13*snap)
                poses[3]=Y(.125*idle*sin(phase-.7))@X(.12*idle*cos(phase-.7)-.19*prep+.07*strike-.25*jump)
                poses[4]=X(.19*idle*sin(phase-1.6)-.19*prep-.36*jump+.21*snap)@Z(.13*idle*sin(phase-.9))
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

models=[create(kind) for kind in ['wraith','slime','mimic']]
scene.frame_set(1)
bpy.context.view_layer.objects.active=models[0][0]
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Depths.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
