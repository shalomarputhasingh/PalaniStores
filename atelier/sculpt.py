"""Local-space sculpt strokes. Dimensions and brush radii are in centimetres."""
import numpy as np
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def falloff(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)

def dab(x,y,cx,cy,rx,ry):
    return np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)

def stroke(x,y,path,radius):
    # Project onto the nearest brush segment. Vary pressure at both ends.
    field=np.zeros_like(x)
    for (u,v,a),(s,t,b) in zip(path,path[1:]):
        dx,dy=s-u,t-v
        f=np.clip(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy),0,1)
        field=np.maximum(field,(a+f*(b-a))*dab(x,y,u+f*dx,v+f*dy,radius,radius))
    return field

def sculpt_head(p,male):
    x,y,z=p.T
    a=np.abs(x)
    plane=falloff((z-7)/5)*falloff((y-154)/2)
    side=np.sign(x)
    move=np.zeros_like(p)
    X,Y,Z=move.T
    def mound(cx,cy,rx,ry):
        return dab(a,y,cx,cy,rx,ry)
    def ridge(path,r):
        return stroke(a,y,path,r)

    # Primary volumes. Keep the eyelid margins and the orbit registration.
    orbit=falloff((np.hypot((a-3.28)/1.88,(y-168.1)/.83)-.75)/.53)
    Z+= (.29 if male else .36)*mound(4.53,165.91,1.76,1.12)
    Z-= (.32 if male else .21)*mound(5.29,162.86,1.35,1.75)
    Z-= .18*mound(6.32,169.46,1.18,1.5)
    Z+= (.44 if male else .26)*mound(3.18,169.74,2.6,.71)
    Z+= .17*mound(.46,169.66,1,1.16)
    Z-= .19*mound(2.96,168.4,2.12,1.03)
    X+= side*((.48 if male else -.23)*mound(5.1,160.13,2.5,2.78)+.18*mound(5,165.88,1.6,1.7))
    Z+= (.55 if male else .28)*mound(.24,157.55,1.81,1.02)
    Z-= .14*mound(.13,158.53,1.61,.28)
    # Tear trough, upper lid fold and orbital fat pads.
    Z*=orbit
    Z-=.075*ridge([(1.72,167.79,0),(2.32,167.12,.88),(3.51,166.8,.54),(4.68,166.98,0)],.126)
    Z+=.065*mound(3.36,167.33,1.42,.28)
    Z-=.087*ridge([(1.64,168.54,0),(2.7,168.99,.69),(3.82,169.04,.96),(5.24,168.57,0)],.093)
    Z+=.071*mound(3.45,168.82,1.6,.16)
    # Nasal root, dorsal plane and the alar / facial groove.
    Z+= (.41 if male else .16)*mound(0,165.98,.69,1.66)
    Z+= .28*mound(.16,164.07,.8,.58)
    X+=side*(.17 if male else -.25)*mound(1.38,164.1,1,1.28)
    Z+= .16*mound(1.29,163.6,.49,.43)
    Z-=.138*ridge([(.83,162.84,0),(1.54,163.05,.82),(1.89,163.68,1),(1.54,164.42,0)],.15)
    Z-= .17*mound(.99,163.03,.43,.17)
    # The nasolabial fold and the roll of the mouth continue into the cheeks.
    mouth=160.02 if male else 160.55
    line=mouth-.15*mound(.1,mouth,1.03,2)+.13*(a/2.8)**2
    Y+=(.38 if male else .29)*mound(2.55,mouth,1.08,1.32)
    X+=side*.17*mound(2.32,mouth,1.16,1.1)
    Z-=.14*mound(2.61,mouth,.38,.28)
    Z+=.17*mound(.5,line+.48,1.54,.31)+.21*mound(0,line-.45,1.38,.32)
    Z-=.078*mound(.05,line+.81,.22,.66)
    Z+=.084*mound(.31,line+.79,.17,.76)
    Z-=.102*ridge([(1.78,163.35,0),(2.13,162.9,.78),(2.85,mouth+.64,1),(3.12,mouth-.55,0)],.155)
    Z+=.124*mound(3.39,mouth+1.8,.78,1.09)
    # Left / right variation in brow, nasal septum and one smile corner.
    Y+=.127*dab(x,y,3.8,170.13,2.13,.8)+.105*dab(x,y,-2.16,mouth,1.44,.92)
    X+=.087*dab(x,y,0,164.16,1.32,1.5)
    return move*plane[:,None]

