"""Sample relative local transforms from Blender in the game's left-handed axes."""
import bpy,json
from pathlib import Path
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
assets={}
for kind in ['scorpion','toad','warden']:
    data=json.loads((folder/(kind+'-skin.json')).read_text())
    rig=scene.objects[kind+' rig']
    joints=[rig.pose.bones[n] for n in data['names']]
    data['clips']=[]
    data['stride']=rig['stride']
    for start in ([1,49,97] if kind=='scorpion' else [1,49]):
        rows=[]
        for frame in range(start,start+33):
            scene.frame_set(frame)
            v=joints[0].location
            row=[-v.x,v.z,-v.y]
            for bone in joints:
                q=bone.rotation_euler.to_quaternion()
                row.extend([q.x,-q.z,q.y,q.w])
            if kind=='toad':
                scale=joints[2].scale
                row.extend([scale.x,scale.z,scale.y])
            rows.append([round(x,6) for x in row])
        assert rows[0]==rows[-1],kind
        data['clips'].append(rows)
    assets[kind]=data
scene.frame_set(1)
dest=folder.parents[1]/'wilds/js/models/frontier.js'
dest.write_text('// TRELLIS.2 surfaces and Blender poses from sculpt/frontier.\nexport const frontier='+json.dumps(assets,separators=(',',':'))+';\n')
