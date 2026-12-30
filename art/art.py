# Studio renders for "Everything we've made". blender -b -P art.py -- <scene> <out> <samples> <width>
import bpy, bmesh, sys, math, os
from mathutils import Vector
name,out,samples,width=sys.argv[sys.argv.index('--')+1:][:4]; samples=int(samples); width=int(width); HERE=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; C=bpy.context
S.render.engine='CYCLES'; S.cycles.samples=samples; S.cycles.use_denoising=True; S.cycles.denoiser='OPENIMAGEDENOISE'; S.cycles.max_bounces=14; S.cycles.transmission_bounces=12; S.cycles.sample_clamp_indirect=6
P=C.preferences.addons['cycles'].preferences
try:
    P.compute_device_type='OPTIX'; P.get_devices(); [setattr(d,'use',d.type=='OPTIX') for d in P.devices]; S.cycles.device='GPU'
except Exception as e: print('CPU',e)
S.render.resolution_x=width; S.render.resolution_y=int(width*.625); S.render.image_settings.file_format='PNG'; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.45
def lin(h): c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
def mat(n,col,rough=.4,metal=0,coat=0,trans=0,ior=1.45,bump=0,scale=60,img=None,emit=0,sub=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; T=m.node_tree; b=T.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=lin(col); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.06; b.inputs['Transmission Weight'].default_value=trans; b.inputs['IOR'].default_value=ior; b.inputs['Subsurface Weight'].default_value=sub
    if trans and n=='glass': b.inputs['Thin Film Thickness'].default_value=430; b.inputs['Thin Film IOR'].default_value=1.75
    if emit: b.inputs['Emission Color'].default_value=lin(col); b.inputs['Emission Strength'].default_value=emit
    if img: i=T.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(os.path.join(HERE,img)); T.links.new(i.outputs[0],b.inputs['Base Color'])
    if bump: n1=T.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=scale; n1.inputs['Detail'].default_value=8; k=T.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value=bump; k.inputs['Distance'].default_value=.02; c=T.nodes.new('ShaderNodeTexCoord'); T.links.new(c.outputs['Object'],n1.inputs['Vector']); T.links.new(n1.outputs[0],k.inputs['Height']); T.links.new(k.outputs[0],b.inputs['Normal'])
    return m
def obj(me,n,m): o=bpy.data.objects.new(n,me); S.collection.objects.link(o); o.data.materials.append(m); return o
def smooth(o,w=.03,seg=6):
    for p in o.data.polygons: p.use_smooth=True
    if w: b=o.modifiers.new('b','BEVEL'); b.width=w; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(40); b.harden_normals=True
    return o
def slab(pts,depth,r,n,m,w=.03,seg=16): # a flat shape with rounded corners, given thickness
    bm=bmesh.new(); vs=[bm.verts.new((x,y,0)) for x,y in pts]; f=bm.faces.new(vs); bm.normal_update()
    if r: bmesh.ops.bevel(bm,geom=list(bm.verts),offset=r,segments=seg,profile=.5,affect='VERTICES')
    f=max(bm.faces,key=lambda f:f.calc_area()); e=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,verts=[v for v in e['geom'] if isinstance(v,bmesh.types.BMVert)],vec=(0,0,depth)); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); return smooth(obj(me,n,m),w)
def rect(w,h): return [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
def cut(o,c): b=o.modifiers.new('cut','BOOLEAN'); b.object=c; b.operation='DIFFERENCE'; b.solver='EXACT'; o.modifiers.move(len(o.modifiers)-1,0); c.hide_render=True; c.hide_viewport=False
def area(loc,to,size,power,col='#ffffff',sy=None): l=bpy.data.lights.new('l','AREA'); l.energy=power; l.size=size; l.color=lin(col)[:3]; o=bpy.data.objects.new('l',l); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); 
    
