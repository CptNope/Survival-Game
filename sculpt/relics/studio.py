"""Build the editable relics. Object placement is only for the Blender workspace."""
from pathlib import Path
import bpy,json
from mathutils import Vector
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
mat=bpy.data.materials.new('Relics paint')
mat.use_nodes=True
colour=mat.node_tree.nodes.new('ShaderNodeVertexColor')
colour.layer_name='Paint'
shader=mat.node_tree.nodes.get('Principled BSDF')
mat.node_tree.links.new(colour.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.93
layout={'chest':(-1,-1.05),'hoard':(1,-1.05),'shrine':(-.8,.95),'brazier':(1.05,.95)}
scene.render.fps=60
scene.frame_start=0
scene.frame_end=290
parent={'lid':'chest','crown':'hoard','rune':'shrine'}
for kind,model in json.loads((folder/'forms.json').read_text()).items():
    mesh=bpy.data.meshes.new(kind+' surface')
    mesh.from_pydata([(-x,-z,y) for x,y,z in model['p']],[],model['f'])
    if kind in ('lid','crown'):
        mesh.transform(__import__('mathutils').Matrix.Translation((0,-.4,-.62)))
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
    if kind in parent:
        obj.parent=scene.objects[parent[kind]]
        if kind=='rune':
            obj.location=(0,-.65,.84)
            for frame in [0,290]:
                obj.rotation_euler.z=-1.3*frame/60
                obj.keyframe_insert('rotation_euler',index=2,frame=frame)
        else:
            obj.location=(0,.4,.62)
            # Ease into the lift, slow at the stop and settle at the original 105 degrees.
            for frame,degrees in [(0,0),(4,2.2),(9,17),(16,57),(22,89),(27,108.7),(32,104.1),(36,105.24),(39,105)]:
                obj.rotation_euler.x=-degrees*3.14159265359/180
                obj.keyframe_insert('rotation_euler',index=0,frame=frame)
        for curve in obj.animation_data.action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation='LINEAR' if kind=='rune' else 'BEZIER'
                key.handle_left_type=key.handle_right_type='AUTO_CLAMPED'
    else:
        obj.location=(*layout[kind],0)


    print(kind,len(mesh.polygons))
scene.frame_set(0)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        s=area.spaces.active
        s.shading.color_type='VERTEX'
        s.overlay.show_floor=False
        s.region_3d.view_rotation=Vector((.28,1,-.52)).to_track_quat('-Z','Y')
        s.region_3d.view_location=(0,0,1.1)
        s.region_3d.view_distance=7.75
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Relics.blend'))
