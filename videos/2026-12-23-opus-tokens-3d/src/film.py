"""Opus token film. usage: film.py SHOT outdir frames(a:b:step or list) [w h spp]"""
import bpy, bmesh, sys, os, math, json, random, time, numpy as np
from mathutils import Vector as V, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view
W = os.environ['WORK']; FPS = 24
SHOTS = dict(flood=(0, 3.8), ratio=(3.8, 8.6), clear=(8.6, 13.2), press=(13.2, 18.7), dial=(18.7, 21.2), price=(21.2, 24.6), end=(24.6, 28))
R = random.Random(7); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection; ANCH = {}
def ss(a, b, x): x = min(1, max(0, (x-a)/(b-a))); return x*x*(3-2*x)
def lerp(a, b, p): return a+(b-a)*p
def back(p): p = min(1, max(0, p)); return 1+2.6*(p-1)**3+1.6*(p-1)**2
def mat(c, rough=.4, metal=0, coat=0, emis=0):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); i = b.inputs
    i['Base Color'].default_value = i['Emission Color'].default_value = (*c, 1); i['Roughness'].default_value = rough; i['Metallic'].default_value = metal; i['Coat Weight'].default_value = coat; i['Emission Strength'].default_value = emis
    m['b'] = 1; return m
def glow(m, e): next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = e
def obj(me, m, loc=(0, 0, 0)):
    if m and not me.materials: me.materials.append(m)
    o = bpy.data.objects.new('o', me); o.location = loc; COL.objects.link(o); return o
def cube(size, m, bev=.04, seg=2):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=size, verts=b.verts)
    bmesh.ops.bevel(b, geom=b.edges[:], offset=bev, segments=seg, affect='EDGES', profile=.5); me = bpy.data.meshes.new('c'); b.to_mesh(me); me.shade_smooth(); me.materials.append(m); return me
def cyl(r, d, m, n=64, bev=.03, loc=(0, 0, 0)):
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r, radius2=r, depth=d)
    if bev: bmesh.ops.bevel(b, geom=[e for e in b.edges if abs(e.verts[0].co.z-e.verts[1].co.z) < 1e-4], offset=bev, segments=2, affect='EDGES')
    me = bpy.data.meshes.new('y'); b.to_mesh(me); me.shade_smooth(); return obj(me, m, loc)
CORAL = [mat(c, .32, 0, .35, .10) for c in ((.80, .13, .035), (.90, .22, .05), (.58, .07, .025))]
WHITE = mat((1, .93, .80), .4, 0, 0, 3.2); NAVY = mat((.02, .06, .09), .42, .4, .1); STEEL = mat((.45, .52, .56), .24, 1); CYAN = mat((.10, .85, .90), .4, 0, 0, 5); CREAM = mat((.93, .90, .82), .4, 0, .4); INK = mat((.02, .03, .04), .35, 0, .4)
s = .30; TOK = [cube((s, s, s), m, .045) for m in CORAL]; TOKW = cube((s, s, s), WHITE, .045)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.010, .030, .045, 1)
def area(loc, to, e, size, c):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.size = size; l.color = c; o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (V(to)-V(loc)).to_track_quat('-Z', 'Y').to_euler(); COL.objects.link(o); return l
area((-5, -6, 8), (0, 0, .8), 1100, 4, (1, .90, .78)); area((5, 6, 5), (0, 0, 1), 1300, 4, (.30, .80, 1)); area((6, -6, 3), (0, 0, 1), 260, 5, (.6, .85, 1))
cd = bpy.data.cameras.new('cam'); CAM = bpy.data.objects.new('cam', cd); COL.objects.link(CAM); S.camera = CAM
def cam(p, to, lens, shake=0, t=0, fs=.0):
    p = V(p)+V((math.sin(t*61), math.sin(t*73+1), math.sin(t*67+2)))*shake; CAM.location = p; CAM.rotation_euler = (V(to)-p).to_track_quat('-Z', 'Y').to_euler(); cd.lens = lens
    cd.dof.use_dof = fs > 0; cd.dof.aperture_fstop = fs or 8; cd.dof.focus_distance = (V(to)-p).length
def tray():
    obj(cube((5.2, 5.2, .5), NAVY, .08), None, (0, 0, -.25)); obj(cube((5.26, 5.26, .05), CYAN, .02), None, (0, 0, -.30))
