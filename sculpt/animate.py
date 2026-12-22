"""Blender 4.2. Create editable rigid-part animation and bake the game curves."""
import bpy, json, math
from mathutils import Vector
from pathlib import Path
folder = Path(__file__).resolve().parent
data = json.loads((folder/'bind.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 48
scene.frame_start, scene.frame_end = 1, 97
material = bpy.data.materials.new('Faceted colours')
material.use_nodes = True
nodes = material.node_tree.nodes
attribute = nodes.new('ShaderNodeVertexColor')
attribute.layer_name = 'Paint'
material.node_tree.links.new(attribute.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])

def part(model, index, name, pivot=(0,0,0), parent=None, origin=(0,0,0)):
    block = data[model][str(index)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(v)-Vector(pivot) for v in block['vertices']],[],
                     [(i,i+1,i+2) for i in range(0,len(block['vertices']),3)])
    layer = mesh.color_attributes.new('Paint','FLOAT_COLOR','CORNER')
    for i,colour in enumerate(block['colours']):
        for j in range(3):
            layer.data[3*i+j].color=colour
    mesh.materials.append(material)
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.parent=parent
    obj.location=Vector(pivot)-Vector(origin)
    return obj

body=part('wolf',0,'Wolf')
base=part('chest',0,'Barrow chest')
base.location.x=2
lid=part('chest',1,'Lid',(0,.4,.62),base)
hips=[]
knees=[]
for i,side in enumerate(['L hind','L fore','R hind','R fore']):
    front=i%2
    pivot=(.32 if i<2 else -.32,-.57 if front else .60,.98)
    knee=(pivot[0],pivot[1]+(.08 if front else -.13),.53)
    thigh=part('wolf',i+1,side+' upper',pivot,body)
    shin=part('wolf',i+5,side+' paw',knee,thigh,pivot)
    hips.append(thigh)
    knees.append(shin)
scene.timeline_markers.new('Walk',frame=1)
scene.timeline_markers.new('Trot',frame=49)
scene.timeline_markers.new('Open',frame=1)

def angle(obj, frame, radians):
    obj.rotation_euler.x=radians
    obj.keyframe_insert(data_path='rotation_euler',index=0,frame=frame)

for frame,degrees in [(1,0),(4,1),(8,14),(14,58),(20,99),(23,110),(27,103),(30,106),(33,105)]:
    angle(lid,frame,-math.radians(degrees))

# The front and rear legs fold in opposing directions. Use the actual toe
# vertices to pin the stance and clear the floor through the swing.
for fast,start in [(False,1),(True,49)]:
    for frame in range(33):
        for i,(hip,shin) in enumerate(zip(hips,knees)):
            front=i%2
            phase=(frame/32 + (.5 if i in [1,2] else 0) + (0 if fast else .12*front)) % 1
            travel=.42 if fast else .28
            if phase < .5:
                foot=travel*(4*phase-1)
                lift=0
            else:
                t=(phase-.5)*2
                foot=travel*math.cos(math.pi*t)
                lift=math.sin(math.pi*t)**2
            bend=lift*(.74 if fast else .46)*(1 if front else -1)
            theta=math.asin(foot/.94)-bend*.54
            angle(hip,start+frame,theta)
            angle(shin,start+frame,bend)
            def foot_y(v):
                dy,dz=shin.location.y,shin.location.z
                return dy*math.sin(theta)+dz*math.cos(theta)+v.co.y*math.sin(theta+bend)+v.co.z*math.cos(theta+bend)
            hip.location.z=-min(foot_y(v) for v in shin.data.vertices)+lift*(.185 if fast else .115)
            hip.keyframe_insert(data_path='location',index=2,frame=start+frame)

for obj in [lid,*hips,*knees]:
    for curve in obj.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation='BEZIER'
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
        curve.update()
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Wilds-motion.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
