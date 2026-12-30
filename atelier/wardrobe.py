"""Cut panels in centimetres, preserving the skirt grid used by the web solver."""

from math import atan2, tanh

def panel(coll, name, material, cols, rows, pattern, reverse=False):
    points, uv, faces = [], [], []
    for j in range(rows+1):
        for i in range(cols+1):
            u,v=i/cols,j/rows
            points.append(pattern(u,v))
            uv.append((u,1-v))
            if i<cols and j<rows:
                k=j*(cols+1)+i
                face=(k,k+cols+1,k+cols+2,k+1)
                faces.append(face[::-1] if reverse else face)
    result=mesh(coll,name,points,faces,material,uv)
    stance(result)
    return result,uv

def profile(rows,h):
    # Cubic Hermite cross sections, with tangents shared across panels.
    for i in range(1,len(rows)):
        if rows[i][0]>=h:
            break
    a,b=rows[i-1],rows[i]
    p,q=rows[max(0,i-2)],rows[min(len(rows)-1,i+1)]
    d=b[0]-a[0]
    t=max(0,min(1,(h-a[0])/d))
    return tuple(a[k]+(b[k]-a[k])*t*t*(3-2*t)+d*t*(1-t)*(
        (1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(q[k]-a[k])/(q[0]-a[0])) for k in range(1,len(a)))

def merge(items, name):
    points,uv,tri=[],[],[]
    for obj,coords in items:
        tri.extend(triangles(obj).astype(int)+len(points))
        points.extend(web(obj))
        uv.extend(coords)
    assert max(tri)<65536
    with (OUT/(name+'.bin')).open('wb') as file:
        file.write(len(points).to_bytes(4,'little'))
        file.write(np.rint(np.asarray(points)*100).astype('<i2').tobytes())
        file.write(np.rint(np.asarray(uv)*30000).astype('<i2').tobytes())
        file.write(np.asarray(tri,'<u2').tobytes())

def fabric(name,color,rough,mapped_file=None):
    m,bs=material(name,color,rough)
    bs.inputs['Sheen Weight'].default_value=.09
    bs.inputs['Specular IOR Level'].default_value=.29
    bs.inputs['Anisotropic'].default_value=.34 if rough<.45 else .06
    bs.inputs['Coat Weight'].default_value= .022 if rough<.45 else 0
    nod=m.node_tree.nodes
    links=m.node_tree.links
    if mapped_file:
        t=tex(m,mapped_file)
        mapping=nod.new('ShaderNodeVectorMath')
        mapping.operation='MULTIPLY'
        mapping.inputs[1].default_value=(3,2,1)
        coord=nod.new('ShaderNodeTexCoord')
        coord.location=(-1450,200)
        mapping.location=(-1220,200)
        links.new(coord.outputs['UV'],mapping.inputs[0])
        links.new(mapping.outputs[0],t.inputs[0])
        links.new(t.outputs[0],bs.inputs[0])
    noise=nod.new('ShaderNodeTexNoise')
    noise.location=(-780,-380)
    noise.inputs['Scale'].default_value=430
    noise.inputs['Detail'].default_value=2
    bump=nod.new('ShaderNodeBump')
    bump.location=(-360,-220)
    bump.inputs['Strength'].default_value=.21
    bump.inputs['Distance'].default_value=.00048
    links.new(noise.outputs[0],bump.inputs['Height'])
    links.new(bump.outputs[0],bs.inputs['Normal'])
    return m

def shoe(coll,side):
    leather=material('Black calfskin','201b20',.32)[0]
    def last(u,v):
        a=tau*u
        x,depth,z=profile([(0,5.09,13.2,9.1),(2,5.54,13.24,9.1),(4,5.4,12.87,9.1),
                           (7,4.99,9.05,6.3),(11,4.72,6.02,3.6),(16,4.81,5.88,3.0),
                           (20,4.33,5.11,3.6)],20*(1-v))
        return side*(9.75+1.02*cos(a))+x*sin(a),20*(1-v),z+depth*cos(a)+side*3.4
    return panel(coll,'Ankle boot',leather,48,28,last)

merge([shoe(woman,s) for s in [-1,1]],'shoes')
colors=['77132b','eea2ae','201d24','fff7dc','bd1634','7892ac','00644b','b488d4','fffaf6']
names=['Garnet','Petal','Noir','Meadow','Scarlet','Indigo','Jade','Iris','Pearl']
dresses=[]
def make_dress(n):
    name=names[n]
    coll=group(str(10+n)+' · '+name)
    dresses.append(coll)
    satin=n in (0,2,6,7)
    cloth=fabric(name,colors[n],.414 if satin else .62,{3:'floral',5:'denim',8:'eyelet'}.get(n))
    upper=[]
    def cut(name,cols,rows,pattern,reverse=False):
        upper.append(panel(coll,name,cloth,cols,rows,pattern,reverse))
    neck=n in (0,1,5)
    sleeved=n in (4,8)
    def bodice(u,v):
        a=tau*(u-.5)
        s,c=sin(a),cos(a)
        front=max(c,0)
        side=abs(s)
        top=[154.1,153.1,137+4.6*side**1.5,138.2+3.6*side,142-6.8*front**4,
             153.6-10*front**7,144+2*side-3.8*front**3,139.2+2*side-2.5*front**8,139.8][n]
        if not neck:
            top-=max(-c,0)**3*(6 if n==2 else 2.2)
        h=110+(top-110)*(1-v)
        rx,rz,mid=profile([(110,14.91,10.67,6.0),(116,14.8,10.68,6.25),(121,15.45,11.8,5.85),
                         (128,16.6,13.6,4.8),(133,17.28,13.17,4.92),(138,17.74,12.25,4.02),
                         (143,17.32,11.17,3.04),(148,14.85,9.6,2.8),(154.2,7.29,7.03,2.87)],h)
        if n==5 and h>140:
            rx+=1.36*sin((h-140)/14*pi)
        if neck and h>139:
            rx-=sin((h-139)/15*pi)*(2.7 if n==1 else 0)
        q=sin(pi*v)
        # Folds converge on the side seam under tension. Keep the cut edge rolled.
        fold=.14*sin(7*a+12*v)*q
        if n in (0,2,6):
            gather=1.14*front**2*exp(-v*4.9)
            phase=v*35+3.6*s*s+1.1*s
            fold+=gather*(1.1+sin(phase)+.25*sin(2*phase))
            fold+=.48*q*sin(23*v+4*s-3*c)*(.5+.5*c*c)
        if n==1:
            fold+=.51*(.5+.5*q)*sin(36*a+.2*sin(16*v+3*a))
        if n in (3,7):
            fold+=.6*sin(39*v+5*s-3*c*c)*(q**.48)
        if n==4:
            fold+=.46*sin(22*v-7*s)*front*q
        fold+=.26*exp(-(v/.018)**2)
        return (rx+fold)*s,h,mid+(rz+fold)*c*(1+.21*s*s)
    cut('Bias-cut bodice',144,52,bodice)
    if n in (1,5):
        def collar(u,v):
            if n==5:
                a=.07+(tau-.14)*u
                leaf=exp(-((abs(sin(a))-.51)/.26)**2)*max(0,cos(a))
                return (7.6+5.3*v)*sin(a),154.63-v*(6.2+6.9*leaf+6.14*max(0,cos(a))**7),2.87+(7.5+v*(3.2+2*leaf))*cos(a)
            a=tau*u
            return (7.52+v*1.05)*sin(a),154.8-3.4*v,2.7+(7.46+v*.94)*cos(a)
        cut('Standing collar',88,10,collar)
    if not neck:
        for sign in [-1,1]:
            width={2:.92,3:1.27,7:1.02,8:5.3,4:10.7,6:7.45}.get(n,7.3)
            def shoulder(u,v):
                x=u-.5
                h,z=profile([(0,134.5,12.1),(.17,140.6,14.12),(.32,148.3,9.65),(.47,151.50,2.4),
                             (.6,150.2,-3.49),(.8,143,-7.64),(1,132,-4.24)],v)
                center=10.4 if n==4 else 9.45
                return sign*(center+1.05*sin(pi*v)+x*width),h-x*width*.27*sin(pi*v),z-x*width*.42*cos(pi*v)
            cut('Bound shoulder strap',10,52,shoulder,sign==1)
            if sleeved:
                def sleeve(u,v):
                    a=tau*u
                    bell=(6.25+(5.2*v**1.6 if n==4 else 4.62*sin(pi*v)**.64))*min(1,.42+v*3.92)
                    r=bell+(.51+v*.44)*cos(12*a+.5*v)*sin(pi*v*.85)
                    return (sign*(16+6*v)+r*sin(a),150.3-21.4*v+1.15*cos(a)-2.7*sign*sin(a)*(1-v)+1.1*sin(a*8)*v**4,
                            2.14+r*1.14*cos(a))
                cut('Flutter sleeve' if n==4 else 'Puffed sleeve',72,24,sleeve)
    if n in (0,1,3,4,5,6,8):
        def belt(u,v):
            a=u*tau
            r=.13*sin(v*6)+.095*cos(4*pi*v)
            return (15.58+r)*sin(a),112.96-4.59*v,6+(11.57+r)*cos(a)
        cut('Waist facing',96,10,belt)
    if n==4:
        def crossover(u,v):
            a=.58-v*1.45+.105*(u-.5)
            x,h,z=bodice(.5+a/tau,.02+.93*v)
            return x,h,z+.36+.29*sin(pi*u)
        cut('Folded wrap edge',8,64,crossover)
    merge(upper,'bodice-'+str(n+10))
    hem=[31,42,9,39,46,54,2.8,64,47][n]
    radius=[27,43,34,43,41,34,44,22.5,40][n]
    folds=[10,36,12,18,13,8,13,9,23][n]
    loose=n in (1,3,4,5,8)
    def skirt(u,v):
        a=tau*u
        s,c=sin(a),cos(a)
        phase=folds*a+.56*sin(3*a+3*v)+.24*sin(6*a-5*v)+.55*v
        if n==1:
            phase=folds*a+.2*sin(3*a+3*v)
        ripple=cos(phase)+.24*cos(2*phase+.7)
        scallop=[8.5*s,1.25*ripple,1.1*ripple,.68*ripple,4.4*cos(a+.7),
                 .66*ripple,.86*ripple,1.6*s,.93*ripple][n]
        h=111+(hem-111)*v+v**4*scallop
        # The hip and front panels follow different paths down to the train.
        flare=max(0,min(1,(97-h)/(97-hem)))
        rx,rz,mid=profile([(hem,radius,radius*.81,4),(73,24 if loose else 21.6,18 if loose else 15.77,4),
                          (87,21.4,14.91,2.88),(96,19.3,13.32,2.78),(104,16.5,11.9,5.1),
                          (111,15.06,10.91,6)],h)
        extra=(5.3 if loose else .45)*sin(pi*flare)
        fold=(.12+flare**.72*(1.87 if n==1 else 2.69))*ripple
        fold+=.44*sin(7*a+2*v)*sin(v*pi)
        if n in (0,6,7):
            tension=(1-flare)**2 if n!=7 else sin(pi*v)**.72
            fold+=.58*tension*sin(.94*h+6*s-2*c+1.8*sin(h*.18))*abs(sin(a+.81))
        if n==3:
            fold+=.68*sin(a*32)*(sin(3*v*pi)**2)+.46*exp(-((v-.4)/.015)**2)+.49*exp(-((v-.71)/.014)**2)
        if n==6:
            fold+=v**5*(4.9+3.1*ripple)*(.5-.5*c)
        fold+=.23*exp(-((1-v)/.014)**2)
        return s*(rx+fold+extra),h,mid+c*(rz+fold+extra*.8)
    obj,uv=panel(coll,'Skirt · '+name,cloth,144,48,skirt)
    pin=obj.vertex_groups.new(name='Waistband')
    pin.add(list(range(145*2)),1,'REPLACE')
    # Keep the design mesh and UV order intact for web export and optional Blender simulation.
    obj['product']=n+10
    obj['solver_grid']='144 x 48'
    pack(obj,'skirt-'+str(n+10),uv)
    # Weld cylindrical UV splits for clean shading in the offline render.
    for o,_ in upper+[(obj,uv)]:
        bm=bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00001)
        bm.to_mesh(o.data)
        bm.free()
    for o,_ in upper:
        thick=o.modifiers.new('Turned edge','SOLIDIFY')
        thick.thickness=.0014
        thick.offset=0
    coll.hide_render=coll.hide_viewport=n!=0

