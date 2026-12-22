"""Build the editable grove. Object placement is only for the Blender workspace."""
from pathlib import Path
import bpy,json
from mathutils import Vector
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
mat=bpy.data.materials.new('Woodland paint')
mat.use_nodes=True
colour=mat.node_tree.nodes.new('ShaderNodeVertexColor')
colour.layer_name='Paint'
shader=mat.node_tree.nodes.get('Principled BSDF')
mat.node_tree.links.new(colour.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.93
layout={'pine':(-11,0),'snowpine':(-6,0),'oak':(0,0),'bogtree':(7,0),'deadwood':(13,0),
        'berry':(-3,-4),'rock':(0,-4),'ore':(3,-4)}
for kind,model in json.loads((folder/'forms.json').read_text()).items():
    mesh=bpy.data.meshes.new(kind+' surface')
    mesh.from_pydata([(-x,-z,y) for x,y,z in model['p']],[],model['f'])
    assert not mesh.validate()
    mesh.update()
    layer=mesh.color_attributes.new('Paint','FLOAT_COLOR','CORNER')
    for i,rgb in enumerate(model['c']):
        color=[(x/255)**2.2 for x in rgb]+[1]
        for j in range(3):
            layer.data[3*i+j].color=color
    zones=mesh.attributes.new('Foliage','INT','FACE')
    for i,index in enumerate(model['groups']):
        zones.data[i].value=index
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(kind,mesh)
    scene.collection.objects.link(obj)
    obj.location=(*layout[kind],0)
    obj['palette']=json.dumps(model['palette'])
    print(kind,len(mesh.polygons))
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        s=area.spaces.active
        s.shading.color_type='VERTEX'
        s.overlay.show_floor=False
        s.region_3d.view_rotation=Vector((0,1,-.17)).to_track_quat('-Z','Y')
        s.region_3d.view_location=(0,0,3.7)
        s.region_3d.view_distance=22
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Grove.blend'))
