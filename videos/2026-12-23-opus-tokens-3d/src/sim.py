"""Bakes the cube physics once, so render processes only play it back. usage: sim.py flood|press out.npz"""
import bpy, sys, math, random, numpy as np
drive = lambda f: None
kind, out = sys.argv[1:3]; R = random.Random(5); FPS = 24
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = FPS
bpy.ops.rigidbody.world_add(); rw = S.rigidbody_world; rw.substeps_per_frame = 6; rw.solver_iterations = 12
def box(loc, size, typ, kin=False, fr=.5):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.rigidbody.object_add(type=typ); b = o.rigid_body; b.collision_shape = 'BOX'; b.friction = fr; b.kinematic = kin; b.use_margin = True; b.collision_margin = .004; return o
s = .30
if kind == 'flood':
    N, NF = 800, 165; SW = 100                      # shockwave starts at frame 100
    box((0, 0, -.25), (5.2, 5.2, .5), 'PASSIVE'); box((0, 0, .45), (.9, .9, .9), 'PASSIVE'); box((0, 0, 1.45), (1.0, .3, 1.0), 'PASSIVE')
    wl = [box(p, z, 'PASSIVE', True) for p, z in (((2.8, 0, 4), (.4, 6, 8)), ((-2.8, 0, 4), (.4, 6, 8)), ((0, 2.8, 4), (6, .4, 8)), ((0, -2.8, 4), (6, .4, 8)))]
    K = 14; ring = [box((0, 0, -20-k), (.25, 2.2, 3), 'PASSIVE', True, .1) for k in range(K)]
    def drive(f):
        if f < SW: return
        for o in wl: o.location.z = -40
        r = .55+4.2*min(1, (f-SW)/26)**1.25
        for k, o in enumerate(ring): t = k*6.28319/K; o.location = (r*math.cos(t), r*math.sin(t), 1.55 if f < SW+30 else -30); o.rotation_euler = (0, 0, t)
    P = [(R.uniform(-1.9, 1.9), R.uniform(-1.9, 1.9), 1.6+i*.026) for i in range(N)]
else:
    N, NF = 330, 90
    box((0, 0, -.25), (3, 3, .5), 'PASSIVE')
    for p, z in (((1.25, 0, 4), (.3, 3, 8)), ((-1.25, 0, 4), (.3, 3, 8)), ((0, 1.25, 4), (3, .3, 8)), ((0, -1.25, 4), (3, .3, 8))): box(p, z, 'PASSIVE')
    P = [(R.uniform(-.85, .85), R.uniform(-.85, .85), .3+i*.022) for i in range(N)]
cs = []
for p in P:
    o = box(p, (s, s, s), 'ACTIVE'); o.rotation_euler = [R.uniform(0, 6) for _ in range(3)]; o.rigid_body.mass = .2; o.rigid_body.restitution = .15; cs.append(o)
rw.point_cache.frame_end = NF; S.frame_end = NF
A = np.zeros((NF, N, 7), np.float32)
for f in range(1, NF+1):
    drive(f); S.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
    for i, o in enumerate(cs): m = o.evaluated_get(dg).matrix_world; A[f-1, i, :3] = m.translation; A[f-1, i, 3:] = m.to_quaternion()
np.savez_compressed(out, a=A); print(kind, 'mean z', [round(float(A[f, :, 2].mean()), 2) for f in range(0, NF, 20)], 'max z end', A[-1, :, 2].max())