def light(loc,to,size,power,col='#ffffff',sy=None):
    l=bpy.data.lights.new('l','AREA'); l.energy=power; l.size=size; l.color=lin(col)[:3]
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new('l',l); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def camera(loc,to,lens=70,focus=None,f=4,roll=0):
    from mathutils import Matrix
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); z=(Vector(loc)-Vector(to)).normalized(); up=Vector((math.sin(math.radians(roll)),math.cos(math.radians(roll)),0)); x=up.cross(z).normalized(); y=z.cross(x); o.matrix_world=Matrix.Translation(loc)@Matrix((x,y,z)).transposed().to_4x4(); c.lens=lens; S.camera=o; c.dof.use_dof=bool(focus); c.dof.focus_distance=(Vector(focus)-Vector(loc)).length if focus else 1; c.dof.aperture_fstop=f
def world(col,k): w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=lin(col); b.inputs[1].default_value=k
def plane(size,loc,rot,m): me=bpy.data.meshes.new('p'); s=size/2; me.from_pydata([(-s,-s,0),(s,-s,0),(s,s,0),(-s,s,0)],[],[(0,1,2,3)]); o=obj(me,'p',m); o.location=loc; o.rotation_euler=rot; return o
CUR=[(0,0),(0,-1.52),(.41,-1.13),(.68,-1.76),(.99,-1.63),(.72,-1.01),(1.28,-.99)]

if name=='firepad': # one solid click, and all its repeats in glass behind it
    world('#3b3fe0',.35); g=mat('bg','#3a35f0',.6)
    T=g.node_tree; b=T.nodes['Principled BSDF']; tc=T.nodes.new('ShaderNodeTexCoord'); sx=T.nodes.new('ShaderNodeSeparateXYZ'); r=T.nodes.new('ShaderNodeValToRGB'); T.links.new(tc.outputs['Window'],sx.inputs[0]); T.links.new(sx.outputs[0],r.inputs[0]); T.links.new(r.outputs[0],b.inputs['Base Color']); r.color_ramp.elements[0].color=lin('#0f63ff'); r.color_ramp.elements[1].color=lin('#6d0fd6'); e=r.color_ramp.elements.new(.5); e.color=lin('#2418dc')
    plane(40,(0,0,-1.15),(0,0,0),g)
    n=5
    for i in range(n):
        k=i/(n-1); m=mat('front','#ffffff',.22,coat=1) if i==n-1 else mat(f'glass{i}',['#5fb4ff','#6d9bff','#8d86ff','#b07bff'][i],.09,trans=1,ior=1.32)
        o=slab(CUR,.3,.09,f'c{i}',m,.1,10); o.location=(-2.35+i*.78,.92-.05*i,-1.02+i*.42); o.rotation_euler=(math.radians(-10),math.radians(16),math.radians(4))
    light((-5,5,7),(0,0,0),3,1000); light((6,-1,4),(0,0,0),2,420,'#ff9df2'); light((-4,-5,3),(0,0,0),3,260,'#7cc8ff'); light((1,7,2.5),(0,0,0),7,350,sy=.7); camera((.6,-3.3,10.2),(.12,.05,-.1),64,(1.2,.2,.9),5,-7)

if name=='slipfeed': # the real label, coming out of the slot by itself
    world('#cfe6da',.28); body=mat('body','#07694a',.5,coat=0,bump=.05,scale=260)
    o=slab(rect(16,10),.8,0,'body',body,.0); o.location=(0,0,-.8)
    s=slab(rect(3.5,.36),1.2,.17,'slot',body,0,20); s.location=(0,1.32,-.62); cut(o,s); lip=o.modifiers.new('lip','BEVEL'); lip.width=.035; lip.segments=5; lip.limit_method='ANGLE'; lip.angle_limit=math.radians(50); 
    dark=slab(rect(4,.8),.02,0,'dark',mat('dark','#04140e',.8),0); dark.location=(0,1.32,-.66)
    led=slab([(math.cos(a*.196)*.075,math.sin(a*.196)*.075) for a in range(32)],.03,0,'led',mat('led','#7dffc0',.3,emit=9),.01); led.location=(2.35,1.32,0)
    W,Ln=2.75,4.1; bm=bmesh.new(); uv=bm.loops.layers.uv.new(); N=90; rows=[]; y,z,a=1.35,-.45,0.; ds=(Ln+.75)/N
    for i in range(N+1):
        t=i*ds; rows.append([bm.verts.new(((u-.5)*W,y,z+.05*math.sin(math.pi*u)*(t/Ln))) for u in [j/12 for j in range(13)]]); a=(min(1,t/.95)**1.0)*math.pi*.47 if t<1.2 else math.pi*.47-(t-1.2)*.21; y-=math.sin(a)*ds; z+=math.cos(a)*ds
    for i in range(N):
        for j in range(12):
            f=bm.faces.new((rows[i][j],rows[i+1][j],rows[i+1][j+1],rows[i][j+1])); f.smooth=True
            for l,(p,q) in zip(f.loops,((i,j),(i+1,j),(i+1,j+1),(i,j+1))): l[uv].uv=(q/12,1-max(0,(p*ds-.75))/Ln)
    me=bpy.data.meshes.new('paper'); bm.to_mesh(me); bm.free(); p=obj(me,'paper',mat('paper','#ffffff',.55,img='label.png')); sd=p.modifiers.new('s','SOLIDIFY'); sd.thickness=.012
    light((-5,5.5,6),(0,0,0),2.4,820,'#fff4e2'); light((6,2,5),(0,0,0),5,260,'#d8f3ff'); light((0,-6,4),(0,-1,0),4,120); camera((1.5,-2.6,11),(.12,-.42,.2),62,(0,-.7,1.1),5.6,-14)

