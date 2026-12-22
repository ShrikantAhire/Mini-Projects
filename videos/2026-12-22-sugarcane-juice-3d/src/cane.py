"""Sugarcane juice 3D film. usage: python3 cane.py SHOT outdir frames(a:b:step or list) [w h spp]"""
import bpy, sys, os, math, json, random, time
import numpy as np
from mathutils import Vector, Matrix, Euler
from bpy_extras.object_utils import world_to_camera_view
HERE=os.path.dirname(os.path.abspath(__file__))
FPS=24
SHOTS=dict(field=(0,3.2),cut=(3.2,7.2),cells=(7.2,11.0),press=(11.0,15.6),sieve=(15.6,18.0),drop=(18.0,19.9),inside=(19.9,27.0),glass=(27.0,30.0))
R=random.Random(7); N=np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; COL=S.collection
def ss(a,b,x):
    x=min(1,max(0,(x-a)/(b-a))); return x*x*(3-2*x)
def lerp(a,b,p): return a+(b-a)*p
def V(*a): return Vector(a)
# ---------- helpers
def mat(name,col=(.8,.8,.8),rough=.5,metal=0,coat=0,trans=0,ior=1.45,sss=0,emis=0,vcol=False,bump=0,bscale=20,transl=0,alpha=1,ssscol=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    c=(*col,1); b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.05
    b.inputs['Transmission Weight'].default_value=trans; b.inputs['IOR'].default_value=ior; b.inputs['Alpha'].default_value=alpha
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.3,.25,.08); b.inputs['Subsurface Scale'].default_value=.3
    if emis: b.inputs['Emission Color'].default_value=c; b.inputs['Emission Strength'].default_value=emis
    src=None
    if vcol:
        a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; nt.links.new(a.outputs[0],b.inputs['Base Color']); src=a.outputs[0]
    if bump:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=bscale; n.inputs['Detail'].default_value=3
        tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],n.inputs['Vector'])
        bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=bump; bu.inputs['Distance'].default_value=.05
        nt.links.new(n.outputs[0],bu.inputs['Height']); nt.links.new(bu.outputs[0],b.inputs['Normal'])
    if transl:
        t=nt.nodes.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value=c
        if src: nt.links.new(src,t.inputs[0])
        mx=nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value=transl
        out=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'); nt.links.new(b.outputs[0],mx.inputs[1]); nt.links.new(t.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],out.inputs[0])
    return m
