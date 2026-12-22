"""Rebake after hand-editing the Blender timeline."""
from pathlib import Path
import bpy,json
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
table={'walk':[],'trot':[],'lid':[]}
for name,start in [('walk',1),('trot',49)]:
    for f in range(start,start+33):
        scene.frame_set(f)
        row=[]
        for side in ['L hind','L fore','R hind','R fore']:
            upper=scene.objects[side+' upper']
            paw=scene.objects[side+' paw']
            row.extend([upper.rotation_euler.x,paw.rotation_euler.x,upper.location.z])
        table[name].append([round(x,6) for x in row])
        if name=='walk':
            table['lid'].append(round(-scene.objects['Lid'].rotation_euler.x,6))
scene.frame_set(1)
out=folder.parent/'wilds/js/models/motion.js'
out.write_text('// Baked from Wilds-motion.blend by sculpt/bake.py\nexport const motion='+json.dumps(table,separators=(',',':'))+';\n')
