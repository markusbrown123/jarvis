import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
print("LOOKS",[i.identifier for i in sc.view_settings.bl_rna.properties['look'].enum_items])
print("VT",[i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items])
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True
s=w.node_tree.nodes.new("ShaderNodeTexSky")
print("SKY",[i.identifier for i in s.bl_rna.properties['sky_type'].enum_items])
print("SKYPROPS",[p.identifier for p in s.bl_rna.properties if p.identifier.startswith(('sun','air','dust','ozone','altitude'))])
cp=bpy.context.preferences.addons["cycles"].preferences
for k in ("METAL",):
    cp.compute_device_type=k; cp.get_devices()
    print(k,[(d.name,d.type,d.use) for d in cp.devices])
print("CYC",[p.identifier for p in sc.cycles.bl_rna.properties if 'denois' in p.identifier])