def shell(name,edge,face,af,ae,glow=.6):
    """clean 'medical animation' membrane: transparent in the middle, coloured at grazing angles"""
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); n=nt.nodes.new; L=nt.links.new
    lw=n('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.35
    mr=n('ShaderNodeMapRange'); mr.inputs[1].default_value=0; mr.inputs[2].default_value=.8; mr.inputs[3].default_value=af; mr.inputs[4].default_value=ae; L(lw.outputs['Facing'],mr.inputs[0])
    mc=n('ShaderNodeMix'); mc.data_type='RGBA'; mc.inputs[6].default_value=(*face,1); mc.inputs[7].default_value=(*edge,1); L(lw.outputs['Facing'],mc.inputs[0])
    ge=n('ShaderNodeNewGeometry'); dt=n('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; dt.inputs[1].default_value=Vector((-.35,-.72,.60)).normalized(); L(ge.outputs['Normal'],dt.inputs[0])
    sh=n('ShaderNodeMapRange'); sh.inputs[1].default_value=-1; sh.inputs[3].default_value=glow*.45; sh.inputs[4].default_value=glow*1.35; L(dt.outputs['Value'],sh.inputs[0])
    pw=n('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=90; cl=n('ShaderNodeMath'); cl.operation='MAXIMUM'; cl.inputs[1].default_value=0; L(dt.outputs['Value'],cl.inputs[0]); L(cl.outputs[0],pw.inputs[0])
    hc=n('ShaderNodeMix'); hc.data_type='RGBA'; hc.inputs[7].default_value=(1,1,.93,1); L(pw.outputs[0],hc.inputs[0]); L(mc.outputs[2],hc.inputs[6])
    ad=n('ShaderNodeMath'); ad.operation='ADD'; L(sh.outputs[0],ad.inputs[0]); L(pw.outputs[0],ad.inputs[1]); p=n('ShaderNodeEmission'); L(hc.outputs[2],p.inputs[0]); L(ad.outputs[0],p.inputs[1])
    am=n('ShaderNodeMath'); am.operation='MAXIMUM'; L(mr.outputs[0],am.inputs[0]); L(pw.outputs[0],am.inputs[1]); mr=am
    t=n('ShaderNodeBsdfTransparent'); mx=n('ShaderNodeMixShader'); L(mr.outputs[0],mx.inputs[0]); L(t.outputs[0],mx.inputs[1]); L(p.outputs[0],mx.inputs[2])
    o=n('ShaderNodeOutputMaterial'); L(mx.outputs[0],o.inputs[0]); return m
def mesh(name,v,f,m=None,cols=None,smooth=True,ob=None):
    me=bpy.data.meshes.new(name); me.from_pydata(np.asarray(v).tolist(),[],f if isinstance(f,list) else f.tolist())
    if cols is not None:
        a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); c=np.ones((len(v),4),np.float32); c[:,:3]=cols; a.data.foreach_set('color',c.ravel())
    if smooth: me.shade_smooth()
    if m: me.materials.append(m)
    if ob:
        old=ob.data; ob.data=me; bpy.data.meshes.remove(old); return ob
    ob=bpy.data.objects.new(name,me); COL.objects.link(ob); return ob
def grid_faces(nu,nv,wrap=True):
    i=np.arange(nu-1)[:,None]; j=np.arange(nv if wrap else nv-1)[None]; k=(j+1)%nv
    return np.stack(np.broadcast_arrays(i*nv+j,i*nv+k,(i+1)*nv+k,(i+1)*nv+j),-1).reshape(-1,4)
def lathe(name,prof,m,seg=48,cols=None,ob=None):
    p=np.asarray(prof,float); th=np.linspace(0,2*np.pi,seg,endpoint=False)
    v=np.stack([p[:,0:1]*np.cos(th),p[:,0:1]*np.sin(th),np.repeat(p[:,1:2],seg,1)],-1).reshape(-1,3)
    c=None if cols is None else np.repeat(np.asarray(cols),seg,0)
    return mesh(name,v,grid_faces(len(p),seg),m,c,ob=ob)
def tubes(name,paths,rads,m,seg=6,cols=None,ob=None):
    vs=[];fs=[];cs=[];o=0
    for k,(P,r) in enumerate(zip(paths,rads)):
        P=np.asarray(P,float); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
        up=np.where(np.abs(T[:,2:3])>.9,[[1.,0,0]],[[0,0,1.]]); A=np.cross(T,up); A/=np.linalg.norm(A,axis=1)[:,None]; B=np.cross(T,A)
        th=np.linspace(0,2*np.pi,seg,endpoint=False); r=np.broadcast_to(np.asarray(r,float),(len(P),))
        v=P[:,None]+r[:,None,None]*(A[:,None]*np.cos(th)[None,:,None]+B[:,None]*np.sin(th)[None,:,None])
        vs.append(v.reshape(-1,3)); fs.append(grid_faces(len(P),seg)+o); o+=len(P)*seg
        if cols is not None: cs.append(np.tile(cols[k],(len(P)*seg,1)))
    return mesh(name,np.concatenate(vs),np.concatenate(fs),m,np.concatenate(cs) if cs else None,ob=ob)
def ball(name,r,m,sub=4,loc=(0,0,0)):
    import bmesh; b=bmesh.new(); bmesh.ops.create_icosphere(b,subdivisions=sub,radius=r); me=bpy.data.meshes.new(name); b.to_mesh(me); b.free(); me.shade_smooth()
    if m: me.materials.append(m)
    o=bpy.data.objects.new(name,me); o.location=loc; COL.objects.link(o); return o
def box(name,size,loc,m,bev=.03,rot=(0,0,0)):
    x,y,z=[s/2 for s in size]; v=[(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    o=mesh(name,v,[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]],m,smooth=False)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    o.location=loc; o.rotation_euler=rot; return o
def inst(ob,loc,rot=(0,0,0),sc=1):
    o=bpy.data.objects.new(ob.name+'i',ob.data); o.location=loc; o.rotation_euler=rot; o.scale=(sc,)*3 if not hasattr(sc,'__len__') else sc; COL.objects.link(o); return o
def area(loc,to,size,pw,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=pw; l.color=col; o=bpy.data.objects.new('a',l); o.location=loc
    o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); COL.objects.link(o); return o
def sun(d,pw,col,ang=3):
    l=bpy.data.lights.new('s','SUN'); l.energy=pw; l.color=col; l.angle=math.radians(ang); o=bpy.data.objects.new('s',l); o.rotation_euler=Vector(d).to_track_quat('-Z','Y').to_euler(); COL.objects.link(o)
def world(bottom,mid,top,st=1):
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; nt=w.node_tree; bg=next(n for n in nt.nodes if n.type=='BACKGROUND'); bg.inputs[1].default_value=st
    tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-1; r=nt.nodes.new('ShaderNodeValToRGB')
    e=r.color_ramp.elements; e[0].position=.3; e[0].color=(*bottom,1); e[1].position=.85; e[1].color=(*top,1); q=e.new(.52); q.color=(*mid,1)
    L=nt.links.new; L(tc.outputs['Generated'],sp.inputs[0]); L(sp.outputs[2],mr.inputs[0]); L(mr.outputs[0],r.inputs[0]); L(r.outputs[0],bg.inputs[0])
cd=bpy.data.cameras.new('c'); CAM=bpy.data.objects.new('c',cd); COL.objects.link(CAM); S.camera=CAM; cd.clip_start=.005; cd.clip_end=500; cd.sensor_fit='VERTICAL'; cd.sensor_height=36
def cam(loc,to,lens=50,f=None,focus=None,roll=0):
    CAM.location=loc; q=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y'); CAM.rotation_euler=(q.to_matrix()@Matrix.Rotation(roll,3,'Z')).to_euler(); cd.lens=lens
    cd.dof.use_dof=f is not None
    if f: cd.dof.aperture_fstop=f; cd.dof.focus_distance=(Vector(focus if focus is not None else to)-Vector(loc)).length
ANCH={}
JUICE=(.80,.66,.13)
def clear(name,col,ior,rough=0,bump=0,bscale=5):
    m=mat(name,col,rough,trans=1,ior=ior,bump=bump,bscale=bscale); nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); o=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL')
    lp=nt.nodes.new('ShaderNodeLightPath'); t=nt.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value=(*[.25+.75*c for c in col],1); x=nt.nodes.new('ShaderNodeMixShader'); L=nt.links.new
    mx=nt.nodes.new('ShaderNodeMath'); mx.operation='MAXIMUM'; L(lp.outputs['Is Shadow Ray'],mx.inputs[0]); L(lp.outputs['Is Diffuse Ray'],mx.inputs[1]); L(mx.outputs[0],x.inputs[0]); L(b.outputs[0],x.inputs[1]); L(t.outputs[0],x.inputs[2]); L(x.outputs[0],o.inputs[0]); return m
def juice_mat(): return mat('juice',JUICE,.12,coat=1,sss=.0,transl=.35)
def bokeh(cols,cen,spread,n=26,r=(.3,.9),em=1.2):
    ms=[mat('bk',c,1,emis=em) for c in cols]; b=ball('bk',1,ms[0],3)
    for i in range(n):
        o=ball('bk',R.uniform(*r),ms[i%len(ms)],3,[cen[k]+R.uniform(-1,1)*spread[k] for k in range(3)])
        o.visible_shadow=False; o.visible_diffuse=False
    b.location=(999,999,999)
def cane_profile(z0,z1,seglen,r,phase=0,n=14):
    """returns profile + colours for a jointed stem"""
    zs=[];rs=[];cs=[]; z=z0
    for z in np.linspace(z0,z1,int(round((z1-z0)/seglen*n))+1):
        u=((z+phase)/seglen)%1; d=min(u,1-u)
        rr=r*(1-.05*math.sin(math.pi*u)+.10*math.exp(-(d/.035)**2)-.05*math.exp(-((u-.07)/.02)**2))
        g=np.array([.30,.36,.07]) ; y=np.array([.52,.44,.10]); c=lerp(g,y,.5+.5*math.sin(u*2.6))
        c=lerp(c,np.array([.20,.08,.09]),.35*math.exp(-((u-.86)/.13)**2))
        c=lerp(c,np.array([.72,.72,.60]),.75*math.exp(-((u-.93)/.03)**2)); c=lerp(c,np.array([.20,.12,.05]),math.exp(-(d/.022)**2))
        zs.append(z);rs.append(rr);cs.append(c)
    return np.stack([rs,zs],1),np.array(cs)
# ============================================================ SHOTS: each returns update(t_local)
def field():
    world((.10,.10,.04),(1.0,.78,.42),(.25,.50,.85),1.5)
    sun((-.35,-1,-.45),8,(1,.74,.40),1.5); sun((.5,1,-.55),4.2,(1,.93,.80),25)
    st=mat('stalk',rough=.35,vcol=True,coat=.25,bump=.15,bscale=60); lf=mat('leaf',rough=.42,vcol=True,transl=.5)
    def leaf(az,z,L,w,droop,dry=False):
        n=16; u=np.linspace(0,1,n); up=.85*L*np.sin(u*1.5)*(1-.0*u); r=.03+L*.75*u**1.15; zz=z+up*.8-droop*L*u**2.6
        P=np.stack([r*math.cos(az),r*math.sin(az),zz],1); side=np.array([-math.sin(az),math.cos(az),0]); ww=w*np.sin(np.pi*(u*.93+.07))**.55*(1-u**3*.8)
        tw=np.sin(u*3+az)*.35
        rows=[]; c=[]
        for k,(o,h) in enumerate([(-1,.22),(-.12,0),(.0,-.05),(.12,0),(1,.22)]):
            q=P+side*(o*ww)[:,None]; q[:,2]+=h*ww+tw*o*ww; rows.append(q)
            base=np.array([.33,.25,.10]) if dry else np.array([.10,.24,.035])*R.uniform(.8,1.3)
            c.append(np.tile(np.array([.42,.46,.2]) if k==2 and not dry else base,(n,1)))
        return np.stack(rows,1).reshape(-1,3),grid_faces(n,5,False),np.stack(c,1).reshape(-1,3)
    vars=[]
    for k in range(5):
        H=R.uniform(2.3,2.8); p,c=cane_profile(0,H,.21,.034,R.uniform(0,.2),10); p[:,0]*=np.interp(p[:,1],[0,H*.8,H],[1.05,.95,.5])
        s=lathe('st',p,st,18,c)
        vs=[];fs=[];cs=[];o=0
        for i in range(13):
            z=H*R.uniform(.62,1.0); v,f,cc=leaf(i*2.4+R.uniform(-.4,.4),z,R.uniform(.8,1.35),R.uniform(.028,.042),R.uniform(.5,1.1)); vs.append(v);fs.append(f+o);cs.append(cc);o+=len(v)
        for i in range(4):
            v,f,cc=leaf(R.uniform(0,6.3),H*R.uniform(.35,.6),R.uniform(.5,.8),.022,1.7,True); vs.append(v);fs.append(f+o);cs.append(cc);o+=len(v)
        l=mesh('lf',np.concatenate(vs),np.concatenate(fs),lf,np.concatenate(cs)); s.location=l.location=(0,-500,0); vars.append((s,l))
    lv=[]
    def put(x,y,k,sc=1):
        a=R.uniform(0,6.3); tl=(R.uniform(-.06,.06),R.uniform(-.06,.06),a)
        for o in vars[k]:
            q=inst(o,(x,y,0),tl,sc); 
            if o.name.startswith('lf'): lv.append((q,tl,x*1.3+y))
    for row in range(-7,8):
        if row==0: continue
        for y in np.arange(-1.2,13,.30):
            x=row*.62+(.18 if row>0 else -.18)+R.uniform(-.1,.1); put(x,y+R.uniform(-.1,.1),R.randrange(5),R.uniform(.9,1.1))
    # hero stem
    p,c=cane_profile(0,3.1,.26,.05,0,22); h=lathe('hero',p,st,48,c); h.location=(.12,2.6,0)
    for o in (vars[1][1],): q=inst(o,(.12,2.6,.55),(0,0,1)); lv.append((q,(0,0,1),0))
    g=mat('soil',(.12,.07,.035),.95,bump=1,bscale=7); X,Y=np.meshgrid(np.linspace(-9,9,120),np.linspace(-3,16,120),indexing='ij'); Z=.05*np.cos(X*2*np.pi/.62)+N.normal(0,.012,X.shape)
    mesh('soil',np.stack([X,Y,Z],-1).reshape(-1,3),grid_faces(120,120,False),g)
    dl=[]
    for i in range(500):
        a=R.uniform(0,3.1); x,y=R.uniform(-2.5,2.5),R.uniform(-.5,9); L=R.uniform(.1,.3); dl.append([(x+L*u*math.cos(a),y+L*u*math.sin(a),.05+.04*math.sin(u*3)) for u in np.linspace(0,1,5)])
    tubes('litter',dl,[.006]*500,mat('dry',(.36,.26,.11),.8),4)
    def up(t):
        p=ss(-.4,3.3,t)
        for o,tl,ph in lv: o.rotation_euler=(tl[0]+.02*math.sin(t*2.2+ph),tl[1]+.025*math.sin(t*1.7+ph*1.3),tl[2])
        q=p**1.5
        cam(V(-.05,-.9,.35).lerp(V(-.12,1.62,1.32),q),V(.05,3,1.75).lerp(V(.12,2.6,1.36),ss(.1,.9,p)),lerp(24,42,q),1.6 if p>.5 else 2.8,(.12,2.6,1.3))
        ANCH['stem']=(.12,2.55,1.5)
    return up
def face_tex():
    from PIL import Image,ImageDraw,ImageFilter
    from scipy.spatial import cKDTree
    n=2048; yy,xx=np.mgrid[0:n,0:n]; x=(xx-n/2)/(n/2); y=(yy-n/2)/(n/2); r=np.hypot(x,y)
    pts=N.uniform(-1,1,(9000,2)); d,_=cKDTree(pts).query(np.stack([x,y],-1).reshape(-1,2),k=2); e=(d[:,1]-d[:,0]).reshape(n,n)
    base=np.array([.93,.88,.66])*np.ones((n,n,3)); base*=(1-.10*np.exp(-(e/.0035)**2))[...,None]; base*=(1-.12*ss_np(.6,1,r))[...,None]
    im=Image.fromarray((base*255).astype('uint8')); dr=ImageDraw.Draw(im); hb=Image.fromarray(np.full((n,n),128,'uint8')); dh=ImageDraw.Draw(hb); got=[]
    for _ in range(9000):
        rr=math.sqrt(N.random())*.95; a=N.uniform(0,6.283); md=lerp(.085,.034,ss(.45,.92,rr)); q=(rr*math.cos(a),rr*math.sin(a))
        if all((q[0]-g[0])**2+(q[1]-g[1])**2>md*md for g in got): got.append(q)
    for g in got:
        rr=math.hypot(*g); s=lerp(.021,.011,ss(.45,.92,rr))*n/2; X,Y=(g[0]+1)*n/2,(g[1]+1)*n/2
        def c(dx,dy,k,col,h=None):
            dr.ellipse([X+dx*s-k*s,Y+dy*s-k*s,X+dx*s+k*s,Y+dy*s+k*s],fill=col)
            if h: dh.ellipse([X+dx*s-k*s,Y+dy*s-k*s,X+dx*s+k*s,Y+dy*s+k*s],fill=h)
        c(0,0,1,(176,128,62),165); c(0,0,.72,(226,196,128)); c(-.35,.1,.24,(92,58,24),40); c(.35,.1,.24,(92,58,24),40); c(0,-.38,.2,(150,120,60)); c(0,.45,.13,(110,70,30),60)
    im.save('/tmp/face_%d.png'%os.getpid()); hb.filter(ImageFilter.GaussianBlur(3)).save('/tmp/faceh_%d.png'%os.getpid()); return got
def ss_np(a,b,x): x=np.clip((x-a)/(b-a),0,1); return x*x*(3-2*x)
def cut():
    world((.06,.08,.03),(.55,.62,.30),(.75,.88,.9),.55); got=face_tex()
    area((3,-4,6),(0,0,0),3,420,(1,.93,.82)); area((5,3,2.5),(0,0,0),2.5,190,(1,.85,.6)); area((-5,-3,3),(0,0,0),3,120,(.8,.95,1))
    st=mat('stalk',rough=.3,vcol=True,coat=.35,bump=.12,bscale=9)
    fm=bpy.data.materials.new('face'); fm.use_nodes=True; nt=fm.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); L=nt.links.new
    i1=nt.nodes.new('ShaderNodeTexImage'); i1.image=bpy.data.images.load('/tmp/face_%d.png'%os.getpid()); i2=nt.nodes.new('ShaderNodeTexImage'); i2.image=bpy.data.images.load('/tmp/faceh_%d.png'%os.getpid()); i2.image.colorspace_settings.name='Non-Color'
    at=nt.nodes.new('ShaderNodeVertexColor'); at.layer_name='Col'
    for i in(i1,i2): L(at.outputs[0],i.inputs[0])
    bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.6; bu.inputs['Distance'].default_value=.02; L(i2.outputs[0],bu.inputs['Height']); L(bu.outputs[0],b.inputs['Normal']); L(i1.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.22; b.inputs['Coat Weight'].default_value=.9; b.inputs['Coat Roughness'].default_value=.12; b.inputs['Subsurface Weight'].default_value=.25; b.inputs['Subsurface Radius'].default_value=(.2,.15,.05); b.inputs['Subsurface Scale'].default_value=.12
    rad=.62
    def piece(z0,z1,ph,capz):
        p,c=cane_profile(z0,z1,2.3,rad,ph,60); o=lathe('p',p,st,96,c)
        n=40; k=96; rr=np.linspace(0,1,n); th=np.linspace(0,2*np.pi,k,endpoint=False); re=p[0 if capz==z0 else -1,0]
        v=np.stack([rr[:,None]*np.cos(th)*re,rr[:,None]*np.sin(th)*re,np.full((n,k),capz)],-1).reshape(-1,3)
        uv=np.stack([.5+.5*rr[:,None]*np.cos(th)*.985,.5+.5*rr[:,None]*np.sin(th)*.985,np.zeros((n,k))],-1).reshape(-1,3)
        q=mesh('cap',v,grid_faces(n,k),fm,uv); q.parent=o; return o
    Lp=piece(-5,0,.9,0); Rp=piece(0,3.2,.9,0); 
    Lp.rotation_euler=(0,math.pi/2,0)
    juice=clear('bead',(.98,.9,.5),1.35)
    beads=[]
    for i in range(26):
        a=R.uniform(0,6.28); r=rad*.93*math.sqrt(R.random()); q=ball('bd',R.uniform(.012,.034),juice,3,(0.004,r*math.cos(a),r*math.sin(a))); q.scale=(.6,1,1); beads.append((q,R.uniform(1.2,2.6),R.uniform(0,.05)))
    wood=mat('wood',(.30,.15,.06),.55,coat=.15); nt=wood.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    wv=nt.nodes.new('ShaderNodeTexNoise'); wv.inputs['Scale'].default_value=2; wv.inputs['Detail'].default_value=6; mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.35,6,3); tc=nt.nodes.new('ShaderNodeTexCoord'); rp=nt.nodes.new('ShaderNodeValToRGB')
    rp.color_ramp.elements[0].position=.35; rp.color_ramp.elements[0].color=(.14,.06,.022,1); rp.color_ramp.elements[1].position=.7; rp.color_ramp.elements[1].color=(.46,.25,.10,1)
    nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],wv.inputs[0]); nt.links.new(wv.outputs[0],rp.inputs[0]); nt.links.new(rp.outputs[0],b.inputs['Base Color'])
    box('board',(9,4.2,.4),(0,0,-rad-.22),wood,.08)
    bokeh([(.10,.28,.04),(.25,.42,.06),(.7,.55,.15)],(-4,9,1.5),(8,2,4),30,(.5,1.3),.7); bokeh([(.10,.28,.04),(.2,.35,.06)],(-11,0,1.5),(1,6,4),14,(.5,1.3),.6)
    steel=mat('steel',(.72,.74,.76),.16,metal=1); knife=box('blade',(.035,2.6,1.25),(0,0,3),steel,.012); hd=box('hd',(.16,1.5,.32),(0,0,0),mat('hd',(.10,.04,.02),.45),.06); hd.parent=knife; hd.location=(0,-1.95,.28)
    fib=[]
    def up(t):
        tc=.8
        z=2.6-ss(.35,tc,t)**2*2.55 if t<tc else .05+ss(tc+.12,tc+.6,t)*3.4
        knife.location=(0.02,.1-.5*ss(.3,1,t),z+.02); knife.rotation_euler=(.10*(1-ss(.4,tc,t)),0,0)
        q=max(0,t-tc-.02); x=1.5*ss(0,.55,q)+.9*q; Rp.rotation_euler=Euler((0,math.pi/2,0)); 
        Rp.rotation_euler=(Matrix.Rotation(-.9*ss(0,.7,q),3,'Z')@Matrix.Rotation(2.2*q,3,'X')@Matrix.Rotation(math.pi/2,3,'Y')).to_euler(); Rp.location=(.045*(q>0)+x*1.2,3.6*ss(0,.9,q)*1.0,0)
        for o,t0,g in beads: s=max(.001,ss(t0,t0+.8,t)); o.scale=(.6*s,s,s); 
        p=ss(.95,2.5,t); z2=ss(2.2,4.15,t)
        a=V(2.6,-4.6,2.0).lerp(V(3.7,-1.1,.55),p); a=a.lerp(V(.62,-.10,.10),z2**1.4)
        cam(a,V(.1,0,0).lerp(V(0,-.02,.04),p),lerp(42,50,p),lerp(.22,1.4,z2),V(0,-.05,.1))
        g=min(got,key=lambda g:abs(g[0]+.25)+abs(g[1]-.0)); ANCH['bundle']=(.0,-g[1]*rad*.985,-g[0]*rad*.985); ANCH['rind']=(0,rad*.62,rad*.76); ANCH['pith']=(0,-rad*.45,-rad*.25)
    return up
