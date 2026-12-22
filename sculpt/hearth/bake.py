"""Export the local meshes, painted facets and GLBs. Ignore display offsets."""
from pathlib import Path
import bpy,json
folder=Path(__file__).resolve().parent
assets={}
for obj in bpy.context.scene.objects:
    if obj.type!='MESH' or obj.name not in {'shelter','fire','watchfire','cookpot','hide'}:continue
    mesh=obj.data
    p=[round(x*10000) for v in mesh.vertices for x in (-v.co.x,v.co.z,-v.co.y)]
    colors=mesh.color_attributes['Paint'].data
    faces,paint=[],[]
    for face in mesh.polygons:
        assert len(face.vertices)==3
        faces.extend(face.vertices)
        for k in range(3):
            avg=sum(colors[i].color[k] for i in face.loop_indices)/3
            paint.append(round(255*min(1,max(0,avg))**(1/2.2)))
    assert len(faces)<65536
    assets[obj.name]=dict(p=p,f=faces,c=paint,height=max(p[1::3])/10000)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    obj.location=(0,0,0)
    bpy.ops.export_scene.gltf(filepath=str(folder/(obj.name+'.glb')),use_selection=True,
                              export_format='GLB',export_animations=False)
assert len(assets)==5
dest=folder.parents[1]/'wilds/js/models/hearth.js'
dest.write_text('// Baked from sculpt/hearth/Hearth.blend. Coordinates in tenths of a millimetre.\nexport const hearth='+json.dumps(assets,separators=(',',':'))+';\n')