def body_detail(p,male):
    x,y,z=p.T
    a=np.abs(x)
    offset=np.zeros_like(p)
    dx,dy,dz=offset.T
    # Sternocleidomastoid, clavicles and the hollow above the sternum.
    front=falloff((z-3)/5)
    dz+=front*(.26*stroke(a,y,[(1,147,0),(3,150,1),(5.4,157,.88),(6.5,161,0)],.67)
              -.28*dab(a,y,0,148,1.38,1.22)
              +.29*stroke(a,y,[(.63,147,0),(4.37,147.8,1),(10,148.18,.85),(16,146.64,0)],.49))
    # Radial wrist tendon, deltoid insertion, and a softer transition at the elbow.
    line=(31.1 if male else 26.2)-.174*(y-101)
    band=falloff((a-18)/3)*falloff((131-y)/5)
    dz+=band*(.26*dab(a,y,line,108,2.04,6.33)-.21*dab(a,y,line,116.5,3.18,1.06)
             +.105*dab(a,y,line+.77,96,.46,6.5))
    dx+=np.sign(x)*band*(.29*dab(a,y,line+3,111,2.17,4.9)-.18*dab(a,y,line+2.39,95,1.93,3.75))
    return offset

def trim(obj,height,above):
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        plane_co=(0,0,height*.01),plane_no=(0,0,1),dist=.000001,
        clear_outer=above,clear_inner=not above)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