def cells():
    from scipy.spatial import Voronoi,ConvexHull
    world((.05,.10,.02),(.45,.55,.14),(.95,.95,.55),.8)
    area((4,-5,6),(0,0,0),4,500,(1,.95,.8)); area((-5,3,2),(0,0,0),4,400,(.7,1,.5))
    g=[(i+(.5 if (j+k)%2 else 0),j*.9,k*.9) for i in range(-4,5) for j in range(-4,5) for k in range(-4,5)]; P=np.array(g,float)+N.uniform(-.16,.16,(len(g),3)); P[np.argmin((P**2).sum(1))]=0
    P*=2.0
    vo=Voronoi(P); wall=shell('wall',(.35,.62,.10),(.55,.75,.25),.03,.88,.66); vac=shell('vac',(1.0,.62,.06),(1,.80,.20),.20,.85,.94); far=shell('far',(.30,.55,.09),(.50,.66,.14),.45,1,.5)
    sug=mat('sug',(1,.95,.80),.2,emis=.75); nuc=mat('nuc',(.55,.22,.45),.35,coat=.5,emis=.15); cyt=[]
    sb=ball('sg',.05,sug,2,(0,0,-99)); obs=[]
    import bmesh; b_=bmesh.new(); bmesh.ops.create_icosphere(b_,subdivisions=5,radius=1); b_.verts.index_update(); D=np.array([v.co[:] for v in b_.verts]); F=np.array([[v.index for v in f.verts] for f in b_.faces]); b_.free()
    pairs={}
    for (p,q) in vo.ridge_points: pairs.setdefault(p,[]).append(q); pairs.setdefault(q,[]).append(p)
    for i,rg in enumerate(vo.point_region):
        c=P[i]; reg=vo.regions[rg]
        if -1 in reg or not reg or np.linalg.norm(c)>7.5 or c[1]<-1.3: continue
        nb=P[pairs[i]]-c; h=np.linalg.norm(nb,axis=1)/2; nn_=nb/(2*h[:,None]); dots=np.maximum(0,D@nn_.T)/h
        def mk(sc,m,pw): 
            rr=(dots**pw).sum(1)**(-1/pw); o=mesh('c',D*rr[:,None]*sc,F,m); o.location=c; return o
        rn=np.linalg.norm(c); near=rn<3.6
        w=mk(1.0,wall if near else far,16); obs.append((w,c,i))
        if near:
            va=mk(.86,vac,9); obs.append((va,c,i+.3)); ball('n',.15,nuc,3,c+np.array([.52,-.42,.42]))
            for _ in range(60 if rn<.1 else 14):
                d=N.normal(size=3); d/=np.linalg.norm(d); d*=.60*N.random()**.4; q=inst(sb,c+d,(0,0,0),R.uniform(.5,1.1)); cyt.append((q,c+d,R.uniform(0,6)))
    def up(t):
        for o,c,k in obs: s=1+.012*math.sin(t*3+k*1.7); o.scale=(s,s*(1+.01*math.sin(t*2.3+k)),2-s)
        for q,c,ph in cyt: q.location=(c[0]+.05*math.sin(t*1.6+ph),c[1]+.05*math.cos(t*1.3+ph*2),c[2]+.06*math.sin(t*1.1+ph*3))
        p=ss(-.3,3.0,t); a=lerp(-.55,.28,t/3.8); d=lerp(9.5,4.9,p)
        cam(V(d*math.sin(a),-d*math.cos(a),lerp(2.0,.7,p)),V(0,0,0),45,.45,V(0,-.7,0))
        ANCH['vacuole']=(-.3,-.6,-.1); ANCH['wall']=(.85,-.45,.70); ANCH['sugar']=(0.1,-.6,.2)
    return up