for n in range(9):
    make_dress(n)

def casual(key,mat):
    p,f,uv=load('m-'+key)
    if key in ('tee','jeans'):
        obj=mesh(man,key.title(),p,f,mat,uv)
        surface(obj)
        if key=='jeans':
            surface(obj)
        p=web(obj)
        idx=np.empty(len(obj.data.loops),np.int32)
        obj.data.loops.foreach_get('vertex_index',idx)
        texels=np.empty(2*len(idx),np.float32)
        obj.data.uv_layers.active.data.foreach_get('uv',texels)
        uv=np.zeros((len(p),2))
        uv[idx]=texels.reshape(-1,2)
        x,y,z=p.T
        if key=='jeans':
            # Stacked denim behind the knee and over the shoe tongue.
            a=np.arctan2(x-np.sign(x)*11,z-2)
            cuff=np.exp(-((y-16)/7.9)**2)
            knee=np.exp(-((y-46)/6.7)**2)
            depth=(.51*cuff+.34*knee)*np.sin(1.53*y+2*np.cos(a+.051*y)+np.sin(.7*y+3*a))
            p[:,0]+=depth*np.sin(a)
            p[:,2]+=depth*np.cos(a)
        else:
            a=np.arctan2(x,z-2)
            side=np.exp(-((y-104-4*np.sin(a))/10)**2)
            pinch=np.sin(1.42*y+3*np.sin(2*a)+np.cos(.43*y+4*a))
            p[:,0]+=.39*side*pinch*np.sin(a)
            p[:,2]+=.52*side*pinch*np.cos(a)
        obj.data.vertices.foreach_set('co',xyz(p).astype('f').ravel())
        pack(obj,'m-'+key,uv)
        if key=='tee':
            drop=5.2*np.maximum(0,1-abs(x)/6.7)*ramp(y,137,148)*ramp(z,3,6.5)
            p[:,1]-=drop
            p[:,2]+=.39*drop
            obj.data.vertices.foreach_set('co',xyz(p).astype('f').ravel())
    else:
        obj=mesh(man,key.title(),p,f,mat,uv)
    return obj