def fit_head(body,male,coll,mat):
    # CC0 Blender Human Base Meshes 1.1, GEO-head_sculpting_realistic.
    # Keep its facial loops rather than remeshing over the tear ducts and lips.
    cage=np.load(ROOT/'atelier'/'head-cage.npz')
    coords=cage['p'].astype(float)
    x,y,z=coords.T
    neck=1-ramp(y,153,157)
    coords[:,0]*=1-.17*neck
    coords[:,2]-=.38*neck
    faces=np.split(cage['corners'],np.cumsum(cage['sizes'])[:-1])
    data=bpy.data.meshes.new('Facial retopology')
    data.from_pydata(xyz(coords).tolist(),[],[f.tolist() for f in faces])
    head=bpy.data.objects.new('Head cage',data)
    coll.objects.link(head)
    bpy.context.view_layer.objects.active=head
    sub=head.modifiers.new('Sculpt density','SUBSURF')
    sub.levels=2
    bpy.ops.object.modifier_apply(modifier=sub.name)
    trim(head,154.49,False)
    trim(body,152.62,True)
    # Bridge unequal ring counts with a zipper of triangles and relax the join.
    lower=web(body)
    upper=web(head)
    combined=np.vstack((lower,upper))
    parts=[list(f.vertices) for f in body.data.polygons]
    parts.extend([[i+len(lower) for i in f.vertices] for f in head.data.polygons])
    def ring(y):
        ids=np.where(abs(combined[:,1]-y)<.0003)[0]
        angle=np.arctan2(combined[ids,0],combined[ids,2]-2.95)
        order=np.argsort(angle)
        return list(ids[order])+[ids[order[0]]],list(angle[order])+[angle[order[0]]+np.pi*2]
    base,a=ring(152.62)
    top,b=ring(154.49)
    i=j=0
    while i<len(base)-1 or j<len(top)-1:
        if j==len(top)-1 or (i<len(base)-1 and a[i+1]<b[j+1]):
            parts.append([base[i],base[i+1],top[j]])
            i+=1
        else:
            parts.append([base[i],top[j+1],top[j]])
            j+=1
    new=bpy.data.meshes.new('Sculpt · joined anatomy')
    new.from_pydata(xyz(combined).tolist(),[],parts)
    new.materials.append(mat)
    old=body.data
    body.data=new
    bpy.data.meshes.remove(old)
    bpy.data.objects.remove(head,do_unlink=True)
    bpy.data.meshes.remove(data)
    bm=bmesh.new()
    bm.from_mesh(new)
    bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if 1.52<v.co.z<1.55],dist=.00016)
    seam=[v for v in bm.verts if 1.515<v.co.z<1.555]
    for _ in range(7):
        bmesh.ops.smooth_vert(bm,verts=seam,factor=.56,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.to_mesh(new)
    bm.free()
    new.shade_smooth()
    new.update()
    bpy.context.view_layer.objects.active=body
    print('Joined cage',len(new.vertices),flush=True)
    # Keep separate editable sculpt layers in Blender. Web receives the evaluated form.
    raw=web(body)
    face=sculpt_head(raw,male)
    x,y,z=raw.T
    a=np.abs(x)
    lower=falloff((y-154)/2)*falloff((165-y)/4)
    face[:,0]+=np.sign(x)*lower*dab(a,y,5,159.5,2.6,3.2)*(.48 if male else -.35)
    face[:,2]-=falloff((z-14)/2)*dab(a,y,0,164.35,1.97,1.38)*(.47 if male else .97)
    face[:,2]-=falloff((z-12)/3)*dab(a,y,.3,161.2,2.03,1.28)*(.69 if male else .46)
    face[:,1]+=falloff((z-11)/3)*dab(a,y,2.65,160.48,1.06,1.05)*(.44 if male else .26)
    face[:,0]+=np.sign(x)*dab(a,y,6,166,1.65,1.8)*(.17 if male else -.12)
    face[:,1]+=(.57 if not male else -.18)*np.exp(-((y-157)/3.62)**2)*falloff((z-6)/5)
    face[:,2]-=.34*dab(a,y,1.14,161,2.41,1.7)*falloff((z-13)/2)
    if male:
        # Grow a short, rounded beard envelope into the jaw before placing fibres.
        beard=beard_weight(raw)
        face[:,0]+=np.sign(x)*beard*falloff((a-2)/4)*.57
        face[:,1]-=beard*falloff((160-y)/3)*.73
        face[:,2]+=beard*.31
    target=raw+face+body_detail(raw,male)
    body.data.vertices.foreach_set('co',xyz(target).astype('f').ravel())
    body.data.update()
    body.shape_key_add(name='Basis')
    for name,delta in [('Relax facial sculpt',face),('Relax arm and neck sculpt',body_detail(raw,male))]:
        k=body.shape_key_add(name=name,from_mix=False)
        k.data.foreach_set('co',xyz(target-delta).astype('f').ravel())
        k.value=0
    body.data.update()
    bpy.context.view_layer.update()
    return raw,target

def complexion(body,p,male):
    x,y,z=p.T
    a=np.abs(x)
    color=np.tile([.404,.166,.078] if male else [.52,.235,.123],(len(p),1))
    def wash(c,alpha):
        w=np.clip(alpha,0,1)[:,None]
        color[:]=color*(1-w)+w*np.array(c)
    front=falloff((z-9)/4)
    wash([.52,.12,.082],front*.32*(dab(a,y,4.5,165.13,2.02,1.41)+.65*dab(a,y,0,164.1,1.45,1.2)))
    wash([.193,.049,.027],front*.52*dab(a,y,3.04,168.81,2.0,.95))
    wash([.17,.042,.024],front*.39*dab(a,y,3.3,167.62,1.54,.35))
    wash([.087,.022,.018],front*.68*dab(a,y,1,163.56,.64,.32))
    # Pigment follows the local vermilion, with a lighter roll along the lower lip.
    line=160.78-.35*(a/2.6)**2-.093*np.exp(-(a/.54)**2)
    lipheight=np.sqrt(np.maximum(.002,1-(a/2.67)**2))
    upper=line+lipheight*(.69+.27*np.exp(-((a-.54)/.5)**2))
    bottom=line-lipheight*(1.04-.13*a)
    lips=falloff((upper-y)/.19)*falloff((y-bottom)/.16)*falloff((2.69-a)/.33)*front
    wash([.298,.079,.049] if male else [.363,.06,.055],lips)
    wash([.075,.012,.01],front*.84*dab(a,y,1.2,line,2.05,.148))
    wash([.11,.045,.022],front*.42*dab(a,y,2.65,160.43,.29,.32))
    if male:
        w=beard_weight(p)
        wash([.038,.016,.009],w*.96)
    # Warm the ear rims and break up broad, even areas of skin.
    wash([.46,.132,.096],falloff((a-7.4)/.7)*dab(a,y,8.4,165.44,2,3.32)*.5)
    flecks=np.sin(17.3*x+13.78*y+21.52*z)*np.cos(2.37*x+3.22*z)
    color*=1+.048*flecks[:,None]
    color*=shadow(body)[:,None]
    color*=1-.09*np.exp(-((y-113)/6)**2)[:,None]
    return np.column_stack([color,np.ones(len(p))])

def beard_weight(p):
    x,y,z=p.T
    a=abs(x)
    jaw=159.34+.52*a+2.29*falloff((a-5.23)/1.98)+.07*np.sin(a*10)
    beard=falloff((jaw-y)/.65)
    beard=np.maximum(beard,falloff((162.97-y-.49*a)/.47)*falloff((y-161.2+.41*a)/.4)*falloff((3.5-a)/.77))
    beard=np.maximum(beard,.8*dab(a,y,.26,159.31,.89,.49))
    return beard*falloff((y-155.75)/1.23)*falloff((z-6.15)/2.32)*falloff((7.83-a)/1.32)

def sculpt_material(mat,bs):
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    attr=nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Complexion'
    attr.location=(-630,360)
    links.new(attr.outputs['Color'],bs.inputs['Base Color'])
    pores=nodes.new('ShaderNodeTexNoise')
    pores.location=(-700,-100)
    pores.inputs['Scale'].default_value=721
    pores.inputs['Detail'].default_value=3.4
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value=.00011
    bump.inputs['Strength'].default_value=.18
    bump.location=(-350,-100)
    links.new(pores.outputs[0],bump.inputs['Height'])
    links.new(bump.outputs[0],bs.inputs['Normal'])

from math import radians, atan2
from mathutils import Matrix
from random import Random

class Fibres:
    """A batch of tapered elliptical sweeps, one buffer per finish."""
    def __init__(self):
        self.pts=[]
        self.faces=[]
        self.rgb=[]
    def sweep(self,path,widths,colors,sides=5,flat=1,normal=(0,0,1)):
        start=len(self.pts)
        pts=[Vector(p) for p in path]
        hint=Vector(normal)
        for j,p in enumerate(pts):
            tangent=(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
            across=tangent.cross(hint)
            if across.length<.0001:
                across=tangent.orthogonal()
            across.normalize()
            hint=across.cross(tangent).normalized()
            for i in range(sides):
                a=tau*i/sides
                point=p+float(widths[j])*(cos(a)*across+flat*sin(a)*hint)
                self.pts.append(tuple(point))
                self.rgb.append(colors[j])
                if j:
                    k=start+(j-1)*sides
                    u=k+i
                    v=k+(i+1)%sides
                    self.faces.append((u,u+sides,v+sides,v))
    def finish(self,coll,name,file,roughness):
        mat,bs=material(name,'3b2218',roughness)
        attr=mat.node_tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name='Pigment'
        attr.location=(-410,340)
        mat.node_tree.links.new(attr.outputs['Color'],bs.inputs[0])
        bs.inputs['Specular IOR Level'].default_value=.19 if roughness>.35 else .44
        obj=mesh(coll,name,self.pts,self.faces,mat)
        tint=np.column_stack([self.rgb,np.ones(len(self.rgb))]).astype('f')
        layer=obj.data.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        layer.data.foreach_set('color',tint.ravel())
        pack(obj,file,np.zeros((len(tint),2)),tint)
        return obj

def eyes(coll,prefix,rand):
    eye=Fibres()
    # Revolved sclera, limbal transition and domed cornea, pupil to back.
    rings=[(.005,1.283),(.174,1.277),(.218,1.262),(.229,1.256),(.274,1.24),
           (.35,1.21),(.45,1.17),(.492,1.137),(.534,1.1),(.552,1.084),(.563,1.067)]
    rings += [(1.205*sin(a),1.205*cos(a)) for a in np.linspace(.504,pi-.004,22)]
    for side in [-1,1]:
        start=len(eye.pts)
        for j,(radius,depth) in enumerate(rings):
            for i in range(64):
                a=tau*i/64
                dx=radius*cos(a)*1.055
                dy=radius*sin(a)*1.055
                eye.pts.append((3.217*side+dx*(1+.26*falloff((radius-.55)/.55)),168.076+dy-.112*depth,13.777+depth*.98+dy*.205))
                if j<=2:
                    tone=(.003,.002,.002)
                elif j<9:
                    scale=(.58+.22*sin(a*23)+rand.random()*.55)*(.21 if j>6 else 1)
                    tone=(.094*scale,.033*scale,.015*scale)
                else:
                    scale=.61-.25*dy
                    tone=(.73*scale,.655*scale,.59*scale)
                eye.rgb.append(tone)
                if j:
                    u=start+(j-1)*64+i
                    v=start+(j-1)*64+(i+1)%64
                    eye.faces.append((u,u+64,v+64,v))
    eye.finish(coll,'Sclera • cornea • iris',prefix+'iris',.215)

def groom(coll,body,p,male,prefix):
    rand=Random(193 if male else 347)
    eyes(coll,prefix,rand)
    tree=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    def hit(x,y):
        h=tree.ray_cast(Vector((x*.01,-.26,y*.01)),Vector((0,1,0)),.28)[0]
        return -h.y*100 if h else 0
    brow=Fibres()
    for side in [-1,1]:
        def arch(t):
            x=side*(1.31+4.42*t+.09*sin(i*6.7)*(1-t))
            y=169.64+(.43 if male else .68)*sin(pi*t)-.24*t+.11*sin(4.4*t-1.2)+side*.065
            return x,y
        for i in range(7):
            path=[];widths=[]
            for t in np.linspace(.001,.997,23):
                x,y=arch(t)
                y+=(i-3)*(.128 if male else .089)*(.93-t*.84)*min(1,t*14+.3)
                r=(.104 if male else .079)*(.09+.91*sin(pi*t**.62)**.5)*(1-t**3)
                path.append((x,y,hit(x,y)+.032))
                widths.append(r)
            brow.sweep(path,widths,[(.062,.026,.015)]*23,6,.67)
        for i in range(154):
            v=rand.random()*.913
            g=rand.uniform(-.34,.19)*(1-v)*(.92 if male else .76)
            path=[]
            for t in [0,.4,.73,1]:
                x,y=arch(v+t*(.062+.066*v))
                y+=g+t*(.27-.19*v)+.061*sin(t*pi)
                path.append((x,y,hit(x,y)+.064+.023*sin(pi*t)))
            k=rand.uniform(.56,1.42)
            brow.sweep(path,[.018,.028,.022,.004],[(.021*k,.011*k,.006*k)]*4,4)
        # Locate the top of the eye opening by intersecting the sculpt from
        # the front. Lay an unbroken lash line along that margin.
        edge=[]
        for x in np.linspace(1.94,4.64,49):
            heights=np.linspace(168.79,167.77,58)
            depth=[hit(x*side,h) for h in heights]
            drops=[j for j in range(1,len(depth)) if depth[j]<depth[j-1]-.22 and depth[j-1]>13.66]
            if not drops:continue
            j=drops[0]-1
            edge.append(np.array((x*side,heights[j],depth[j]+.016)))
        if len(edge)>3:
            brow.sweep(edge,[.053 if not male else .036]*len(edge),[(.037,.014,.008)]*len(edge),6)
            for i,root in enumerate(edge):
                t=i/len(edge)
                length=(.14+.19*t)*rand.uniform(.79,1.21)*(1 if male else 1.4)
                path=[root+[side*t*length*f*.68,length*f*f*.49,length*f*.94] for f in (0,.38,.74,1)]
                brow.sweep(path,[.021,.019,.012,.002],[(.017,.007,.005)]*4,4)
    if male:
        # Distribute whiskers by facial area rather than vertex density.
        for index in range(3440):
            x=rand.uniform(-7.26,7.26)
            y=rand.uniform(155.5,165.2)
            if index%3==0:
                depth=rand.uniform(6.6,13.8)
                y=rand.uniform(156.43,165.17)
                side=1 if x>0 else -1
                ray=tree.ray_cast(Vector((side*.14,-depth*.01,y*.01)),Vector((-side,0,0)),.14)[0]
                if ray is None:continue
                x=ray.x*100
                z=depth
            else:
                z=hit(x,y)
            if z<5.8:continue
            w=beard_weight(np.array([[x,y,z]]))[0]
            if w<.36 or (abs(x)<2.8 and y>159.5):continue
            k=rand.uniform(.73,1.3)
            length=(.53+.52*falloff((159-y)/2))*k*w
            root=Vector((x,y,z))
            n=tree.find_nearest(Vector((x,-z,y))*.01)[1]
            growth=Vector((n.x,n.z,-n.y))
            side=np.sign(x)
            flow=Vector((side*(.9 if y>161 and abs(x)<3 else -.27)+rand.uniform(-.18,.18),-.94,-.11))
            path=[root+growth*float(length*.52*sin(1.85*f)-.053)+flow*float(length*f)
                  for f in (0,.33,.72,1)]
            brow.sweep(path,[.044,.065,.048,.003],[(.036*k,.016*k,.009*k)]*4,4)
        for side in (-1,1):
            for i in range(144):
                length=rand.uniform(.6,1.26)
                origin=rand.uniform(.04,2.42)
                offset=rand.uniform(-.15,.14)
                path=[]
                for t in (0,.33,.65,1):
                    x=side*(origin+length*t)
                    y=162.41-.42*abs(x)-.28*t+.084*sin(5*t)+offset
                    path.append((x,y,hit(x,y)+.043+.15*sin(pi*t)))
                brow.sweep(path,[.04,.062,.045,.004],[(.024,.011,.007)]*4,4)
    brow.finish(coll,'Brows and facial hair',prefix+'groom',.66)
    hair_sculpt(coll,tree,prefix,male,rand)


def hair_sculpt(coll,tree,prefix,male,rand):
    hair=Fibres()
    center=Vector((0,169.08,5.75))
    def scalp(d):
        d=d.normalized()
        origin=center+d*17
        h=tree.ray_cast(Vector((origin.x,-origin.z,origin.y))*.01,Vector((-d.x,d.z,-d.y)),.20)[0]
        if h is None:return center+d*9.6
        point=Vector((h.x,h.z,-h.y))*100
        if abs(point.x)>7 and point.y<170.4:
            point.x=np.sign(point.x)*min(abs(point.x),7.45+.22*(point.y-169))
        return point
    def boundary(a):
        c=cos(a)
        # Round the central hairline and recede at the temples.
        edge=1.64-.615*c-.115*max(0,c)**4+.24*max(0,-c)**2
        edge+=.026*cos(11*a+.8)+.018*cos(5*a)-.087*exp(-((abs(c)-.57)/.22)**2)
        if male:edge-=.07*cos(3*a)-.025*sin(2*a)
        return edge+.015*sin(19*a)+.006*sin(49*a)
    def direction(a,t):
        return Vector((sin(a)*sin(t),cos(t),cos(a)*sin(t)))
    def point(d):
        d=d.normalized()
        pos=scalp(d)
        lift=max(0,d.y)
        volume=(.27+(.39 if male else .26)*lift)
        if male:
            volume+=max(0,d.z+.53)**1.3*lift*(2.73-1.06*d.x)
        touch=falloff((boundary(atan2(d.x,d.z))-np.arccos(np.clip(d.y,-1,1)))/.33)
        volume=.035+float(touch)*volume
        return pos+d*volume
    # Fitted foundation, followed by swept locks and a second layer of fine ridges.
    count=96
    for j in range(23):
        for i in range(count):
            a=i*tau/count
            d=direction(a,.001+boundary(a)*(j/22))
            p=point(d)
            if j==22:p-=d*.25
            hair.pts.append(tuple(p))
            hair.rgb.append((.019,.008,.005))
            if j:
                u=(j-1)*count+i
                v=(j-1)*count+(i+1)%count
                hair.faces.append((u,u+count,v+count,v))
    for i in range(239):
        a=(i+rand.uniform(-.33,.33))*tau/239
        thick=i%4==0
        d=direction(a,boundary(a)+rand.uniform(-.017,.036))
        target=Vector((.008,.27,-1)).normalized()
        path=[]; widths=[];colors=[]
        shade=rand.uniform(.7,1.47)
        for t in np.linspace(0,1,26):
            # Tangents comb upwards from the forehead and down towards the nape.
            lift=max(0,d.z)
            v=d.lerp(target,t)+Vector((-.92 if male else -.24,.86,.01))*sin(pi*t)*lift
            if male:
                v.x+=.163*sin(t*8+3*a)*sin(pi*t)
                v.y+=.136*sin(t*7+2*a)*sin(pi*t)
            v.normalize()
            pos=point(v)
            radius=(.46 if thick else .064)*(.64+.59*lift)*(.17+.83*sin(pi*t**.62)**.48)
            off=(-.105 if thick else .05)+(.156 if male else .053)*sin(t*9+a*5)*lift*sin(pi*t)
            pos+=v*(off-.26*exp(-t*34)+.042*sin(pi*t))
            path.append(pos)
            widths.append(radius)
            light=(.63 if thick else .74)*shade
            colors.append((.036*light,.017*light,.011*light))
        hair.sweep(path,widths,colors,5,.53 if thick else .68,d)
    if not male:
        for i in range(56):
            a=i*tau/56
            path=[];widths=[]
            r=rand.uniform(.62,1.05)
            for t in np.linspace(0,1,31):
                phase=a+t*2.1
                spread=1.56+1.37*sin(pi*t)
                path.append((spread*r*cos(phase)+2.91*t*sin(t*8.4)+.82*t,
                    172.5+2.1*sin(6*t)-32*t**1.4+t*2*sin(3*a),
                    -3.19-11.57*(1-exp(-t*5))+spread*r*sin(phase)+1.29*sin(9*t)))
                widths.append((.58+.31*cos(5*a))*(1-t**6)+.012)
            tone=rand.uniform(.41,1.27)
            hair.sweep(path,widths,[(.038*tone,.016*tone,.009*tone)]*31,6,.84)
    hair.finish(coll,'Swept locks',prefix+'coiffure',.53)
