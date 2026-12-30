"""Blender studio and web assets. Run from the project root in background mode."""
import sys
from pathlib import Path
from math import sin, cos, exp, pi, tau, sqrt
import bpy
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / 'static'
OUT = ROOT/'.tools'/'proof' if 'study' in sys.argv else STATIC/'atelier'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0
scene.render.engine = 'CYCLES'
scene.cycles.samples = 18
scene.cycles.use_denoising = True
scene.render.resolution_x = 760
scene.render.resolution_y = 1040
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.world = bpy.data.worlds.new('Warm studio')
scene.world.color = (.17, .16, .16)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'

def group(name):
    coll = bpy.data.collections.new(name)
    scene.collection.children.link(coll)
    return coll

def rgb(hexcolor):
    return tuple((v/255)**2.2 for v in bytes.fromhex(hexcolor)) + (1,)

def material(name, shade, rough=.48, metal=0):
    m = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    m.diffuse_color = rgb(shade)
    bs = m.node_tree.nodes.get('Principled BSDF')
    for socket, value in [('Base Color',rgb(shade)), ('Metallic',metal), ('Roughness',rough)]:
        bs.inputs[socket].default_value = value
    return m, bs

def tex(mat, name):
    t = mat.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(str(STATIC/(name+'.webp')),check_existing=True)
    t.location = (-920,260)
    return t

def mapped(name, file, color, rough, cutout=False):
    m,bs = material(name,color,rough)
    photo = tex(m,file)
    mix = m.node_tree.nodes.new('ShaderNodeMixRGB')
    mix.location = (-390,370)
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.inputs[1].default_value = rgb(color)
    m.node_tree.links.new(photo.outputs[0],mix.inputs[2])
    m.node_tree.links.new(mix.outputs[0],bs.inputs[0])
    if name.startswith(('Hair','Lashes')):
        bs.inputs['Specular IOR Level'].default_value = .14
    if cutout:
        m.node_tree.links.new(photo.outputs[1],bs.inputs['Alpha'])
    return m

def xyz(points):
    return np.asarray(points)[:,[0,2,1]] * (.01,-.01,.01)

def web(obj):
    p = np.empty(len(obj.data.vertices)*3, np.float32)
    obj.data.vertices.foreach_get('co',p)
    return p.reshape(-1,3)[:,[0,2,1]] * (100,100,-100)

def mesh(coll, name, points, faces, mat, uv=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(xyz(points).tolist(),[],np.asarray(faces).tolist())
    data.update()
    data.shade_smooth()
    obj = bpy.data.objects.new(name,data)
    coll.objects.link(obj)
    data.materials.append(mat)
    if uv is not None:
        layer = data.uv_layers.new(name='Pattern')
        idx = np.empty(len(data.loops),np.int32)
        data.loops.foreach_get('vertex_index',idx)
        layer.data.foreach_set('uv', np.asarray(uv,np.float32)[idx].ravel())
    return obj

def surface(obj):
    # Recover quads before using the Catmull-Clark limit surface.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.join_triangles(bm,faces=list(bm.faces),angle_face_threshold=.56,
                             angle_shape_threshold=.76,cmp_uvs=True)
    bm.to_mesh(obj.data)
    bm.free()
    bpy.context.view_layer.objects.active = obj
    sub = obj.modifiers.new('Tailored surface','SUBSURF')
    sub.levels = 1
    sub.boundary_smooth = 'PRESERVE_CORNERS'
    bpy.ops.object.modifier_apply(modifier=sub.name)
    obj.data.shade_smooth()

def load(name, body=False):
    src = (STATIC/(name+'.bin')).read_bytes()
    n = int.from_bytes(src[:4],'little')
    coords = np.frombuffer(src,'<i2',3*n,4).reshape(-1,3)*.01
    uv = None if body else np.frombuffer(src,'<i2',2*n,4+n*6).reshape(-1,2)/30000
    faces = np.frombuffer(src,'<u2',offset=4+(6 if body else 10)*n).reshape(-1,3)
    return coords,faces,uv

def triangles(obj):
    obj.data.calc_loop_triangles()
    ids = np.empty(3*len(obj.data.loop_triangles),np.int32)
    obj.data.loop_triangles.foreach_get('vertices',ids)
    assert ids.max()<65536
    return ids.astype('<u2')