def metab(m,res=.05):
    mb=bpy.data.metaballs.new('mb'); mb.resolution=mb.render_resolution=res; mb.threshold=.35; o=bpy.data.objects.new('mb',mb); COL.objects.link(o); mb.materials.append(m)
    def setp(pts):
        mb.elements.clear()
        for p,r in pts: e=mb.elements.new(); e.co=p; e.radius=r
    return o,setp
def press():
    world((.05,.05,.05),(.5,.52,.45),(.95,.98,1),.55)
    area((-3,-6,6),(0,0,0),3,700,(1,.95,.85)); area((5,-4,1),(0,0,0),2.5,260,(1,.8,.5)); area((-5,2,5),(0,0,0),3,350,(.8,.92,1))
    area((-3.5,-5,-1.2),(-.8,0,-1.6),2,230,(1,.95,.8))
    steel=mat('steel',(.66,.68,.70),.22,metal=1,bump=.08,bscale=30); dark=mat('dark',(.16,.17,.18),.35,metal=1); paint=mat('paint',(.02,.20,.16),.35,coat=.6)
    pr=[]; 
    for x in np.arange(-1.7,1.701,.05): pr.append((1.0-(.045 if int(round(x/.05))%2 else 0),x))
    pr=[(.3,-1.72),(.96,-1.72)]+pr+[(.96,1.72),(.3,1.72)]
    ro=[]
    for z,s in((1.04,-1),(-1.04,1)):
        o=lathe('roll',pr,steel,120); o.data.shade_flat() if False else None
        ho=bpy.data.objects.new('e',None); COL.objects.link(ho); ho.location=(0,0,z); ho.rotation_euler=(math.pi/2,0,0); o.parent=ho
        for k in range(10):   # helical teeth make the turning readable
            a=k*math.pi/5; P=[((1.0)*math.cos(a+x*.12),(1.0)*math.sin(a+x*.12),x) for x in np.linspace(-1.68,1.68,24)]; tt=tubes('tooth',[P],[.028],steel,6); tt.parent=o
        for k in range(6): b=lathe('bolt',[(0,.0),(.09,0),(.09,.08),(0,.08)],dark,6); b.parent=o; b.location=(.62*math.cos(k*1.047),.62*math.sin(k*1.047),1.72)
        ax=lathe('ax',[(0,-2.4),(.26,-2.4),(.26,2.4),(0,2.4)],dark,32); ax.parent=o
        ro.append((o,s))
    box('back',(4.6,.25,5.2),(0,2.05,0),paint,.08)
    for x in(-1.9,1.9):
        for z in(-2.2,2.2): b=ball('rv',.13,steel,3,(x,1.9,z))
    jm=juice_mat(); 
    box('trayb',(5,3.6,.08),(-.4,0,-2.75),steel,.02); box('t1',(5,.08,.5),(-.4,-1.8,-2.55),steel,.02); box('t3',(.08,3.6,.5),(-2.9,0,-2.55),steel,.02); box('t4',(.08,3.6,.5),(2.1,0,-2.55),steel,.02)
    st=mat('stalk',rough=.35,vcol=True,coat=.4); bag=mat('bag',rough=.8,vcol=True); fibm=mat('fib',(.72,.62,.34),.8)
    v=.85; rad=.36; ys=(-1.0,0.0,1.0); canes=[None]*3; fibs=[None]; pool=[None]; _,setp=metab(jm,.05)
    fs0=[(R.choice(ys)+R.uniform(-.55,.55),R.uniform(-.11,.11),R.uniform(0,3.2),R.uniform(.25,.6),R.uniform(-1,1),R.uniform(-1,1)) for _ in range(420)]
    pt=[(R.uniform(-1.5,1.5),R.random(),R.uniform(.075,.15),R.uniform(-1,1)) for _ in range(330)]; sp=[(R.uniform(-1.4,1.4),R.random(),R.uniform(.035,.07),R.uniform(-1.4,-.2),R.uniform(.2,1.6),R.uniform(-1,1)) for _ in range(46)]
    def up(t):
        for o,s in ro: o.rotation_euler=(0,0,s*v*t*1.0)
        x=np.linspace(-4.2,3.4,190)
        for k,y0 in enumerate(ys):
            sh=v*t+k*.6; u=((x-sh)/1.5)%1; d=np.minimum(u,1-u); sq=ss_np(-.62,-.02,x); re=ss_np(.0,.5,x)
            r=rad*(1+.09*np.exp(-(d/.04)**2)); h=lerp(r,.05,sq)+re*.07; w=lerp(r,.50,sq)
            gr=np.array([.32,.38,.07]); ye=np.array([.56,.46,.10]); c=lerp(gr,ye,(.5+.5*np.sin(u*2.6))[:,None]); c=lerp(c,np.array([.72,.72,.6]),(.7*np.exp(-((u-.93)/.03)**2))[:,None]); c=lerp(c,np.array([.2,.12,.05]),np.exp(-(d/.025)**2)[:,None])
            c=lerp(c,np.array([.74,.63,.33]),ss_np(-.35,.15,x)[:,None])
            K=40; th=np.linspace(0,2*np.pi,K,endpoint=False); cr=1+.16*sq[:,None]*np.sin(th*9+np.floor((x[:,None]-sh)*7)*1.3)*1
            jj=.03*re[:,None]*np.sin(th*13+(x[:,None]-sh)*23)
            vv=np.stack([np.repeat(x[:,None],K,1),y0+w[:,None]*np.cos(th)*cr,h[:,None]*np.sin(th)*cr+jj-.25*(re*np.maximum(0,x-.6)**1.6)[:,None]],-1).reshape(-1,3)
            cc=np.repeat(c,K,0)*(1+.18*np.sin(np.tile(th*17,len(x)))*np.repeat(ss_np(-.3,.1,x),K))[:,None]
            canes[k]=mesh('cane%d'%k,vv,grid_faces(len(x),K),st,cc,ob=canes[k])
        P=[]
        for y,z,p0,L,a,b in fs0:
            xx=.12+((p0+v*t)%3.2); u=np.linspace(0,1,6); k=min(1,xx*1.6); X=xx+L*u*.9; P.append(np.stack([X,y+a*.22*u*k+.03*np.sin(u*7+a*9),z*(.5+k)+b*.26*u**1.5*k-.25*np.maximum(0,X-.6)**1.6],1))
        fibs[0]=tubes('fib',P,[.011]*len(P),fibm,4,ob=fibs[0])
        # juice: squeezed out at the nip on the feed side, hugs the lower roller, then falls
        E=[]; amt=ss(.1,.8,t)
        for i in range(17):
            y0=-1.5+3*i/16+.05*math.sin(i*5); 
            for j in range(36):
                l=(j+(t*9.5)%1)/36
                if l>amt*1.02: continue
                aa=.42; lump=1+.17*math.sin(l*17-t*19+i*2.1)+.10*math.sin(l*41-t*33+i)
                if l<aa: a=math.pi/2+.16+(l/aa)*1.42; q=(-1.03*0+1.03*math.cos(a),y0+.05*math.sin(l*9+i),-1.04+1.03*math.sin(a)); s=.155*lump
                else: k=(l-aa)/(1-aa); q=(-1.05-.10*k,y0+.05*math.sin(l*9+i)+.05*k*math.sin(t*5+i*2),-1.05-1.66*k); s=.155*lerp(1,.62,k)*lump
                E.append((q,max(.05,s)))
        for y,p0,r,vx,vz,vy in sp:
            k=((p0+t*1.3)%1)*.75; E.append(((-.35+vx*k,y+vy*.5*k,.05+vz*k-3.2*k*k),r*1.3*amt+.001))
        for i in range(34): E.append(((-.32+.05*math.sin(i*3+t*5),-1.5+i*3/33,-.02+.03*math.sin(i*1.7+t*7)),.20*amt+.001))
        setp(E)
        n=70; X,Y=np.meshgrid(np.linspace(-2.86,2.06,n),np.linspace(-1.76,1.8,n),indexing='ij'); dd=np.hypot(X+1.13,0*Y); Z=-2.62+.12*ss(0,4,t)+.05*np.exp(-dd*1.1)*np.sin(dd*13-t*16+np.sin(Y*5))+.008*np.sin(X*7+t*5+Y*4)
        pool[0]=mesh('pool',np.stack([X,Y,Z],-1).reshape(-1,3),grid_faces(n,n,False),jm,ob=pool[0])
        p=ss(-.2,4.4,t); cam(V(-5.6,-7.6,2.6).lerp(V(-4.3,-4.7,.7),p),V(-.1,0,-.35).lerp(V(-.5,-.4,-.55),p),lerp(47,44,p),.6,V(-.4,-1.2,0))
        ANCH['juice']=(-1.0,-1.25,-1.0); ANCH['roller']=(-.45,-1.5,1.9); ANCH['bag']=(1.5,-1.2,.0)
    return up