casual('tee',fabric('Merlot jersey','722b42',.63))
casual('jeans',mapped('Faded denim','m-jeans','627799',.75))
casual('shoe',mapped('Canvas','m-shoe','75839f',.58))
# Relaxed posture for the Blender catalogue camera. The web version poses
# the menswear at runtime so the same clothes work with multiple outfits.
for part in man.objects:
    p=web(part)
    x,y,z=p.T.copy()
    hip=ramp(y,8,82)*(1-ramp(y,99,154))
    arm=ramp(abs(x),21,28)*(1-ramp(y,76,119))
    p[:,0]+=2.15*hip-3.8*arm*np.sign(x)
    p[:,1]-=.04*x*ramp(y,100,145)
    p[:,2]+=3.9*np.sign(x)*(1-ramp(y,8,80))+arm*(2.4+1.1*np.sign(x))
    delta=xyz(p-web(part))
    if part.data.shape_keys:
        for key in part.data.shape_keys.key_blocks:
            points=np.empty((len(key.data),3),'f')
            key.data.foreach_get('co',points.ravel())
            key.data.foreach_set('co',(points+delta).astype('f').ravel())
    part.data.vertices.foreach_set('co',xyz(p).astype('f').ravel())
    part.data.update()
# Sculpt the high-resolution relief only after all joins and posing are final.
import runpy
refine=runpy.run_path(str(ROOT/'atelier'/'multires.py'))['refine']
for c in (woman,man):
    refine(next(o for o in c.objects if o.name.startswith('Portrait')))
man.hide_viewport=man.hide_render=True
bpy.context.view_layer.objects.active=next(o for o in woman.objects if o.name.startswith('Portrait'))
bpy.ops.file.pack_all()
for image in bpy.data.images:
    if image.packed_file:
        image.filepath='//../static/'+Path(image.filepath).name
scene.render.filepath='//renders/'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
        area.spaces.active.shading.color_type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'atelier'/'Palani.blend'),compress=True)
for arg in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []):
    n=int(arg)
    man.hide_render=man.hide_viewport=n!=55
    woman.hide_render=woman.hide_viewport=n==55
    for k,collection in enumerate(dresses):
        collection.hide_render=collection.hide_viewport=k+10!=n
    scene.render.filepath=str(ROOT/'atelier'/('Preview-'+arg+'.png'))
    bpy.ops.render.render(write_still=True)