def stance(obj):
    # Apply the same weight shift to the dress, the body and the lining.
    p=web(obj)
    x,y,z=p.T.copy()
    hip=ramp(y,15,88)*(1-ramp(y,97,149))
    shoulder=ramp(y,109,142)*(1-ramp(y,150,157))
    p[:,0]+=2.25*hip-.52*shoulder
    p[:,1]+=.061*x*shoulder-.036*x*hip
    p[:,2]+=x*.086*shoulder
    if obj.name.startswith('Portrait'):
        # Blend rotations at the shoulder and elbow. A translation weighted
        # across the forearm would bow the radius and ulna.
        arm=ramp(x,16.7,20.1)*(1-ramp(y,130,144))
        elbow=ramp(-y,-122,-112)
        a=.175
        b=-.18
        u,w=x-18.3,y-141
        X=18.3+cos(a)*u-sin(a)*w
        Y=141+sin(a)*u+cos(a)*w
        jointX=18.3+cos(a)*5.6+sin(a)*24
        jointY=141+sin(a)*5.6-cos(a)*24
        U,W=x-23.9,y-117
        foreX=jointX+cos(b)*U-sin(b)*W
        foreY=jointY+sin(b)*U+cos(b)*W
        front=.242
        p[:,0]+=arm*(X-x+elbow*(foreX-X))
        p[:,1]+=arm*(Y-y+elbow*(foreY-Y+(z-3)*sin(front)+W*(cos(front)-1)))
        p[:,2]+=arm*elbow*((z-3)*(cos(front)-1)-W*sin(front))
        p[:,0]-=ramp(-x,19,24)*(1-ramp(y,85,123))*1.2
    obj.data.vertices.foreach_set('co',xyz(p).astype('f').ravel())
    obj.data.update()

def pack(obj, name, uv=None, extras=None):
    points = web(obj)
    with (OUT/(name+'.bin')).open('wb') as out:
        out.write(len(points).to_bytes(4,'little'))
        out.write(np.rint(points*100).astype('<i2').tobytes())
        if uv is not None:
            out.write(np.rint(np.clip(uv,-1.09,1.09)*30000).astype('<i2').tobytes())
        if extras is not None:
            out.write(np.rint(np.clip(extras,0,1)*255).astype('u1').tobytes())
        out.write(triangles(obj).tobytes())