def stream(t,z0,z1,r0,r1,m,ob,cx=0,cy=0,k=0):
    z=np.linspace(z0,z1,40); u=(z0-z)/(z0-z1); r=lerp(r0,r1,u**.5)*(1+.10*np.sin(u*14-t*26+k)+.05*np.sin(u*31-t*41+k*2)); P=np.stack([cx+.03*np.sin(u*6-t*9+k)*u,cy+.03*np.cos(u*5-t*8+k)*u,z],1)
    return tubes('stream',[P],[r],m,20,ob=ob)
def sieve():
    world((.10,.07,.03),(.62,.62,.35),(.95,.95,.85),.6)
    area((-4,-4,6),(0,0,0),3,480,(1,.95,.85)); area((4,3,3),(0,0,0),3,420,(1,.82,.5)); area((3,-5,-1),(0,0,-1),2,120,(.9,1,.8))
    steel=mat('steel',(.75,.76,.78),.2,metal=1); jm=juice_mat()
    ns,nr=84,22; P=[]
    f=lambda a,r:(1.25*math.sin(a)*math.cos(r),1.25*math.sin(a)*math.sin(r),-1.05*math.cos(a)+.0)
    for i in range(ns): P.append([f(a,i*2*math.pi/ns) for a in np.linspace(.08,math.pi/2,18)])
    for j in range(1,nr): a=j/nr*math.pi/2; P.append([f(a,r) for r in np.linspace(0,2*math.pi,72)])
    tubes('mesh',P,[.008]*len(P),steel,4); tubes('rim',[[(1.27*math.cos(r),1.27*math.sin(r),0) for r in np.linspace(0,2*math.pi,80)]],[.05],steel,10); tubes('hdl',[[(1.25,0,0),(2,0,.06),(3.6,0,.2)]],[.075],steel,12)
    fm=mat('fib',rough=.75,vcol=True,transl=.2); fb=[]; 
    for i in range(520):
        rr=1.02*math.sqrt(R.random()); a=R.uniform(0,6.3); zb=-1.0*math.sqrt(max(0,1-(rr/1.22)**2)); z=zb+.06+R.uniform(0,.45)*(1-rr*.6); th=R.uniform(0,6.3); L=R.uniform(.12,.42); u=np.linspace(-.5,.5,6)
        q=np.stack([rr*math.cos(a)+L*u*math.cos(th),rr*math.sin(a)+L*u*math.sin(th),z+.06*np.sin(u*5+i)+R.uniform(-.1,.1)*u],1); s=np.minimum(1,1.12*np.sqrt(np.clip(1-(q[:,2]/1.05)**2,.02,1))/np.maximum(1e-6,np.hypot(q[:,0],q[:,1]))); q[:,:2]*=s[:,None]; fb.append(q)
    cs=[np.array([.74,.64,.36])*R.uniform(.65,1.15) for _ in fb]; tubes('fibres',fb,[R.uniform(.007,.017) for _ in fb],fm,5,cs)
    pr=[(0,-3.75),(1.05,-3.75),(1.2,-3.6),(1.32,-2.9),(1.34,-2.35),(1.4,-2.3),(1.38,-2.27),(1.30,-2.33),(1.28,-2.9),(1.15,-3.55),(0,-3.6)]
    g=clear('glass',(1,1,1),1.3); lathe('jug',pr,g,80)
    wood=mat('wood',(.33,.17,.07),.5,coat=.2,bump=.2,bscale=3); box('tb',(14,14,.3),(0,0,-3.92),wood,.05)
    bokeh([(.12,.30,.05),(.35,.45,.08),(.8,.55,.15)],(3,10,0),(9,2,6),34,(.5,1.4),.7)
    ob=[None,None,None]; _,setp=metab(jm,.035); dr=[(.62*math.sqrt(R.random()),R.uniform(0,6.3),R.random(),R.uniform(.05,.085)) for _ in range(150)]
    def up(t):
        ob[0]=stream(t,2.6,-.55,.20,.13,jm,ob[0])
        lv=-2.95+.35*ss(-.5,3,t); n=60; rr=np.linspace(0,1.291,24); Z=lv+.03*np.exp(-rr*1.2)*np.sin(rr*18-t*22); ob[1]=lathe('lvl',[(.0001,-3.62),(1.0,-3.615),(1.165,-3.55),(1.29,-2.9)]+[(r,z) for r,z in zip(rr[::-1],Z[::-1])],jm,80,ob=ob[1])
        pud=[(r,-.62+.05*math.sin(r*16-t*24)*math.exp(-r*2)-(0 if r<.8 else 0)) for r in np.linspace(0,.96,24)]; ob[2]=lathe('pud',pud,jm,64,ob=ob[2])
        PP=[];RR=[]
        for i in range(30):
            a=i*2.4; r=.66*math.sqrt((i+.5)/30); z0=-1.03*math.sqrt(1-(r/1.25)**2)-.01; u=np.linspace(0,1,34); q=r*(1-.45*u**.7); z=lerp(z0,lv,u); w=.02*np.sin(u*7-t*9+i)
            PP.append(np.stack([q*math.cos(a)+w,q*math.sin(a)+.02*np.cos(u*6-t*8+i)*u,z],1)); RR.append(lerp(.052,.024,u**.5)*(1+.32*np.sin(u*15-t*27+i*1.9)+.15*np.sin(u*37-t*40+i))*(1 if i%3 else np.clip(1.3*np.sin(u*9-t*16+i)+.9,.03,1.1)))
        ob.append(None) if len(ob)<4 else None; ob[3]=tubes('strands',PP,RR,jm,10,ob=ob[3])
        E=[]
        for i in range(70): a=i*2.4; r=.74*math.sqrt(i/70); E.append(((r*math.cos(a),r*math.sin(a),-1.05*math.sqrt(1-(r/1.25)**2)-.01-.02*math.sin(t*8+i)),.17))
        setp(E)
        p=ss(0,2.4,t); a=lerp(-.35,.15,t/2.4); d=lerp(7.4,7.0,p); cam(V(d*math.sin(a),-d*math.cos(a),lerp(3.3,.6,p)),V(.05,0,lerp(-.35,-1.45,p)),lerp(56,46,p),.35,V(0,-.9,-.6)); ANCH['fibre']=(-.55,-.5,-.45); ANCH['clean']=(0.25,-.5,-1.9)
    return up
