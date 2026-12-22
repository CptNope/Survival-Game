"""Read local channels from the editable Blender takes at 32 samples per cycle."""
import bpy,json
from pathlib import Path
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
rig=scene.objects['explorer rig']
data=json.loads((folder/'explorer-skin.json').read_text())
bones=[rig.pose.bones[n] for n in data['names']]
# Pull editable geometry, face colours and two-bone influences from the
# saved mesh. Keep joint numbering stable for the in-game attachments.
obj=scene.objects['Explorer']
mesh=obj.data
assert len(mesh.polygons)*3<65536
data['p']=[round(v*10000) for pt in mesh.vertices for v in (-pt.co.x,pt.co.z,-pt.co.y)]
data['f'],data['c'],data['skin']=[],[],[]
paint=mesh.color_attributes['Paint'].data
for face in mesh.polygons:
    assert len(face.vertices)==3
    data['f'].extend(face.vertices)
    for k in range(3):
        avg=sum(paint[i].color[k] for i in face.loop_indices)/3
        data['c'].append(round(255*min(1,max(0,avg))**(1/2.2)))
for pt in mesh.vertices:
    weights=[(data['names'].index(obj.vertex_groups[g.group].name),g.weight)
             for g in pt.groups if g.weight>0]
    assert 1<=len(weights)<=2
    a,w=weights[0]
    b,z=weights[1] if len(weights)>1 else (a,0)
    data['skin'].extend([a,b,round(255*z/(z+w))])
takes={}
for n,name in enumerate(rig['takes'].split(',')):
    rows=[]
    for i in range(33):
        scene.frame_set(1+40*n+i)
        r=[bone.rotation_euler for bone in bones]
        v=bones[0].location
        row=[-v.x,v.z,-r[0].z,r[1].x,-r[1].z,r[1].y,r[2].x,-r[2].z,r[3].x]
        for j,side in [(4,-1),(9,1)]:
            row.extend([r[j].x,side*r[j].y,r[j+1].x,r[j+2].x,r[j+3].x,r[j+4].x])
        rows.append([round(x,6) or 0 for x in row])
    if name not in ('Jump','Draw'):assert rows[0]==rows[-1],name
    takes[name]=rows
scene.frame_set(1)
for name,asset in [('explorer',data),('stride',takes)]:
    dest=folder.parents[1]/('wilds/js/models/'+name+'.js')
    dest.write_text('// Baked from sculpt/explorer.\nexport const '+name+'='+json.dumps(asset,separators=(',',':'))+';\n')