def ramp(x,lo,hi):
    t=np.clip((x-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)

def shadow(obj):
    # Short-range cosine-weighted visibility, independent of the studio key.
    tree = BVHTree.FromObject(obj,bpy.context.evaluated_depsgraph_get())
    directions = []
    for i in range(12):
        r = sqrt((i+.5)/12)
        directions.append(Vector((r*cos(i*2.39996),r*sin(i*2.39996),sqrt(1-r*r))))
    values = []
    for v in obj.data.vertices:
        n = v.normal
        rot = n.to_track_quat('Z','Y')
        origin = v.co + n*.0006
        occlusion = 0
        for d in directions:
            hit,_,_,dist = tree.ray_cast(origin,rot@d,.07)
            if hit is not None:
                occlusion += (1-dist/.07)
        values.append(1-occlusion/15)
    return np.array(values)

exec((ROOT/'atelier'/'sculpt.py').read_text(encoding='utf-8'))

def portrait(coll,male):
    prefix = 'm-' if male else ''
    label = 'M' if male else 'F'
    mat,bs = material('Complexion '+label, 'c98766',.52)
    bs.inputs['Subsurface Weight'].default_value = .08
    bs.inputs['Subsurface Scale'].default_value = .003
    bs.inputs['Specular IOR Level'].default_value = .28
    sculpt_material(mat,bs)
    pt,f,_=load(prefix+'figure',True)
    x,y,z=pt.T
    # Close the fingers towards the palm and relax the wrists.
    curl = ramp(-y,-84,-70)*ramp(abs(x),19,24)
    pt[:,0] -= np.sign(x)*(3.1*curl**1.55)
    pt[:,2] += curl*(1.2-.28*(z-7))
    arm = ramp(abs(x),18,24)*(1-ramp(y,85,123))
    pt[:,2] += arm*(1.4+2.8*np.sign(x))
    # Pronate the palms, letting thumbs face forward and easing the elbows.
    pivot=33 if male else 27.5
    angle=ramp(-y,-102,-82)*ramp(abs(x),18,22)*.72
    dx=abs(x)-pivot
    dz=z-8-arm*(1.4+2.8*np.sign(x))
    pt[:,0]=np.sign(x)*(pivot+dx*np.cos(angle)+dz*np.sin(angle))
    pt[:,2]+=dz*(np.cos(angle)-1)-dx*np.sin(angle)
    if not male:
        pt[:,0]+=arm*np.sign(x)*.97
        pt[:,0]+=.9*ramp(y,17,69)*(1-ramp(y,80,133))
        pt[:,2]+=3.4*np.sign(x)*(1-ramp(y,8,74))
        # Space for the lining, especially near the underarm.
        inset=(1-ramp(abs(x),14,17))*(1-ramp(y,133,140))*ramp(y,119,123)
        pt[:,2]=5+(z-5)*(1-.17*inset)
        pt[:,0]*=1-.055*inset
        lower=(1-ramp(abs(x),19,22))*ramp(y,52,74)*(1-ramp(y,76,79))
        pt[:,0]*=1-.14*lower
        pt[:,2]=5+(z-5)*(1-.30*lower)
    else:
        inset=ramp(abs(x),18.5,20)*ramp(y,125,130)*(1-ramp(y,141,146))
        axis=20.5+(140-y)*.17
        pt[:,0]=np.sign(x)*(axis+(abs(x)-axis)*(1-.21*inset))
        pt[:,2]=1.4+(z-1.4)*(1-.18*inset)
    keep=(pt[f,1].mean(1)>(0 if male else 13))&(pt[f,1].min(1)<155.8)
    used,indices=np.unique(f[keep],return_inverse=True)
    body=mesh(coll,'Portrait · '+label,pt[used],indices.reshape(-1,3),mat)
    surface(body)
    if not male:
        stance(body)
    raw,p=fit_head(body,male,coll,mat)
    tint=complexion(body,raw,male)
    data=body.data
    attr=data.color_attributes.new(name='Complexion',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',tint.astype('f').ravel())
    # Keep the quad sculpt in Blender. Collapse flat patches only on a web copy.
    preview=bpy.data.objects.new('Web copy',body.data.copy())
    coll.objects.link(preview)
    preview.shape_key_clear()
    dec=preview.modifiers.new('Screen density','DECIMATE')
    dec.ratio=.61
    bpy.context.view_layer.update()
    evaluated=preview.evaluated_get(bpy.context.evaluated_depsgraph_get())
    count=len(evaluated.data.vertices)
    tones=np.empty((count,4),np.float32)
    evaluated.data.color_attributes['Complexion'].data.foreach_get('color',tones.ravel())
    pack(evaluated,prefix+'figure',np.zeros((count,2)),tones)
    bpy.data.objects.remove(preview,do_unlink=True)
    groom(coll,body,p,male,prefix)
    print(label,'skin vertices',len(data.vertices),flush=True)

def aim(obj, pos, target):
    obj.location=pos
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def lighting():
    coll=group('01 · Cyclorama and light rig')
    for name,pos,watts,width,height,color in [
        ('Key • silk bank',(-2.2,-2.8,3.35),345,2.1,2.7,(1,.88,.78)),
        ('Fill • bounce',(2.1,-2.3,1.95),135,2.2,2.8,(.78,.88,1)),
        ('Edge • strip',(1.46,1.18,2.21),235,.44,2.25,(1,.88,.8)),
        ('Hair • overhead',(-.5,.72,3.62),140,1.65,.95,(.85,.9,1))]:
        light=bpy.data.lights.new(name,'AREA')
        light.shape='RECTANGLE'
        light.energy=watts*.52
        light.size=width
        light.size_y=height
        light.color=color
        lamp=bpy.data.objects.new(name,light)
        coll.objects.link(lamp)
        aim(lamp,pos,(0,0,1.12))
    path=[(450,0),(-115,0)]+[(-115-95*sin(t),95-95*cos(t)) for t in np.linspace(.04,pi/2,32)]+[(-210,600)]
    mesh(coll,'Seamless cove',[(x,y,z) for z,y in path for x in [-520,520]],
         [(i,i+1,i+3,i+2) for i in range(0,len(path)*2-2,2)],material('Bone','d5cec6',.86)[0])
    camera=bpy.data.cameras.new('Portrait lens')
    camera.lens=78
    camera.sensor_fit='VERTICAL'
    scene.camera=bpy.data.objects.new('Catalogue camera',camera)
    coll.objects.link(scene.camera)
    aim(scene.camera,(.68,-6.42,1.24),(0,0,.92))

lighting()
woman=group('02 · Anika')
man=group('03 · Arjun')
portrait(woman,False)
portrait(man,True)
if 'study' in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'.tools'/'study.blend'),compress=True)
else:
    exec((ROOT/'atelier'/'wardrobe.py').read_text(encoding='utf-8'))