def drop():
    world((.16,.13,.02),(.80,.72,.22),(1,.98,.80),.7)
    area((-3,-2,5),(0,0,0),2,260,(1,.97,.9)); area((4,2,1),(0,0,0),2.4,260,(1,.8,.4)); area((-4,3,-2),(0,0,0),2,120,(.6,1,.4))
    m=clear('drop',(1,.74,.14),1.34); steel=mat('steel',(.7,.71,.73),.18,metal=1)
    tubes('sp',[[(0,2.9,3.3),(0,1.6,3.0),(0,.5,2.65),(0,.05,2.25),(0,0,1.99)]],[.34],steel,40)
    bokeh([(.06,.20,.03),(.22,.36,.05),(.9,.65,.18),(.12,.30,.05)],(0,10,0),(7,2,8),46,(.5,1.5),1.0)
    dots=[]; dm=mat('dt',(1,.93,.6),.3,emis=1.6); d0=ball('dt',.007,dm,2,(0,0,99))
    for _ in range(90):
        d=N.normal(size=3); d/=np.linalg.norm(d); d*=.62*N.random()**.33; dots.append((inst(d0,d,(0,0,0),R.uniform(.6,1.6)),d))
    lathe('tip',[(.0001,1.975),(.30,1.975),(.345,1.99),(.35,2.05)],steel,40); ob=[None,None]
    def up(t):
        th=np.linspace(0,math.pi,70); tb=.55
        if t<tb:   # hanging, necking
            k=ss(-.6,tb,t); c=lerp(1.45,.62,k); r=lerp(.45,.72,k); z=c-r*np.cos(th); neck=np.linspace(c+r*.9,1.96,20)
            a=th[th<math.pi*.70]; ze=c-r*np.cos(a); re=r*np.sin(a); nz=np.linspace(ze[-1],1.99,26)[1:]; u=(nz-ze[-1])/(1.99-ze[-1]); nw=lerp(.30,.035,ss(.35,1,k)); w=re[-1]; h=(1-u)**3*w+3*u*(1-u)**2*(w*.45)+3*u*u*(1-u)*nw*.9+u**3*.30
            pr=list(zip(re,ze))+list(zip(h,nz)); pr[0]=(0.0001,pr[0][1]); cen=c; ob[0]=lathe('drop',pr,m,72,ob=ob[0])
        else:
            q=t-tb; cen=.62-1.5*(q**2)*.55-.25*q; w=.16*math.exp(-q*1.6)*math.cos(q*11); rr=.74*(1+w*(1.5*np.cos(th)**2-.5)); tail=.5*math.exp(-q*7)*np.exp(-((math.pi-th)/.28)**2); pr=[(max(1e-4,a),cen-b) for a,b in zip(rr*np.sin(th),rr*np.cos(th)-tail)]
            ob[0]=lathe('drop',pr,m,72,ob=ob[0])
            res=[(max(1e-4,.30*math.sin(x)),1.97-.22*(1+.3*math.sin(q*14)*math.exp(-q*3))*math.cos(x)) for x in np.linspace(0,math.pi/2,16)]; ob[1]=lathe('rem',res,m,40,ob=ob[1])
        for o,d in dots: a=t*.8; o.location=(d[0]*math.cos(a)-d[1]*math.sin(a),d[0]*math.sin(a)+d[1]*math.cos(a),cen+d[2])
        p=ss(.5,1.9,t); d=math.exp(lerp(math.log(6.3),math.log(.86),p**1.8)); cam(V(-.4*(1-p),-d,cen+.35*(1-p)),V(0,0,cen+.12*(1-p)),50,lerp(.35,1.5,p),V(0,-.55,cen)); ANCH['drop']=(.0,-.5,cen)
    return up
