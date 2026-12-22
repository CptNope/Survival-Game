"""Render a stylized reference based on the existing in-game trap."""
import bpy
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
scene.display.shading.color_type='OBJECT'
scene.display.shading.show_cavity=True
scene.render.film_transparent=True
scene.render.resolution_x=scene.render.resolution_y=1024
def shape(col):
    obj=bpy.context.object
    obj.color=(*col,1)
    return obj
for i in [-1,0,1]:
    for j in range(2):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(0 if j else i*.51,i*.51 if j else 0,.085+.105*j))
        obj=shape((.28,.112,.056))
        obj.dimensions=(1.87,.19,.14) if j else (.19,1.87,.14)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        mod=obj.modifiers.new('Edge','BEVEL')
        mod.width=.022
        mod.segments=1
    for k in [-1,0,1]:
        a=Vector((i*.46,k*.46,.06))
        v=Vector((i*.245,k*.245,.93))
        for t,u,r,s,c in [(0,.61,.132,.106,(.43,.16,.055)),(.61,1,.106,0,(.95,.62,.26)),(.24,.29,.14,.14,(.76,.41,.13)),(.305,.35,.14,.139,(.88,.52,.2))]:
            bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r,radius2=s,depth=v.length*(u-t),location=a+v*((t+u)*.5))
            shape(c).rotation_euler=v.to_track_quat('Z','Y').to_euler()
bpy.ops.object.camera_add(location=(2.6,-6,3.95))
cam=scene.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.86
cam.rotation_euler=(Vector((0,0,.47))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(Path(__file__).with_name('spikes.png'))
bpy.ops.render.render(write_still=True)
