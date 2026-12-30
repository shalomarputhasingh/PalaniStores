"""Generate clay proof renders from the saved, packed Blender file."""
import bpy
from pathlib import Path
from math import cos, sin, radians
from mathutils import Vector

scene=bpy.context.scene
scene.render.resolution_x=1360
scene.render.resolution_y=540
scene.render.resolution_percentage=100
scene.cycles.samples=12
scene.cycles.use_denoising=True
camera=scene.camera
camera.data.type='ORTHO'
camera.data.ortho_scale=.344
camera.data.sensor_fit='VERTICAL'
camera.location=(0,-3.25,1.676)
camera.rotation_euler=(Vector((0,0,1.668))-camera.location).to_track_quat('-Z','Y').to_euler()
mat=bpy.data.materials.new('Clay · neutral')
mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.26,.218,.18,1)
mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.67
mat.roughness=.72
scene.world.color=(.047,.045,.042)
for obj in scene.objects:
    if obj.type=='LIGHT':
        obj.data.energy*=.76
        if 'Fill' in obj.name:
            obj.data.energy*=.24
        if 'Key' in obj.name:
            obj.data.size=.95
            obj.data.size_y=1.4
for n,sex in [(2,'Anika'),(3,'Arjun')]:
    for collection in scene.collection.children:
        collection.hide_viewport=collection.hide_render=not collection.name.startswith('01')
    display=bpy.data.collections.new('Views '+sex)
    scene.collection.children.link(display)
    parts=[o for c in scene.collection.children if c.name.startswith(f'0{n}') for o in c.objects if o.type=='MESH' and not o.name.startswith(('Jeans','Tee','Shoe','Ankle'))]
    for angle,offset in [(0,-.259),(36,0),(86,.259)]:
        root=bpy.data.objects.new('Turntable',None)
        display.objects.link(root)
        root.location=(offset,0,0)
        root.rotation_euler.z=radians(angle)
        for part in parts:
            ob=part.copy()
            display.objects.link(ob)
            ob.parent=root
            ob.location.y+=.045
            ob.hide_render=False
    scene.view_layers[0].material_override=mat
    scene.render.filepath=str(Path(bpy.data.filepath).with_name(sex+'-clay.png'))
    bpy.ops.render.render(write_still=True)
    display.hide_render=True
