"""Build editable Blender 4.2 tool motion in player-local space, then sample it."""
from pathlib import Path
import bpy, math, json
from math import sin,cos,pi
folder=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=32
scene.frame_start=1
scene.frame_end=81
scene.timeline_markers.new('Chop / thrust / draw / drift',frame=1)
scene.timeline_markers.new('Sweep / tug',frame=49)
mat=bpy.data.materials.new('Trail colours')
mat.use_nodes=True
paint=mat.node_tree.nodes.new('ShaderNodeVertexColor')
paint.layer_name='Paint'
shader=mat.node_tree.nodes.get('Principled BSDF')
mat.node_tree.links.new(paint.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.86
def blender(v):return (-v[0],-v[2],v[1])
def add(k,data,x):
    mesh=bpy.data.meshes.new(k+' surface')
    mesh.from_pydata([blender(p) for p in data['p']],[],data['f'])
    layer=mesh.color_attributes.new('Paint','FLOAT_COLOR','CORNER')
    for i,rgb in enumerate(data['c']):
        color=[(n/255)**2.2 for n in rgb]+[1]
        for j in range(3):layer.data[3*i+j].color=color
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(k,mesh)
    scene.collection.objects.link(obj)
    display=bpy.data.objects.new(k+' display',None)
    display.empty_display_size=.075
    display.location.x=x
    scene.collection.objects.link(display)
    obj.parent=display
    obj.rotation_mode='YXZ'
    if 'target' in data:
        obj.shape_key_add(name='Basis')
        shape=obj.shape_key_add(name='Full draw' if k=='bow' else 'Flame')
        for vertex,p in zip(shape.data,data['target']):vertex.co=blender(p)
        for i in range(33):
            t=i/32
            shape.value=t if k=='bow' else .48+.26*sin(6*pi*t)+.16*sin(14*pi*t+.2)+.086*cos(10*pi*t)
            shape.keyframe_insert(data_path='value',frame=1+i)
    def key(i,x,y,z,pitch,yaw,roll):
        obj.location=blender((x,y,z))
        obj.rotation_euler=(pitch,roll,-yaw)
        for path in ('location','rotation_euler'):obj.keyframe_insert(data_path=path,frame=i)
    if k in ('iron','stone'):
        # A short wrist lift, a cutting arc, then the blade trails the hand.
        for heavy,start in enumerate([1,49]):
            w=1 if k=='iron' else 0
            for f,h,v,d,p,a,r in [
                (0,0,0,0,0,0,0),
                (4,.029,.038,-.025,-.235,.095,-.053),
                (7,.021,.051,.003,-.161,.054,-.106),
                (12,-.116,-.011,.143,.815,-.136,.156),
                (15+w,-.151,-.058,.167,1.055,-.14,.256),
                (19+w,-.122,-.066,.122,.954,-.068,.204),
                (26,-.019,-.009,.017,.096,.038,-.042),
                (30,.002,.003,-.002,-.023,.008,-.016),
                (32,0,0,0,0,0,0)]:
                key(start+f,h*(1+.86*heavy),v,d,p*(1+.08*heavy),a*(1+1.46*heavy),r*(1+.85*heavy))
    elif k=='spear':
        for row in [(1,0,0,0,0,0,0),(5,.032,-.024,-.062,.068,.033,-.13),
                    (8,-.018,.021,.045,-.013,.026,-.032),(13,-.173,.126,.482,.008,.077,.216),
                    (16,-.172,.113,.46,.029,.065,.225),(21,-.083,.063,.218,.048,.026,.14),
                    (28,.006,-.003,-.022,-.004,-.005,-.017),(33,0,0,0,0,0,0)]:key(*row)
    elif k=='bow':
        key(1,0,0,0,0,0,0)
        key(17,.042,.036,.041,-.027,.022,-.059)
        key(33,.085,.053,.061,-.036,.055,-.132)
    elif k=='float':
        for j in range(2):
            for i in range(33):
                t=2*pi*i/32
                key(1+48*j+i,0,(-.12+.048*sin(t)) if j else .028*sin(t),0,
                    (.19 if j else .084)*sin(t+.44),0,(.13 if j else .056)*cos(t))
    if obj.animation_data:
        obj.animation_data.action.name=k.title()+' motion'
        for curve in obj.animation_data.action.fcurves:
            for pt in curve.keyframe_points:
                pt.handle_left_type=pt.handle_right_type='AUTO_CLAMPED'
                pt.interpolation='BEZIER'
            curve.update()
raw=json.loads((folder/'tools.json').read_text())
for k,x in zip(['stone','iron','spear','bow','arrow','torch','float'],[-2.55,-1.61,-.79,.61,1.23,1.74,2.33]):
    add(k,raw[k],x)
scene.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Arsenal.blend'))
exec((folder/'bake.py').read_text(),{'__file__':str(folder/'bake.py')})
