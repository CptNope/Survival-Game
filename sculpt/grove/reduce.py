"""Blender 4.2. Simplify the TRELLIS surfaces before painting and skinning."""
import bpy, bmesh, json, sys
from pathlib import Path
folder=Path(__file__).resolve().parent
for name,budget in [('pine',908),('oak',958),('deadwood',694),('rock',228),('berry',456)]:
    if '--' in sys.argv and name not in sys.argv[sys.argv.index('--')+1:]:continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source=name
    bpy.ops.wm.obj_import(filepath=str(folder/(source+'-surface.obj')),forward_axis='NEGATIVE_Z',up_axis='Y')
    obj=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    remaining=set(bm.verts)
    keep=set()
    while remaining:
        pending=[remaining.pop()]
        group=set(pending)
        while pending:
            v=pending.pop()
            for edge in v.link_edges:
                other=edge.other_vert(v)
                if other in remaining:
                    remaining.remove(other)
                    group.add(other)
                    pending.append(other)
        if len(group)>max(32,len(bm.verts)*.003):
            keep.update(group)
    assert keep, name
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in keep],context='VERTS')
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bmesh.ops.triangulate(bm,faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.vertices_smooth(factor=.65, repeat=2)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod=obj.modifiers.new('Game mesh','DECIMATE')
    mod.ratio=budget/len(obj.data.polygons)
    mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    coords=[[v.co.x,v.co.z,-v.co.y] for v in obj.data.vertices]
    faces=[list(f.vertices) for f in obj.data.loop_triangles]
    print(name,len(coords),len(faces))
    (folder/(name+'-low.json')).write_text(json.dumps([coords,faces]))
