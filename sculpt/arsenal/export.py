"""Export individual animated GLBs without the display stand offsets."""
import bpy
from pathlib import Path
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
for k in ('stone','iron','spear','bow','arrow','torch','float'):
    bpy.ops.object.select_all(action='DESELECT')
    obj=scene.objects[k]
    obj.parent=None
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    scene.frame_start=1
    scene.frame_end=81 if k in ('stone','iron','float') else 33
    scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(folder/(k+'.glb')),use_selection=True,export_format='GLB',
        export_animations=True,export_animation_mode='SCENE',export_morph=True,export_force_sampling=True,
        export_frame_range=True)
