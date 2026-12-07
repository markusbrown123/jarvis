"""Render preview stills of a polished .blend.

blender -b --python tools/hf_preview.py -- OUTDIR NAME [mode]
"""
import bpy, sys, os, mathutils

a = sys.argv[sys.argv.index('--') + 1:]
outdir, name = a[0], a[1]
mode = a[2] if len(a) > 2 else 'car'


def bounds(o):
    pts = [o.matrix_world @ mathutils.Vector(v) for v in o.bound_box]
    return (mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))


bpy.ops.wm.open_mainfile(filepath=os.path.join(outdir, f'{name}.blend'))
sc = bpy.context.scene
obj = [o for o in sc.objects if o.type == 'MESH'][0]
lo, hi = bounds(obj)
c = (lo + hi) / 2
r = (hi - lo).length
sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'
    pr.get_devices()
    for dv in pr.devices:
        dv.use = True
    sc.cycles.device = 'GPU'
except Exception as e:
    print('GPU off', e)
sc.cycles.samples = 48
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = (int(os.environ['PV_W']), int(os.environ['PV_W']) * 9 // 16) if 'PV_W' in os.environ else (3840, 2160)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.55, 0.57, 0.6, 1); bg.inputs[1].default_value = 0.45
bpy.ops.mesh.primitive_plane_add(size=r * 6, location=(c.x, c.y, 0))
fl = bpy.context.object
fm = bpy.data.materials.new('floor'); fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.32, 0.32, 0.34, 1)
fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
fl.data.materials.append(fm)
for loc, e in [((r, -r, r * 1.2), 350), ((-r, r * 0.6, r), 180)]:
    L = bpy.data.lights.new('l', 'AREA'); L.energy = e * r * (1 if mode == 'car' else r / 6); L.size = r
    lo_ = bpy.data.objects.new('l', L); sc.collection.objects.link(lo_)
    lo_.location = c + mathutils.Vector(loc)
    lo_.rotation_euler = (c - lo_.location).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 55
views = {'front34': (-0.75, -1, 0.3), 'side': (1, 0, 0.12), 'rear34': (0.75, 1, 0.3), 'front': (0, -1, 0.12)} if mode == 'car' else \
        {'front': (0, -1, 0.12), 'side': (1, 0, 0.12), 'front34': (-0.7, -1, 0.3)}
d_ = hi - lo
fit = 1.18 * max(d_.z * 36 / 20.25, max(d_.x, d_.y) * 1.45) * 55 / 36
for vn, dv in views.items():
    dv = mathutils.Vector(dv).normalized()
    cam.location = c + dv * (r * 1.55 if mode == 'car' else fit)
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(outdir, f'{name}_{vn}.png')
    bpy.ops.render.render(write_still=True)
print('PREVIEW', name)
