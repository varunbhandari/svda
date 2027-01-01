# Ray traces one car from the game camera at each angle. usage: render.py car.npz out deg,deg samples
import bpy,sys,math,numpy as np,mathutils
V=mathutils.Vector
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.render.film_transparent=True;s.cycles.use_denoising=True;s.cycles.max_bounces=7;s.cycles.transparent_max_bounces=6;s.cycles.caustics_reflective=False;s.cycles.caustics_refractive=False;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';return s
def mesh(name,v,f,n=None,mat=None):
    m=bpy.data.meshes.new(name);m.from_pydata([],[],[]);m.vertices.add(len(v));m.vertices.foreach_set('co',np.asarray(v,np.float32).ravel());k=len(f[0]);m.loops.add(len(f)*k);m.loops.foreach_set('vertex_index',np.asarray(f,np.int32).ravel());m.polygons.add(len(f));m.polygons.foreach_set('loop_start',np.arange(0,len(f)*k,k,dtype=np.int32));m.update(calc_edges=True);m.validate()
    m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool))
    if n is not None:m.normals_split_custom_set_from_vertices(np.asarray(n,np.float32))
    o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
    if mat:m.materials.append(mat)
    return o
def mat(name,base=(.5,.5,.5),metal=0,rough=.4,coat=0,coatr=.03,emit=None,es=0,trans=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*base,1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough;b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=coatr
    if emit:b.inputs['Emission Color'].default_value=(*emit,1);b.inputs['Emission Strength'].default_value=es
    return m
def world(s,sun=(-.6,-.62,.72),strength=3.2): # late-day canyon light: blue sky, pale horizon, dark hills, sun behind the camera's shoulder
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;t=w.node_tree;N=t.nodes;L=t.links;tc=N.new('ShaderNodeTexCoord');sep=N.new('ShaderNodeSeparateXYZ');L.new(tc.outputs['Generated'],sep.inputs[0]);noise=N.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=5;L.new(tc.outputs['Generated'],noise.inputs['Vector']);mul=N.new('ShaderNodeMath');mul.operation='MULTIPLY_ADD';mul.inputs[1].default_value=-.16;mul.inputs[2].default_value=.08;L.new(noise.outputs['Fac'],mul.inputs[0]);add=N.new('ShaderNodeMath');L.new(sep.outputs['Z'],add.inputs[0]);L.new(mul.outputs[0],add.inputs[1])
    r=N.new('ShaderNodeValToRGB');m=N.new('ShaderNodeMapRange');m.inputs['From Min'].default_value=-1;L.new(add.outputs[0],m.inputs[0]);L.new(m.outputs[0],r.inputs[0]);e=r.color_ramp.elements;e[0].position=0;e[0].color=(.10,.095,.09,1);e[1].position=1;e[1].color=(.20,.32,.52,1)
    for p,c in((.49,(.13,.12,.105,1)),(.505,(.055,.06,.035,1)),(.553,(.085,.09,.05,1)),(.57,(.95,.93,.88,1)),(.64,(.72,.77,.82,1)),(.78,(.36,.48,.64,1))):q=e.new(p);q.color=c
    L.new(r.outputs[0],N['Background'].inputs[0]);N['Background'].inputs[1].default_value=1.2
    d=bpy.data.lights.new('sun','SUN');d.energy=strength;d.angle=.03;d.color=(1,.9,.76);o=bpy.data.objects.new('sun',d);o.rotation_euler=V(sun).to_track_quat('Z','Y').to_euler();bpy.context.collection.objects.link(o)
    g=mesh('ground',[(-40,-40,0),(40,-40,0),(40,40,0),(-40,40,0)],[(0,1,2,3)],mat=mat('asphalt',(.10,.098,.095),rough=.85));g.visible_camera=False
def camera(s,dist,eye,W,H,foot,res): # picture plane stands at y=0, camera on the +x... car points to -Y... see place()
    c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);s.camera=o;o.location=(0,-dist,eye);o.rotation_euler=(math.pi/2,0,0);c.sensor_fit='HORIZONTAL';c.sensor_width=36;c.lens=36*dist/W;c.shift_x=0;c.shift_y=((H/2-foot)-eye)/W;s.render.resolution_x=int(round(W*res));s.render.resolution_y=int(round(H*res));s.render.resolution_percentage=100;c.clip_start=.05
def place(o,L,deg,facing=False): # stand the car so its middle is half a length behind the picture plane
    # model axes: u back from the nose, y to the car's left?, z up
    a=math.radians(deg);r=mathutils.Matrix.Rotation(-a,4,'Z');base=mathutils.Matrix(((0,1,0,0),(-1,0,0,L/2),(0,0,1,0),(0,0,0,1))) # nose away from the camera
    if facing:base=mathutils.Matrix(((0,-1,0,0),(1,0,0,-L/2),(0,0,1,0),(0,0,0,1)))
    o.matrix_world=mathutils.Matrix.Translation((0,L/2,0))@r@base
if __name__=='__main__':
    npz,out,degs,smp=sys.argv[1:5];s=reset();s.cycles.samples=int(smp);world(s);d=np.load(npz);p=mat('paint',(.50,.515,.535),.85,.34,1);o=mesh('body',d['v'],d['f'],d['n'],p);L=float(d['v'][:,0].max());camera(s,4.5,1.35,4,1.7,.25,200)
    for i,g in enumerate(degs.split(',')):place(o,L,float(g));s.render.filepath=f'{out}{i}.png';bpy.ops.render.render(write_still=True)
