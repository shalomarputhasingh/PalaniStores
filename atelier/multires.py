"""Press short strokes into a true Blender Multires layer on the high-resolution mesh."""
import bpy
import numpy as np

def refine(body):
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active=body
    layer=body.modifiers.new('Sculpt • skin relief','MULTIRES')
    bpy.ops.object.multires_subdivide(modifier=layer.name,mode='CATMULL_CLARK')
    layer.levels=1
    layer.sculpt_levels=1
    layer.render_levels=1
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    surface=bpy.data.meshes.new_from_object(body.evaluated_get(dg))
    detail=bpy.data.objects.new('Temporary brush surface',surface)
    bpy.context.scene.collection.objects.link(detail)
    co=np.empty(len(surface.vertices)*3,'f')
    surface.vertices.foreach_get('co',co)
    p=co.reshape(-1,3)
    x,z,y=p.T.copy()*np.array([[100],[-100],[100]])
    mask=(z>10.5)&(y>155)&(y<176.5)
    a=np.abs(x[mask])
    h=y[mask]
    d=np.zeros_like(a)
    def band(curve,center,width,feather,amount):
        d[:]+=amount*np.exp(-((a-center)/width)**2-((h-curve)/feather)**2)
    # Feathered crow's feet, lower lid margin, philtrum and expression lines.
    for j in range(3):
        band(168.12+(a-4.7)*(.22-j*.24),5.39,.53,.061,-.019)
    band(167.15+.098*(a-3.22)**2,3.35,1.17,.086,-.024)
    band(167.29+.11*(a-3.22)**2,3.35,1.05,.13,.031)
    band(168.84-.18*(a-3.31)**2,3.24,1.2,.082,-.031)
    band(171.22+.065*(a-2.58)**2,2.47,2.45,.084,-.011)
    band(171.87+.075*(a-2.08)**2,2.31,2.23,.11,-.008)
    band(162.13-.44*a, .48,.56,.15,.022)
    band(163.17+.11*a,1.13,.49,.087,-.035)
    band(159.44+.055*a*a,.23,1.32,.088,-.026)
    d+=.009*np.sin(31*a+np.sin(14*h))*np.exp(-((h-160.31)/.37)**2-(a/1.74)**2)
    p[mask,1]-=.01*d*np.clip((z[mask]-10.5)/2,0,1)
    surface.vertices.foreach_set('co',co)
    surface.update()
    detail.select_set(True)
    bpy.context.view_layer.update()
    result=bpy.ops.object.multires_reshape(modifier=layer.name)
    assert 'FINISHED' in result
    print('Sculpt level',layer.total_levels,len(surface.vertices),flush=True)
    bpy.data.objects.remove(detail,do_unlink=True)
    bpy.data.meshes.remove(surface)
    layer.levels=0

if __name__=='__main__':
    for ob in list(bpy.data.objects):
        if ob.name.startswith('Portrait'):
            refine(ob)
