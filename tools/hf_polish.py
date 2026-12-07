"""Polish a Higgsfield/Hunyuan GLB in Blender: weld, clean, orient, real-world scale, ground, save .blend, export hi + web GLB, render previews.

blender -b --python tools/hf_polish.py -- SRC.glb OUTDIR NAME LENGTH_M [rot_z_deg] [web_tris] [mode]
mode: car (default; length along Y, front -Y = glTF +Z) | prop (LENGTH_M is the tallest dimension, stands on Z=0) | flat
"""
import bpy, bmesh, sys, math, mathutils, os

a = sys.argv[sys.argv.index('--') + 1:]
src, outdir, name, length = a[0], a[1], a[2], float(a[3])
rot = float(a[4]) if len(a) > 4 else 0.0
web_tris = int(a[5]) if len(a) > 5 else 80000
mode = a[6] if len(a) > 6 else 'car'
os.makedirs(outdir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
meshes = [o for o in sc.objects if o.type == 'MESH']
for o in sc.objects:
    o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.name = name
obj.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(sc.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o)

bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=1e-5)
bpy.ops.mesh.delete_loose()
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth()

if rot:
    obj.rotation_euler.z = math.radians(rot)
    bpy.ops.object.transform_apply(rotation=True)


def bounds(o):
    pts = [o.matrix_world @ mathutils.Vector(v) for v in o.bound_box]
    return (mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))


lo, hi = bounds(obj)
d = hi - lo
ref = d.y if mode == 'car' else (d.z if mode == 'prop' else max(d.x, d.z))
s = length / ref
obj.scale = (s, s, s)
bpy.ops.object.transform_apply(scale=True)
lo, hi = bounds(obj)
obj.location = (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)
bpy.ops.object.transform_apply(location=True)
lo, hi = bounds(obj)
obj.data.calc_loop_triangles()
tris = len(obj.data.loop_triangles)
dims = hi - lo
print(f'POLISHED {name} tris={tris} dims_m=({dims.x:.3f},{dims.y:.3f},{dims.z:.3f})')

for m in obj.data.materials:
    m.name = f'{name}_mat'

metal = float(os.environ.get('HF_METAL', '1'))
if metal != 1:
    import numpy as np
    for img in bpy.data.images:
        if 'metallic' in img.name:
            px = np.empty(len(img.pixels), dtype=np.float32)
            img.pixels.foreach_get(px)
            px = px.reshape(-1, 4)
            px[:, 2] *= metal
            img.pixels.foreach_set(px.ravel())
            img.update()
            img.pack()
            print('METAL scaled', img.name, metal)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outdir, f'{name}.blend'))
hi_path = os.path.join(outdir, f'{name}_hi.glb')
bpy.ops.export_scene.gltf(filepath=hi_path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)

# web variant: decimate + 2048 textures
if web_tris and tris > web_tris:
    mod = obj.modifiers.new('dec', 'DECIMATE')
    mod.ratio = web_tris / tris
    bpy.ops.object.modifier_apply(modifier='dec')
for img in bpy.data.images:
    if img.size[0] > 2048:
        img.scale(2048, 2048)
web_path = os.path.join(outdir, f'{name}_web.glb')
bpy.ops.export_scene.gltf(filepath=web_path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
obj.data.calc_loop_triangles()
print(f'WEB tris={len(obj.data.loop_triangles)}')
print('DONE', name)
