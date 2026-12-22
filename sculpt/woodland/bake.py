"""Sample editable Blender channels for Babylon. Rest geometry is stored once."""
import bpy,json
from pathlib import Path
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
assets={}
for kind in ['bear','boar','rabbit']:
    data=json.loads((folder/(kind+'-skin.json')).read_text())
    rig=scene.objects[kind+' rig']
    data['cycle']=list(rig['cycle_metres'])
    bone=lambda n:rig.pose.bones[n]
    for name,start in [('walk',1),('trot',49)]+([] if kind=='rabbit' else [('brace',97)]):
        rows=[]
        for f in range(start,start+33):
            scene.frame_set(f)
            row=[bone('Body').location.z,bone('Neck').rotation_euler.x,-bone('Neck').rotation_euler.z,
                 bone('Tail').rotation_euler.x,-bone('Tail').rotation_euler.z]
            for side in ['rear.L','fore.L','rear.R','fore.R']:
                upper=bone('Upper.'+side)
                foot=bone('Foot.'+side)
                # Store the world-space ankle elevation to pin the sole
                # when interpolating between two different joint angles.
                row.extend([foot.head.z-foot.bone.head_local.z,upper.rotation_euler.x,bone('Lower.'+side).rotation_euler.x,foot.rotation_euler.x])
            if kind=='rabbit':
                row.extend([bone('Ear.L').rotation_euler.x,bone('Ear.R').rotation_euler.x])
            rows.append([round(x,6) for x in row])
        assert rows[0]==rows[-1]
        data[name]=rows
    assets[kind]=data
scene.frame_set(1)
dest=folder.parents[1]/'wilds/js/models/woodland.js'
dest.write_text('// TRELLIS.2 geometry, colours and Blender poses. See sculpt/woodland/bake.py.\nexport const woodland='+json.dumps(assets,separators=(',',':'))+';\n')
