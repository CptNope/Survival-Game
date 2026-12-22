"""Export a GLB per animal from the editable .blend without changing it."""
import bpy
from pathlib import Path
folder=Path(__file__).resolve().parent
scene=bpy.context.scene
for kind in ['icewolf','rime','first','tyrant','miremother']:
    bpy.ops.object.select_all(action='DESELECT')
    rig=scene.objects[kind+' rig']
    obj=scene.objects[kind.title()]
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    obj.select_set(True)
    rig.location=(0,0,0)
    animation=rig.animation_data
    action=animation.action
    animation.action=None
    clips={'tyrant':['Scuttle','Sting','Lunge'],'miremother':['Hop','Spit'],}.get(kind,['Pursuit','Bite'])
    for name,start in zip(clips,[1,49,97]):
        copy=action.copy()
        copy.name=kind.title()+' '+name
        for curve in copy.fcurves:
            for point in list(curve.keyframe_points)[::-1]:
                if point.co.x<start or point.co.x>start+32:
                    curve.keyframe_points.remove(point,fast=True)
            for point in curve.keyframe_points:point.co.x-=start-1
            curve.update()
        track=animation.nla_tracks.new()
        track.name=name
        track.strips.new(name,0,copy)
    scene.frame_start=0
    scene.frame_end=32
    scene.frame_set(0)
    bpy.ops.export_scene.gltf(filepath=str(folder/(kind+'.glb')),use_selection=True,export_format='GLB',
                             export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,
                             export_frame_range=True,export_skins=True)