def fogmat(name,col,rough=.25,fog=(1.0,.66,.10),near=5,far=17,emis=0):
    m=mat(name,col,rough,coat=.5,emis=emis); nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); o=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'); c=nt.nodes.new('ShaderNodeCameraData'); r=nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=near; r.inputs[2].default_value=far
    e=nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(*fog,1); e.inputs[1].default_value=.95; x=nt.nodes.new('ShaderNodeMixShader'); L=nt.links.new; L(c.outputs['View Distance'],r.inputs[0]); L(r.outputs[0],x.inputs[0]); L(b.outputs[0],x.inputs[1]); L(e.outputs[0],x.inputs[2]); L(x.outputs[0],o.inputs[0]); return m
def inside():
    world((.72,.40,.03),(1.0,.66,.10),(1,.86,.36),.95); sun((.4,.6,-1),3.2,(1,.97,.9),8)
    D=json.load(open(HERE+'/mol.json')); CM={'O':fogmat('O',(.80,.035,.03)),'H':fogmat('H',(.92,.92,.92)),'C':fogmat('C',(.055,.06,.07))}; bm=fogmat('bond',(.55,.55,.55)); RAD={'O':.40,'H':.27,'C':.43}
    import bmesh
    def mol(k,rs=1):
        d=D[k]; vs=[];fs=[];mi=[];o=0; b=bmesh.new(); bmesh.ops.create_icosphere(b,subdivisions=3,radius=1); sv=np.array([v.co[:] for v in b.verts]); b.verts.index_update(); sf=[[v.index for v in f.verts] for f in b.faces]; b.free(); A=np.array([a[1:] for a in d['a']]); ax=np.linalg.svd(A-A.mean(0))[2]; ax=ax*(1 if np.linalg.det(ax)>0 else np.array([[1],[1],[-1]])); A=(A-A.mean(0))@ax.T; A=A[:,[0,2,1]]*np.array([1,-1,1])
        for a,q in zip(d['a'],A): vs.append(sv*RAD[a[0]]*rs+q); fs+=[[i+o for i in f] for f in sf]; mi+=[list(CM).index(a[0])]*len(sf); o+=len(sv)
        for i,j in d['b']:
            t=A[j]-A[i]; L=np.linalg.norm(t); t/=L; u=np.cross(t,[0,0,1] if abs(t[2])<.9 else [1,0,0]); u/=np.linalg.norm(u); w=np.cross(t,u); th=np.linspace(0,2*np.pi,12,endpoint=False); c=.13*(np.outer(np.cos(th),u)+np.outer(np.sin(th),w)); vs.append(np.concatenate([A[i]+c,A[j]+c])); fs+=[[o+q,o+(q+1)%12,o+12+(q+1)%12,o+12+q] for q in range(12)]; mi+=[3]*12; o+=24
        ob=mesh(k,np.concatenate(vs),fs); [ob.data.materials.append(x) for x in (*CM.values(),bm)]; ob.data.polygons.foreach_set('material_index',mi); return ob
    H={}
    # stations down the lens axis (+y): name, centre, scale, time in focus
    ST=[('water',(-.12,5,.1),.40,1.7),('sucrose',(0,11,.05),.17,3.2),('glucose',(-.26,17,.50),.145,4.0),('fructose',(.22,18.0,-.34),.145,4.45),('potassium',(-.30,24,.42),.22,5.2),('caffeic',(.04,25.2,-.28),.145,5.95)]
    for n,l,s,_ in ST:
        o=ball(n,1.0,fogmat('K',(.42,.12,.78)),4) if n=='potassium' else mol(n,1.55 if n=='water' else 1); o.location=l; o.scale=(s,)*3; H[n]=(o,Vector(l))
    wt=mol('water',1.55); wt.location=(0,-99,0); ws=[]; hc=[np.array(s[1]) for s in ST]
    def clear(p):  # keep a clean lens corridor
        return all(np.linalg.norm(p-h)>1.25 for h in hc) and math.hypot(p[0],p[2])>.62
    while len(ws)<1000:
        p=np.array([N.uniform(-5,5),N.uniform(1.0,40),N.uniform(-7,7)])
        if clear(p): ws.append((inst(wt,p,N.uniform(0,6.3,3),R.uniform(.17,.20)),p,N.uniform(-.7,.7,3),R.uniform(0,6)))
    su=H['sucrose'][0]; far=[]
    for i in range(14): 
        while True:
            p=np.array([N.uniform(-4,4),N.uniform(5,34),N.uniform(-6,6)])
            if clear(p) and math.hypot(p[0],p[2])>1.2: break
        far.append((inst(su,p,N.uniform(0,6.3,3),.17),p,N.uniform(-.3,.3,3),R.uniform(0,6)))
    from scipy.interpolate import PchipInterpolator as PI
    cy=PI([0,.7,1.3,1.9,2.5,3.1,3.9,4.9,5.5,6.2,7.2],[.2,1.7,2.6,7.1,7.8,13.7,14.1,20.3,20.8,21.5,22.0]); fo=PI([0,.7,1.3,1.9,2.6,3.05,3.4,3.8,4.2,5.0,5.5,6.0,7.2],[4.8,5,5.3,10.9,11,16.9,17,18,18,23.9,24,25.2,25.2])
    cx=PI([-1,2.8,4.6,5.6,7,8.2,10.4,11.6,13.4,40],[0,0,.85,.85,0,0,1.0,1.0,0,0])
    def up(t):
        for o,p,w,ph in ws+far: o.location=(p[0]+.12*math.sin(t*1.7+ph),p[1]+.1*math.cos(t*1.4+ph),p[2]+.12*math.sin(t*1.9+ph*2)); o.rotation_euler=tuple(ph+w*t*1.6)
        H['water'][0].rotation_euler=(.15*math.sin(t),.2,.4*math.sin(t*.8)); H['sucrose'][0].rotation_euler=(.25,.75+.10*(t-2),.45*(t-2)); H['glucose'][0].rotation_euler=(.35,.2,.5*(t-3.2)); H['fructose'][0].rotation_euler=(.3,-.2,.5*(t-3.8)); H['caffeic'][0].rotation_euler=(.35,.22,.35*(t-6))
        y=float(cy(t)); f=float(fo(t)); X=float(cx(y)); cam(V(X+.10*math.sin(t*.9),y,.14*math.cos(t*.7)),V(.05*math.sin(t)+X*.55,y+8,0),42,.22,V(0,f,0),roll=.05*math.sin(t*.8))
        for n,l,s,_ in ST: ANCH[n]=tuple(H[n][1])
    return up
