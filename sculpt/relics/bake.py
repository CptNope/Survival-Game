"""Export the local meshes, painted facets and GLBs. Ignore display offsets."""
from pathlib import Path
import bpy,json
folder=Path(__file__).resolve().parent
assets={}
scene=bpy.context.scene
scene.frame_set(0)
for name in ['chest','lid','hoard','crown','shrine','rune','brazier']:
    obj=scene.objects[name]
    mesh=obj.data
    offset=obj.location if name in ('lid','crown') else (0,0,0)
    p=[round(x*10000) for v in mesh.vertices for x in (-v.co.x,v.co.z+offset[2],-v.co.y-offset[1])]
    colors=mesh.color_attributes['Paint'].data
    faces,paint=[],[]
    for face in mesh.polygons:
        assert len(face.vertices)==3
        faces.extend(face.vertices)
        for k in range(3):
            avg=sum(colors[i].color[k] for i in face.loop_indices)/3
            paint.append(round(255*min(1,max(0,avg))**(1/2.2)))
    assert len(faces)<65536
    assets[name]=dict(p=p,f=faces,c=paint)
angles=[]
for frame in range(40):
    scene.frame_set(frame)
    angles.append(round(-scene.objects['lid'].rotation_euler.x,7))
    assert abs(angles[-1]+scene.objects['crown'].rotation_euler.x)<1e-5
scene.frame_set(0)
for name in ['chest','hoard','shrine','brazier']:
    obj=scene.objects[name]
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    for child in obj.children:child.select_set(True)
    obj.location=(0,0,0)
    scene.frame_end=290 if name=='shrine' else 39
    bpy.ops.export_scene.gltf(filepath=str(folder/(name+'.glb')),use_selection=True,
                              export_format='GLB',export_animations=name!='brazier',
                              export_frame_range=True,export_animation_mode='ACTIVE_ACTIONS')
dest=folder.parents[1]/'wilds/js/models/relics.js'
dest.write_text('// Baked from sculpt/relics/Relics.blend. Coordinates in tenths of a millimetre.\nexport const relics='+json.dumps(assets,separators=(',',':'))+';\nexport const lidAngles='+json.dumps(angles)+';\n')