def pedestal():
    obj(cube((.9, .9, .9), CREAM, .05), None, (0, 0, .45)); P = bpy.data.objects.new('p', None); COL.objects.link(P); P.location = (0, 0, .9)
    a = [obj(cube((1.0, .16, .66), INK, .05), None, (0, 0, .34)), obj(cube((1.0, .18, .16), CREAM, .03), None, (0, 0, .76))]
    me = bpy.data.meshes.new('t'); me.from_pydata([(-.13, -.10, .19), (.19, -.10, .35), (-.13, -.10, .51)], [], [(0, 1, 2)]); a.append(obj(me, WHITE))
    for i in range(4): o = obj(cube((.11, .19, .165), INK, .01), None, (-.36+i*.24, 0, .76)); o.rotation_euler = (0, .35, 0); a.append(o)
    for o in a: o.parent = P
    return P
def tokens(npz):
    A = np.load(f'{W}/{npz}.npz')['a']; O = [obj(TOK[R.randrange(3)], None) for _ in range(A.shape[1])]
    def play(f, k=1):
        f = min(max(f, 0), len(A)-1); i = int(f); j = min(i+1, len(A)-1); u = f-i
        for n, o in enumerate(O):
            p = A[i, n, :3]*(1-u)+A[j, n, :3]*u; o.matrix_world = Matrix.Diagonal((1, 1, k, 1)) @ Matrix.LocRotScale(V(p), Quaternion(A[i, n, 3:]), None)
    return A, O, play
def whites(A, O):
    P = A[95, :, :3]; c = sorted((i for i in range(len(P)) if P[i, 1] < -.6 and abs(P[i, 0]) < 1.9), key=lambda i: -P[i, 2]); pick = []
    for i in c:
        if all(np.linalg.norm(P[i]-P[j]) > .95 for j in pick): pick.append(i)
        if len(pick) == 4: break
    return pick
def flood():
    tray(); P = pedestal(); A, O, play = tokens('flood')
    def up(t):
        play(16+t*FPS*.92); p = ss(0, 3.8, t); cam((lerp(-1.6, .9, p), lerp(-7.2, -9.4, p), lerp(2.0, 4.2, p)), (0, 0, lerp(1.5, 1.15, p)), 37, .018*ss(.2, .9, t)*(1-ss(2, 3.2, t)), t, 2.8)
    return up
def ratio():
    tray(); pedestal(); A, O, play = tokens('flood'); pk = whites(A, O); play(97); b = V(A[97, pk[0], :3])
    for i in pk: O[i].data = TOKW
    def up(t):
        glow(WHITE, .6+3.2*ss(.1, .5, t)); p = ss(.9, 4.6, t); q = V((b.x+.35, b.y-2.1, b.z+1.5))
        ANCH['white'] = tuple(b); cam(q.lerp(V((2.6, -8.9, 5.6)), p), b.lerp(V((0, 0, .7)), p), 37, 0, 0, 2.2)
    return up
def clear():
    tray(); pedestal(); A, O, play = tokens('flood')
    for i in whites(A, O): O[i].data = TOKW
    b = bmesh.new(); me = bpy.data.meshes.new('r'); n = 96; vs = []
    for k in range(n): a = 6.28319*k/n; vs += [(math.cos(a)*r, math.sin(a)*r, z) for r, z in ((.97, 0), (1, .035), (1.03, 0))]
    me.from_pydata(vs, [], [(3*k+q, 3*k+q+1, 3*((k+1) % n)+q+1, 3*((k+1) % n)+q) for k in range(n) for q in (0, 1)]); ring = obj(me, CYAN)
    T = 1.75; stay = [i for i in range(len(O)) if A[-1, i, 2] > -.2]
    def up(t):
        f = 98+max(0, t-T)*FPS*.85; play(f); e = 1-ss(T+1.3, T+1.7, t)
        for i in stay: O[i].scale = (e,)*3
        r = .55+4.2*min(1, max(0, f-99)/26)**1.25; ring.hide_render = not (T < t < T+1.25); ring.scale = (r, r, 3); ring.location.z = .06
        p = ss(0, 4.6, t); cam((lerp(2.6, -1.4, p), lerp(-8.9, -8.2, p), lerp(5.6, 2.9, p)), (0, 0, lerp(.7, .95, p)), 37, .05*math.exp(-max(0, t-T)*4)*(t > T), t, 3.5); ANCH['file'] = (.35, 0, 1.6)
    return up