def glass():
    world((.12,.09,.04),(.70,.72,.38),(1,1,.92),.65)
    area((-4,-3,5),(0,0,1),2.5,420,(1,.96,.88)); area((4,3,4),(0,0,1),3,520,(1,.85,.55)); area((4,-4,1.5),(0,0,1),2,110,(.85,1,.8))
    g=clear('glass',(1,1,1),1.42); jm=juice_mat(); wood=mat('wood',(.36,.19,.08),.45,coat=.25,bump=.25,bscale=3)
    R0=lambda z:.72+.16*z/2.5
    out=[(0.0001,0),(.70,0),(.73,.04)]+[(R0(z),z) for z in np.linspace(.1,2.5,12)]+[(R0(2.5)-.03,2.53)]+[(R0(z)-.06,z) for z in np.linspace(2.48,.2,12)]+[(.58,.16),(.0001,.15)]
    lathe('tumbler',out,g,96); box('tb',(20,20,.3),(0,0,-.151),wood,.05)
    ice=clear('ice',(.97,1,1),1.31,.03,.25,5); ic=[]
    for i,(x,y,r) in enumerate([(-.24,-.18,.3),(.25,-.08,1.1),(-.02,.30,2.0)]): b=box('ice',(.44,.44,.44),(x,y,2.1),ice,.07,(.3*r,.5*r,r)); ic.append((b,x,y,r))
    # lime wheel on the rim
    lg=mat('lime',(.12,.34,.03),.35,coat=.4); lf=mat('limef',rough=.2,vcol=True,coat=.8,transl=.35); n,k=30,96; rr=np.linspace(0.001,1,n); th=np.linspace(0,2*np.pi,k,endpoint=False); s=np.abs(((th/(2*np.pi)*9)%1)-.5)*2; c=np.zeros((n,k,3)); c[:]=[.42,.62,.10]; c*=1+.12*np.sin(rr[:,None,None]*40+th[None,:,None]*30); pit=(s[None]>1-.10/np.maximum(rr[:,None],.1))|(rr[:,None]>.88)|(rr[:,None]<.07); c[pit]=[.80,.86,.55]; c[rr>.955]=[.10,.32,.02]
    hub=bpy.data.objects.new('lh',None); COL.objects.link(hub); hub.location=(.80,-.12,2.62); hub.rotation_euler=(math.pi/2-.12,0,-.45)
    for z,fl in((.045,1),(-.045,-1)): o=mesh('lm',np.stack([.44*rr[:,None]*np.cos(th),.44*rr[:,None]*np.sin(th),np.full((n,k),z)],-1).reshape(-1,3),grid_faces(n,k),lf,c.reshape(-1,3)); o.parent=hub
    o=lathe('lr',[(.44,-.045),(.452,0),(.44,.045)],lg,96); o.parent=hub
    st=mat('stalk',rough=.35,vcol=True,coat=.35); pf=mat('pf',(.90,.84,.58),.4,coat=.5,bump=.5,bscale=25)
    for i,(x,y,a,L) in enumerate([(-1.75,1.0,.25,2.9),(-1.25,1.45,-.12,3.3),(1.7,1.5,-.2,3.0)]):
        p,cc=cane_profile(0,L,.95,.26,i*.3,40); o=lathe('cs',p,st,48,cc); o.location=(x,y,0); o.rotation_euler=(.0,a,0); q=lathe('cp',[(.0001,L+.012),(p[-1,0]*.95,L+.01),(p[-1,0],L-.01)],pf,48); q.parent=o
    p,cc=cane_profile(0,1.5,.95,.24,.3,40)
    for x,y,rz in((-1.35,-.55,.5),(1.45,-.35,2.35)):
        o=lathe('cl',p,st,48,cc); o.location=(x,y,.25); o.rotation_euler=(math.pi/2-.0,0,rz); q=lathe('cp',[(.0001,1.512),(.225,1.51),(.24,1.49)],pf,48); q.parent=o; q=lathe('cp',[(.0001,-.012),(.225,-.01),(.24,.01)],pf,48); q.parent=o
    bokeh([(.10,.28,.04),(.30,.45,.07),(.9,.65,.2)],(0,11,3),(8,2,6),40,(.5,1.5),.8)
    fo=mat('foam',(.86,.82,.50),.35,coat=.4); fb=[]; f0=ball('fb',1,fo,2,(0,0,-99))
    for _ in range(420): a=R.uniform(0,6.3); q=math.sqrt(R.random()) if R.random()<.45 else R.uniform(.7,.93); fb.append((inst(f0,(0,0,0)),a,q,R.uniform(.010,.030),R.uniform(0,.4)))
    ob=[None,None]
    def up(t):
        lv=lerp(1.35,2.26,ss(-.5,1.15,t)); ri=lambda z:R0(z)-.052
        zz=np.linspace(.17,lv,14); top=np.linspace(ri(lv),.0001,20); am=1-ss(1.0,1.6,t); Z=lv+.035*am*np.sin(top*20-t*24)*np.exp(-top*1.5); ob[0]=lathe('fill',[(.0001,.13),(.57,.135)]+[(ri(z),z) for z in zz[1:]]+list(zip(top,Z)),jm,96,ob=ob[0])
        if t<1.25:
            z0=5.2 if t<.95 else lerp(5.2,lv,ss(.95,1.25,t)); ob[1]=stream(t,z0,lv-.03,.12,.075,jm,ob[1],-.05,-.05)
        elif ob[1]: ob[1].hide_render=True
        for b,x,y,r in ic: b.location=(x,y,lv-.02+.03*math.sin(t*4+r*3)*(am+.25)); b.rotation_euler=(.3*r+.05*math.sin(t*3+r),.5*r+.05*math.cos(t*2.6+r),r+.1*t)
        for o,a,q,s,j in fb: rr=q*(ri(lv)-.03); o.location=(rr*math.cos(a+.1*t),rr*math.sin(a+.1*t),lv+s*.3+.0); o.scale=(s,)*3
        a=lerp(-.30,.16,t/3); d=lerp(7.6,6.7,ss(0,3,t)); cam(V(d*math.sin(a),-d*math.cos(a),3.3),V(0,0,lerp(1.95,1.75,ss(0,3,t))),46,.28,V(0,-.7,1.6)); ANCH['glass']=(0,-.8,1.2)
    return up
if __name__=='__main__':
    shot,out,fr=sys.argv[1:4]; w,h,spp=(list(map(int,sys.argv[4:7]))+[0,0,0])[:3] if len(sys.argv)>4 else (720,1280,16)
    a,b=SHOTS[shot]; n=round((b-a)*FPS)
    if ':' in fr: x=fr.split(':'); fs=range(int(x[0]),min(n,int(x[1]) if x[1] else n),int(x[2]) if len(x)>2 else 1)
    else: fs=[int(x) for x in fr.split(',')]
    up=globals()[shot](); os.makedirs(out,exist_ok=True)
    r=S.render; r.engine='CYCLES'; r.resolution_x=w; r.resolution_y=h; c=S.cycles; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.08; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.max_bounces=11; c.diffuse_bounces=2; c.glossy_bounces=3; c.transmission_bounces=11; c.transparent_max_bounces=10; c.sample_clamp_indirect=4; c.sample_clamp_direct=12; c.caustics_reflective=False; c.caustics_refractive=False; c.blur_glossy=.5; r.use_persistent_data=True
    S.view_settings.view_transform='Khronos PBR Neutral'; S.view_settings.exposure=dict(field=.35,cells=0,inside=.1,press=.3).get(shot,.4)
    r.image_settings.file_format='PNG'; 
    if os.environ.get('THREADS'): r.threads_mode='FIXED'; r.threads=int(os.environ['THREADS'])
    for f in fs:
        path=f'{out}/{shot}_{f:04d}.png'
        if os.path.exists(path) and not os.environ.get('FORCE'): continue
        t0=time.time(); up(f/FPS); bpy.context.view_layer.update()
        json.dump({k:[*world_to_camera_view(S,CAM,Vector(v))] for k,v in ANCH.items()},open(f'{out}/{shot}_{f:04d}.json','w'))
        r.filepath=path+'.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(path+'.tmp.png',path); print('FRAME',shot,f,round(time.time()-t0,1),flush=True)
