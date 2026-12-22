"""Build the editable hearth. Object placement is only for the Blender workspace."""
from pathlib import Path
import bpy,json
from mathutils import Vector
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
mat=bpy.data.materials.new('Hearth paint')
mat.use_nodes=True
colour=mat.node_tree.nodes.new('ShaderNodeVertexColor')
colour.layer_name='Paint'
shader=mat.node_tree.nodes.get('Principled BSDF')
mat.node_tree.links.new(colour.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.93
layout={'fire':(-3.7,-1.9),'shelter':(0,0),'cookpot':(3.8,-1.7),'watchfire':(-3.9,1.15),'hide':(5.7,2.8)}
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
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(kind,mesh)
    scene.collection.objects.link(obj)
    obj.location=(*layout[kind],0)

    print(kind,len(mesh.polygons))
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        s=area.spaces.active
        s.shading.color_type='VERTEX'
        s.overlay.show_floor=False
        s.region_3d.view_rotation=Vector((.24,1,-.31)).to_track_quat('-Z','Y')
        s.region_3d.view_location=(1.1,0,1.36)
        s.region_3d.view_distance=11.4
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Hearth.blend'))