def press():
    A, O, play = tokens('press'); obj(cube((3.4, 3.4, .5), NAVY, .08), None, (0, 0, -.25)); obj(cube((3.46, 3.46, .05), CYAN, .02), None, (0, 0, -.30))
    for x in (-1.42, 1.42): cyl(.13, 9, STEEL, 32, 0, (x, .9, 4.4))
    H = bpy.data.objects.new('h', None); COL.objects.link(H)
    for me, z in ((cube((2.5, 2.5, .34), STEEL, .05), .17), (cube((3.2, 1.0, .5), NAVY, .06), .6), (cube((2.52, 2.52, .05), CYAN, .02), .40)): o = obj(me, None, (0, .0 if z < .5 else .4, z)); o.parent = H
    c = cyl(.5, 6, STEEL, 48, .02, (0, .4, 3.8)); c.parent = H
    SL = obj(cube((2.24, 2.24, .44), CORAL[1], .07, 3), None, (0, 0, .225))
    top = float(np.percentile(A[-1, :, 2], 99.5))+.17; K = .13
    def up(t):
        d = min(1, max(0, (t-2.5)/.75))**2.2; k = lerp(1, K, d); z = lerp(top+1.3, top, ss(1.5, 2.5, t)) if t < 2.5 else top*k
        z += 2.6*ss(3.6, 4.5, t); play(89, k); H.location.z = z; SL.hide_render = d < 1
        for o in O: o.hide_render = d >= 1
        for m in CORAL: glow(m, .10+1.6*d*(1-.75*ss(3.6, 5.1, t)))
        p = ss(0, 5.5, t); hit = t-3.25; cam((lerp(3.0, -1.6, p), lerp(-8.6, -5.6, ss(2.9, 5.3, t)), lerp(3.6, 2.2, ss(2.9, 5.3, t))), (0, 0, lerp(1.7, .75, ss(2.3, 4.4, t))), 37, .07*math.exp(-hit*6)*(hit > 0), t, 3.2); ANCH['slab'] = (0, -1.1, .25)
    return up
ANG = [210, 150, 90, 30, -30]
def dial():
    obj(cube((7, .4, 11), NAVY, .05), None, (0, .55, 0)); K = bpy.data.objects.new('k', None); COL.objects.link(K); K.rotation_euler = (math.pi/2, 0, 0); G = bpy.data.objects.new('g', None); COL.objects.link(G); G.parent = K
    b = cyl(1.18, .16, INK, 96, .03, (0, 0, -.28)); b.parent = K
    k = cyl(.92, .6, STEEL, 96, .08); k.parent = G; f = cyl(.74, .05, CREAM, 96, .015, (0, 0, .31)); f.parent = G
    for i in range(36): a = 6.28319*i/36; o = obj(cube((.05, .06, .46), STEEL, .012), None, (.93*math.cos(a), .93*math.sin(a), 0)); o.rotation_euler = (0, 0, a); o.parent = G
    pt = obj(cube((.46, .10, .06), CORAL[0], .02), None, (.42, 0, .35)); pt.parent = G; L = []
    for i, a in enumerate(ANG):
        a = math.radians(a); m = mat(((.10, .85, .90), (.10, .85, .90), (.95, .75, .2), (.95, .45, .12), (.95, .16, .08))[i], .4, 0, 0, 0); o = cyl(.11, .10, m, 32, .02, (1.48*math.cos(a), 1.48*math.sin(a), -.2)); o.parent = K; L.append(m); ANCH[f'n{i}'] = (1.95*math.cos(a), 0, 1.95*math.sin(a))
    D = [(R.uniform(-1.9, 1.9), R.uniform(-1.6, .1), R.uniform(0, 9), R.uniform(2.6, 4.2), R.uniform(0, 6), R.random()) for _ in range(150)]; T = [obj(TOK[i % 3], None) for i in range(len(D))]
    def up(t):
        q = back(ss(1.0, 2.0, t)) if t > 1.0 else 0; lev = 4*(1-q); G.rotation_euler.z = math.radians(-30+60*4*q)
        for i, m in enumerate(L): glow(m, 6 if i <= lev+.35 else .05)
        for o, (x, y, z, v, r, u) in zip(T, D):
            zz = 4.5-((z+v*t) % 9); near = abs(x) < 1.55 and abs(zz) < 1.75; o.location = (x, y-.6 if not near else .1, zz); o.scale = (0 if near else ss(0, .12, max(.05, .9*lev/4)-u+.12),)*3; o.rotation_euler = (r+t*2, r*2+t, r)
        cam((lerp(-.9, .5, ss(0, 2.5, t)), lerp(-7.6, -6.9, ss(0, 2.5, t)), .4), (0, 0, .42), 38, 0, 0, 3.5)
    return up
