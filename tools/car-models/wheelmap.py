# Maps that let the game turn the wheels. For every angle: where each visible wheel point sits on its wheel.
# usage: wheelmap.py key out mode[,mode]   writes out_MODE.png (red, green: place on the wheel; blue: 1 rim, .5 tread) and out_rim.png, the rim seen face on.
from car import *
def wheelmat(R,flip,kind):
    m=bpy.data.materials.new('w');m.use_nodes=True;t=m.node_tree;N=t.nodes;L=t.links;N.clear();tc=N.new('ShaderNodeTexCoord');x=N.new('ShaderNodeSeparateXYZ');L.new(tc.outputs['Object'],x.inputs[0])
    def mth(op,a,b=None,c=None):
        n=N.new('ShaderNodeMath');n.operation=op
        for i,v in enumerate((a,b,c)):
            if v is None:continue
            if isinstance(v,(int,float)):n.inputs[i].default_value=v
            else:L.new(v,n.inputs[i])
        return n.outputs[0]
    u=mth('MULTIPLY_ADD',x.outputs[0],flip*.5/R,.5);v=mth('MULTIPLY_ADD',x.outputs[2],.5/R,.5)
    if kind=='rim':k=1.
    else:k=mth('MULTIPLY',mth('GREATER_THAN',mth('SQRT',mth('ADD',mth('MULTIPLY',x.outputs[0],x.outputs[0]),mth('MULTIPLY',x.outputs[2],x.outputs[2]))),R-.016),.5)
    c=N.new('ShaderNodeCombineColor')
    for s,a in zip(c.inputs,(u,v,k)):
        if isinstance(a,float):s.default_value=a
        else:L.new(a,s)
    e=N.new('ShaderNodeEmission');L.new(c.outputs[0],e.inputs[0]);o=N.new('ShaderNodeOutputMaterial');L.new(e.outputs[0],o.inputs[0]);return m
key,out,modes=sys.argv[1:4];s=reset();s.render.use_persistent_data=True;s.render.threads_mode='FIXED';s.render.threads=int(os.environ.get('T','4'));world(s);root,front,L=build(key);C=importlib.import_module(key).CAR;hero=key in('c199','elice')
hubs=[o for o in bpy.data.objects if o.name.startswith('hub') and o.type=='EMPTY']
# the rim, face on, in the same light
h=[o for o in hubs if o.location.x>L/2 and o.location.y>0][0];R=C['r'][1];mine=set(h.children)
for o in bpy.data.objects:
    if o.type=='MESH' and o not in mine:o.hide_render=True
c=bpy.data.cameras.new('o');c.type='ORTHO';c.ortho_scale=2*R;co=bpy.data.objects.new('o',c);bpy.context.collection.objects.link(co);s.camera=co
root.matrix_world=mathutils.Matrix.Rotation(-math.pi/2*0,4,'Z');bpy.context.view_layer.update();p=h.matrix_world.translation
# stand the car with this wheel facing the usual camera side, so the sun falls on it the same way
root.matrix_world=mathutils.Matrix.Rotation(math.pi,4,'Z');bpy.context.view_layer.update();p=h.matrix_world.translation;co.location=(p.x,p.y-3,p.z);co.rotation_euler=(math.pi/2,0,0)
s.cycles.samples=64;s.render.resolution_x=s.render.resolution_y=192;s.render.filepath=out+'_rim.png';bpy.ops.render.render(write_still=True)
# flat colours from here on
black=bpy.data.materials.new('k');black.use_nodes=True;black.node_tree.nodes.clear();e=black.node_tree.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=(0,0,0,1);q=black.node_tree.nodes.new('ShaderNodeOutputMaterial');black.node_tree.links.new(e.outputs[0],q.inputs[0])
for o in bpy.data.objects:
    if o.type=='MESH':
        o.hide_render=False
        for sl in o.material_slots:sl.material=black
for h in hubs:
    i=0 if h.location.x<L/2 else 1;R=C['r'][i];flip=1 if h.location.y>0 else -1;rim=R*(.80 if C['wheel']!='steel' else .72);of=C['tyre'][i]/2
    for o in h.children:
        if o.name.startswith('tyre'):o.material_slots[0].material=wheelmat(R,flip,'tyre')
        else:o.hide_render=True
    v,f=lathe([(.001,of-.028),(rim-.02,of-.026),(rim+.004,of-.006)]);o=mesh('cap',v,f,None,wheelmat(R,flip,'rim'));o.parent=h
s.view_settings.view_transform='Raw';s.view_settings.look='None';s.cycles.samples=1;s.cycles.use_denoising=False;s.cycles.pixel_filter_type='BOX';s.cycles.filter_width=.01;s.cycles.max_bounces=0;s.world.node_tree.nodes['Background'].inputs[1].default_value=0
cam={**(HERO if hero else TRAFFIC)};camera(s,res=cam.pop('res'),**cam)
for g in modes.split(','):
    d=float(g.strip('f'));place(root,L,d,g[0]=='f')
    for h,r in front:h.rotation_euler=(0,0,r+math.radians(d*.55)*(1 if hero else 0)*-1)
    s.render.filepath=f'{out}_{g}.png';bpy.ops.render.render(write_still=True)