if name in('lockpick','g-pick'): # a gold pick over the iron plates of the lock
    world('#2a1a0c',.18); iron=mat('iron','#4a4038',.42,1,bump=.55,scale=9); gold=mat('gold','#ffd06b',.16,1,bump=.03,scale=30); back=mat('back','#120c07',.8,bump=.3,scale=5)
    if name=='lockpick': plane(40,(0,0,-1.1),(0,0,0),back)
    if name=='lockpick':
        hole=[(math.cos(a*.2618)*.17,math.sin(a*.2618)*.17) for a in range(24)]
        for i in range(5):
            y=1.9-i*.95; sh=[.0,.62,-.62,.62,0][i]; o=slab(rect(8.6,.78),.42,.16,f'p{i}',iron,.035); o.location=(sh,y,-.55-.06*(i%2))
            bm=bmesh.new()
            for j in range(9):
                r=bmesh.ops.create_cone(bm,cap_ends=True,segments=40,radius1=.17,radius2=.17,depth=1.2); bmesh.ops.translate(bm,verts=r['verts'],vec=(-3.72+j*.93,0,.2))
            me=bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); h=obj(me,'h',iron); h.location=o.location; cut(o,h)
            me=bpy.data.meshes.new('pin'); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=48,v_segments=24,radius=.2); bm.to_mesh(me); bm.free(); q=smooth(obj(me,'pin',gold),0); q.location=(sh-3.72+[4,3,5,3,4][i]*.93-0,y,-.16)
    def rod(pts,r,m,cyc=False,kind='BEZIER',rs=None):
        c=bpy.data.curves.new('r','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=10; c.resolution_u=24; c.use_fill_caps=True; s=c.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1)
        for k,(b,p) in enumerate(zip(s.bezier_points,pts)): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'; b.radius=rs[k] if rs else 1
        s.use_cyclic_u=cyc; o=bpy.data.objects.new('r',c); S.collection.objects.link(o); c.materials.append(m); return o
    piv=bpy.data.objects.new('piv',None); S.collection.objects.link(piv)
    parts=[rod([(-1.2,0,0),(.6,0,0),(2.35,0,0),(2.75,.06,0),(2.98,.3,0),(2.96,.55,0)],.085,gold,rs=[1.15,1,.85,.8,.74,.6])]
    parts.append(rod([(-3.1+math.cos(a*math.pi/4)*.52,math.sin(a*math.pi/4)*.52,0) for a in range(8)],.12,gold,True))
    parts.append(rod([(-2.6,0,0),(-2.2,0,0),(-1.75,0,0),(-1.2,0,0)],.17,gold,rs=[.8,1.15,1.15,.75]))
    for x in (-2.35,-1.97,-1.6,-1.2): parts.append(rod([(x,math.cos(a*math.pi/4)*.17,math.sin(a*math.pi/4)*.17) for a in range(8)],.065,gold,True))
    for o in parts: o.parent=piv
    piv.location=(.05,-.1,.72); piv.rotation_euler=(math.radians(8),math.radians(-7),math.radians(24)); piv.scale=(1.0,)*3
    if name=='g-pick': piv.location=(.1,0,0); piv.rotation_euler=[math.radians(a) for a in (10,-14,48)]; piv.scale=(.68,)*3
    if name=='lockpick': light((-4.5,5,5),(0,0,0),1.6,1100,'#ffd9a0'); light((6,2,2.2),(0,0,0),1.2,420,'#ff8a3c'); light((1,-6,5),(0,0,0),3.5,150,'#9fb8ff'); light((-1,1,7),(0,0,0),6,420,'#ffe9c9',sy=.9); camera((-.6,-3.8,10.6),(.0,-.02,0),58,(.6,0,.75),3.6,6)

if name=='yours': # a tray with our apps in it, and one empty place
    world('#f4d9e8',.4); clay=mat('tray','#dccdf0',.5,coat=.1,sub=.0); o=slab(rect(20,14),1,0,'tray',clay,0); o.location=(0,0,-1)
    bm=None; R=1.62; G=1.98; spots=[(-G,G/2*1),( 0,G/2),(G,G/2),(-G,-G/2),(0,-G/2),(G,-G/2)]
    spots=[(-3.3,1.1),(-1.1,1.1),(1.1,1.1),(3.3,1.1),(-3.3,-1.1),(-1.1,-1.1),(1.1,-1.1),(3.3,-1.1)]
    full={1:('firepad.png','#fff'),6:('slipfeed.png','#fff'),4:('gold',None)}
    spots=[(-2.2,1.1),(0,1.1),(2.2,1.1),(-2.2,-1.1),(0,-1.1),(2.2,-1.1)]; full={0:'firepad.png',1:None,2:'gold',3:None,4:'slipfeed.png',5:None}
    full={0:'firepad.png',2:'gold',3:'slipfeed.png'}
    spots=[(-3.45,.0),(-1.15,.0),(1.15,.0),(3.45,.0)]; full={0:'firepad.png',1:'slipfeed.png',2:'gold'}
    me=bpy.data.meshes.new('holes'); allb=bmesh.new()
    for x,y in spots:
        c=slab(rect(1.86,1.86),1,.44,'c',clay,0,20); c.data.transform(__import__('mathutils').Matrix.Translation((x,y,-.34))); allb.from_mesh(c.data); bpy.data.objects.remove(c)
    allb.to_mesh(me); h=obj(me,'holes',clay); cut(o,h); lip=o.modifiers.new('lip','BEVEL'); lip.width=.05; lip.segments=6; lip.limit_method='ANGLE'; lip.angle_limit=math.radians(50)
    for i,f in full.items():
        m=mat('gold','#ffd06b',.2,1) if f=='gold' else mat(f,'#ffffff',.25,coat=1,img=f); t=slab(rect(1.7,1.7),.52,.38,'t',m,.05,18); t.location=(spots[i][0],spots[i][1],-.3); u=t.data.uv_layers.new(); kh=f=='gold'
        for l in t.data.loops: v=t.data.vertices[l.vertex_index].co; u.data[l.index].uv=(v.x/1.7+.5,v.y/1.7+.5)
        if kh: k=slab([(math.sin(a/32*2*math.pi)*.27,.17+math.cos(a/32*2*math.pi)*.27) for a in range(32)],1,0,'k1',m,0); k.location=(spots[i][0],spots[i][1],-.02); k2=slab([(-.1,.05),(-.22,-.5),(.22,-.5),(.1,.05)],1,.03,'k2',m,0); k2.location=k.location; cut(t,k); cut(t,k2)
    light((3,7,4),(1,0,0),6,350,'#ffffff',sy=1.2)
    light((-6,4.5,4.6),(0,0,0),1.4,900,'#ffd2a8'); light((5,4,7),(0,0,0),6,230,'#cdbcff'); camera((1.6,-4.9,8.8),(1.15,-.05,-.1),45,(2.6,0,0),4.5,-9)
def disc(r,n=128): return [(math.cos(a/n*2*math.pi)*r,math.sin(a/n*2*math.pi)*r) for a in range(n)]
def fade(n,a,b,c,ax=0): # a backdrop that runs from one colour to another across the picture
    g=mat(n,b,.6); T=g.node_tree; tc=T.nodes.new('ShaderNodeTexCoord'); sx=T.nodes.new('ShaderNodeSeparateXYZ'); r=T.nodes.new('ShaderNodeValToRGB'); T.links.new(tc.outputs['Window'],sx.inputs[0]); T.links.new(sx.outputs[ax],r.inputs[0]); T.links.new(r.outputs[0],T.nodes['Principled BSDF'].inputs['Base Color']); e=r.color_ramp.elements; e[0].color=lin(a); e[1].color=lin(c); q=e.new(.5); q.color=lin(b); return g
def sheet(w,h,n,img=None,r=.09): # a piece of thick paper with a picture on it
    o=slab(rect(w,h),.05,r,n,mat(n,'#ffffff',.5,img=img),.012,10); u=o.data.uv_layers.new()
    for l in o.data.loops: v=o.data.vertices[l.vertex_index].co; u.data[l.index].uv=(v.x/w+.5,v.y/h+.5)
    return o
def turn(o,loc,rot): o.location=loc; o.rotation_euler=[math.radians(a) for a in rot]; return o

if name in('press-0','press-1'): # the button on the page, up and pressed down
    down=name=='press-1'; world('#3b3fe0',.35); plane(60,(0,0,-1),(0,0,0),fade('bg','#0f4dff','#2418dc','#7a16dc'))
    well=slab(disc(2.12),.62,0,'well',mat('ring','#8fb0ff',.06,trans=1,ior=1.36,coat=1),.2,8); well.location=(2.35,0,-1); hole=slab(disc(1.66),2,0,'hole',mat('h','#1a10a0',.4),0); hole.location=(2.35,0,-.8); cut(well,hole)
    cap=slab(disc(1.58),1.15,0,'cap',mat('cap','#ffffff',.2,coat=1),.26,10); z=-1.02 if down else -.62; cap.location=(2.35,0,z)
    c=slab([(x*.82-.5,y*.82+.72) for x,y in CUR],.12,.09,'c',mat('ink','#2a1fe0',.22,coat=1),.045,10); c.location=(2.35,0,z+1.12)
    light((-4,5,7),(2,0,0),3,1050); light((8,-1,4),(2,0,0),2,420,'#ff9df2'); light((-2,-6,3),(2,0,0),3,240,'#7cc8ff'); light((3,7,2.5),(2,0,0),7,350,sy=.7); camera((.3,-6.4,9.4),(.35,.05,-.2),50,(2.3,-.6,.4),7)

if name=='split': # one sheet comes apart into its labels
    world('#ffe2cf',.4); plane(60,(0,0,-1.2),(0,0,0),fade('bg','#ff8a52','#ff6a4d','#e8447a'))
    for i,(x,y,z,a,b,c) in enumerate([(-1.2,1.5,-.5,-6,8,5),(1.2,1.62,.3,-9,-8,-5),(-1.12,-1.62,.45,8,9,-4),(1.32,-1.55,-.3,7,-10,7)]): turn(sheet(1.86,2.78,f's{i}','label.png'),(x,y,z),(a,b,c))
    light((-5,5.5,6),(0,0,0),2.2,820,'#fff1de'); light((6,1,5),(0,0,0),4,260,'#ffc4e0'); light((0,-6,4),(0,-1,0),4,120); camera((1.2,-3.4,12.4),(.05,-.05,-.1),43,(1,0,.3),5,-9)

if name=='upright': # a label lying sideways on a big page, and the same one stood up straight
    world('#d5e8ff',.4); plane(60,(0,0,-1.2),(0,0,0),fade('bg','#19b3c9','#0f8fd0','#2a5fe0'))
    turn(sheet(4.3,5.9,'a4'),(-1.0,-.35,-1.05),(0,0,13)); p=turn(sheet(2.6,3.86,'flat','label.png'),(-1.26,.8,-.98),(0,0,103)); T=p.data.materials[0].node_tree; m=T.nodes.new('ShaderNodeMixRGB'); m.inputs[0].default_value=.8; m.inputs[2].default_value=(.8,.85,.9,1); i=next(n for n in T.nodes if n.type=='TEX_IMAGE'); T.links.new(i.outputs[0],m.inputs[1]); T.links.new(m.outputs[0],T.nodes['Principled BSDF'].inputs['Base Color'])
    turn(sheet(2.6,3.86,'up','label.png'),(1.75,-.1,1.0),(-8,-14,-5))
    light((-5,5.5,6),(0,0,0),2.2,820,'#fff4e6'); light((6,1,5),(0,0,0),4,260,'#bfe4ff'); light((0,-6,4),(0,-1,0),4,120); camera((1.0,-3.2,12.2),(.1,-.15,-.1),43,(1.7,0,1),5,-4)

if name[:2]=='g-': # loose pieces that float in the real sky of the page: see-through where the glass is
    S.render.film_transparent=True; S.cycles.film_transparent_glass=True; S.cycles.film_transparent_roughness=.3; S.render.image_settings.color_mode='RGBA'; S.render.resolution_y=width; S.view_settings.exposure=.55
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; T=w.node_tree; tc=T.nodes.new('ShaderNodeTexCoord'); sx=T.nodes.new('ShaderNodeSeparateXYZ'); r=T.nodes.new('ShaderNodeValToRGB'); mp=T.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value=-1; T.links.new(tc.outputs['Generated'],sx.inputs[0]); T.links.new(sx.outputs[1],mp.inputs[0]); T.links.new(mp.outputs[0],r.inputs[0]); T.links.new(r.outputs[0],T.nodes['Background'].inputs[0]); e=r.color_ramp.elements; e[0].color=lin('#8d7fd6'); e[1].color=lin('#3f74e6'); q=e.new(.45); q.color=lin('#ffc6ae'); q=e.new(.56); q.color=lin('#f3f0ff'); T.nodes['Background'].inputs[1].default_value=.75
    glass=mat('glass','#e3ecff',.03,trans=1,ior=1.42,coat=.6); white=mat('white','#ffffff',.25,coat=1); rot=(0,0,0); parts=[]
    if name=='g-cursor': parts=[slab([(x*1.25-.72,y*1.25+1.08) for x,y in CUR],.52,.13,'c',glass,.17,14)]; rot=(-16,30,8)
    if name=='g-label':
        parts=[slab(rect(1.9,2.75),.3,.2,'l',glass,.11,14)]
        def bar(x,y,w,h,m=white,d=.07): b=slab(rect(w,h),d,min(w,h)*.32,'b',m,.016,8); b.location=(x,y,.27); parts.append(b)
        bar(-.5,.88,.5,.5); bar(.33,1.03,.78,.15); bar(.2,.74,.52,.15); bar(0,.33,1.5,.09)
        x=-.72
        for b in (.09,.05,.14,.05,.09,.18,.05,.09,.05,.14,.09): bar(x+b/2,-.62,b,1.05); x+=b+.045
        rot=(-14,-30,-9)
    if name=='g-logo':
        import re as _r
        def path(d):
            t=_r.findall(r'[MLHVQZ]|-?[\d.]+',d); p=[]; i=0; c=None
            while i<len(t):
                if t[i].isalpha(): c=t[i]; i+=1; continue
                if c in 'ML': p.append((float(t[i]),float(t[i+1]))); i+=2
                elif c=='Q':
                    a=p[-1]; b=(float(t[i]),float(t[i+1])); e2=(float(t[i+2]),float(t[i+3])); i+=4
                    for k in range(1,9): u=k/8; p.append(tuple((1-u)**2*a[n]+2*u*(1-u)*b[n]+u*u*e2[n] for n in (0,1)))
            q=[p[0]]; [q.append(v) for v in p[1:] if math.dist(v,q[-1])>1.5]
            if math.dist(q[0],q[-1])<1.5: q.pop()
            return [((x-250)/145,(250-y)/145) for x,y in q]
        for k,d in enumerate(("M357 130L272 48Q252 32 232 48L54 226Q34 250 48 272L179 403L223 359L130 266Q120 253 130 241L243 128Q252 119 262 128L311 178Z","M379 152L450 222Q466 247 450 272L266 453Q248 464 230 453L204 428L295 338L204 247L249 204L338 292L373 257Q382 247 373 238L332 198Z")): parts.append(slab(path(d),.5,0,f'l{k}',glass,.1,8))
        rot=(-14,-28,-6)
    piv=bpy.data.objects.new('piv',None); S.collection.objects.link(piv)
    for o in parts: o.parent=piv
    piv.rotation_euler=[math.radians(a) for a in rot]
    light((-4,5,5),(0,0,0),2.2,520); light((5,1,3),(0,0,0),1.2,260,'#ffb8a0'); light((2,-5,3),(0,0,0),4,140,'#8fb4ff'); light((0,3,-5),(0,0,0),3,260,'#ffffff'); camera((0,-.6,11),(0,0,.1),85)
S.render.filepath=out; bpy.ops.render.render(write_still=True)