def price():
    obj(cube((4.4, 2.6, .4), NAVY, .08), None, (0, 0, -.2)); obj(cube((4.46, 2.66, .05), CYAN, .02), None, (0, 0, -.25)); a = obj(cube((.72, .72, .72), CREAM, .08, 3), None); B = [obj(cube((.72, .72, .72), CORAL[i % 2], .08, 3), None) for i in range(5)]
    def up(t):
        p = back((t-.0)/.35+.3); a.location = (-1.0, 0, .37); a.scale = (p,)*3
        for i, o in enumerate(B): q = (t-.55-i*.24)/.26; o.scale = (min(1, max(0, q*3)),)*3; o.location = (1.0, 0, .37+.735*i+2.2*(1-min(1, max(0, q)))**2); o.rotation_euler.z = .05*math.sin(i*2.1)
        ANCH['in'] = (-1.0, 0, .9); ANCH['out'] = (1.0, 0, 4.1); p = ss(0, 3.4, t); cam((lerp(-2.6, 1.2, p), -9.0, lerp(1.9, 3.0, p)), (0, 0, 2.35), 36, 0, 0, 4)
    return up
def end():
    tray(); P = pedestal(); c = obj(TOKW, None); H = [(R.uniform(-2.3, 2.3), R.uniform(-2.2, 2.2), R.uniform(0, 6)) for _ in range(16)]
    for x, y, r in H:
        if max(abs(x), abs(y)) > 1: o = obj(TOK[R.randrange(3)], None, (x, y, .15)); o.rotation_euler = (0, 0, r)
    def up(t):
        glow(WHITE, 3.5); c.location = (0, 0, 2.35+.07*math.sin(t*3)); c.scale = (1.5,)*3; c.rotation_euler = (.6, .4+t, t*1.4); P.rotation_euler.z = .12*math.sin(t*1.2)
        a = lerp(-.5, .15, ss(0, 3.4, t)); cam((7.0*math.sin(a), -7.0*math.cos(a), 2.7), (0, 0, 2.35), 38, 0, 0, 2.8)
    return up
if __name__ == '__main__':
    shot, out, fr = sys.argv[1:4]; w_, h, spp = map(int, sys.argv[4:7]); a, b = SHOTS[shot]; n = round(b*FPS)-round(a*FPS)
    if ':' in fr: x = fr.split(':'); fs = range(int(x[0]), min(n, int(x[1])), int(x[2]) if len(x) > 2 else 1)
    else: fs = [int(x) for x in fr.split(',')]
    up = globals()[shot](); os.makedirs(out, exist_ok=True); r = S.render; r.engine = 'CYCLES'; r.resolution_x = w_; r.resolution_y = h; c = S.cycles; c.samples = spp; c.use_adaptive_sampling = False; c.use_denoising = True; c.denoising_prefilter = 'FAST'; c.denoising_quality = 'FAST'; r.film_transparent = True; r.image_settings.color_mode = 'RGBA'; c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 2; c.diffuse_bounces = 1; c.glossy_bounces = 1; c.transmission_bounces = 0; c.sample_clamp_indirect = 3; c.sample_clamp_direct = 12; c.caustics_reflective = c.caustics_refractive = False; r.use_persistent_data = True
    S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - High Contrast'; S.view_settings.exposure = .15; r.image_settings.file_format = 'PNG'; r.threads_mode = 'FIXED'; r.threads = 1
    for f in fs:
        path = f'{out}/{shot}_{f:04d}.png'
        if os.path.exists(path) and not os.environ.get('FORCE'): continue
        t0 = time.time(); up(f/FPS); bpy.context.view_layer.update(); json.dump({k: [*world_to_camera_view(S, CAM, V(v))] for k, v in ANCH.items()}, open(path[:-4]+'.json', 'w'))
        r.filepath = path+'.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(path+'.tmp.png', path); print('FRAME', shot, f, round(time.time()-t0, 1), flush=True)
