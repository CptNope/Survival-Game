"""Read Blender geometry, painted faces, morphs and action curves into Babylon."""
import bpy,json
from pathlib import Path
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
assets={}
def point(v):return [round(x*10000) for x in (-v.x,v.z,-v.y)]
for k in ('stone','iron','spear','bow','arrow','torch','float'):
    obj=scene.objects[k]
    mesh=obj.data
    keys=mesh.shape_keys
    data={'p':[n for v in mesh.vertices for n in point(v.co)],'f':[],'c':[]}
    for face in mesh.polygons:
        assert len(face.vertices)==3
        data['f'].extend(face.vertices)
        color=mesh.color_attributes['Paint'].data[face.loop_start].color
        data['c'].extend(round(n**(1/2.2)*255) for n in color[:3])
    if keys:
        data['target']=[n for v in keys.key_blocks[1].data for n in point(v.co)]
        data['p']=[n for v in keys.key_blocks[0].data for n in point(v.co)]
    if obj.animation_data or keys:
        data['clips']=[]
        for start in ([1,49] if k in ('stone','iron','float') else [1]):
            rows=[]
            for i in range(start,start+33):
                scene.frame_set(i)
                x,z,y=obj.location
                pitch,roll,yaw=obj.rotation_euler
                row=[-x,y,-z,pitch,-yaw,roll]
                if keys:row.append(keys.key_blocks[1].value)
                rows.append([round(n,6) or 0 for n in row])
            if k!='bow':assert rows[0]==rows[-1],(k,rows[0],rows[-1])
            data['clips'].append(rows)
    assets[k]=data
    print(k,len(data['f'])//3,'triangles')
scene.frame_set(1)
dest=folder.parents[1]/'wilds/js/models/arsenal.js'
dest.write_text('// Local TRELLIS.2 and Blender assets from sculpt/arsenal.\nexport const arsenal='+json.dumps(assets,separators=(',',':'))+';\n')
