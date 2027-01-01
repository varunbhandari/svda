# usage: car.py key out mode[,mode] samples   mode = degrees, 'f'+degrees for facing us, or 'side' for the menu picture
import importlib,os
from render import *
def decal_paint(m,end,side,front,LEN,zg):
    t=m.node_tree;N=t.nodes;L=t.links;p=N['Principled BSDF'];out=N['Material Output'];tc=N.new('ShaderNodeTexCoord');xyz=N.new('ShaderNodeSeparateXYZ');L.new(tc.outputs['Object'],xyz.inputs[0]);nrm=N.new('ShaderNodeSeparateXYZ');L.new(tc.outputs['Normal'],nrm.inputs[0])
    def mth(op,a,b=None,c=None):
        n=N.new('ShaderNodeMath');n.operation=op
        for i,v in enumerate((a,b,c)):
            if v is None:continue
            if isinstance(v,(int,float)):n.inputs[i].default_value=v
            else:L.new(v,n.inputs[i])
        return n.outputs[0]
    def img(f,u,v):
        c=N.new('ShaderNodeCombineXYZ');L.new(u,c.inputs[0]);L.new(v,c.inputs[1]);n=N.new('ShaderNodeTexImage');n.image=bpy.data.images.load(os.path.abspath(f));n.extension='CLIP';n.interpolation='Cubic';L.new(c.outputs[0],n.inputs[0]);return n
    U,Y,Z=xyz.outputs;ve=mth('MULTIPLY_ADD',Z,447.6/920,27/920);ye=mth('MULTIPLY_ADD',Y,447.6/1100,.5);yf=mth('MULTIPLY_ADD',Y,-447.6/1100,.5)
    e=img(end,ye,ve);fr=img(front or end,yf,ve);sd=img(side,mth('MULTIPLY_ADD',U,290.7/1500,43/1500),mth('MULTIPLY_ADD',Z,290.7/540,0.))
    if not front:fr=None
    gate=mth('MAXIMUM',mth('GREATER_THAN',Z,zg),mth('GREATER_THAN',mth('ABSOLUTE',mth('SUBTRACT',U,LEN/2)),LEN/2-.62))
    isS=mth('GREATER_THAN',mth('ABSOLUTE',nrm.outputs[1]),.66);isF=mth('LESS_THAN',nrm.outputs[0],0.)
    def mix(fac,a,b,kind):
        n=N.new('ShaderNodeMix');n.data_type=kind;L.new(fac,n.inputs[0]);o=[i for i in n.inputs if i.type==('RGBA' if kind=='RGBA' else 'VALUE')][(0 if kind=='RGBA' else 1):]
        for s,v in zip(o,(a,b)):
            if isinstance(v,(int,float)):s.default_value=v
            else:L.new(v,s)
        return [q for q in n.outputs if q.type==('RGBA' if kind=='RGBA' else 'VALUE')][0]
    ca=mix(isF,e.outputs[0],fr.outputs[0] if fr else e.outputs[0],'RGBA');aa=mix(isF,e.outputs[1],fr.outputs[1] if fr else 0.,'FLOAT');aa=mth('MULTIPLY',aa,gate);c=mix(isS,ca,sd.outputs[0],'RGBA');a=mix(isS,aa,sd.outputs[1],'FLOAT')
    q=N.new('ShaderNodeBsdfPrincipled');L.new(c,q.inputs['Base Color']);q.inputs['Roughness'].default_value=.07;q.inputs['IOR'].default_value=1.5;L.new(c,q.inputs['Emission Color']);q.inputs['Emission Strength'].default_value=.12
    ms=N.new('ShaderNodeMixShader');L.new(a,ms.inputs[0]);L.new(p.outputs[0],ms.inputs[1]);L.new(q.outputs[0],ms.inputs[2]);L.new(ms.outputs[0],out.inputs[0])
def lathe(prof,n=72): # profile of (radius, offset along the axle)
    p=np.array(prof);a=np.linspace(0,2*math.pi,n,endpoint=False);v=np.array([(r*math.cos(t),o,r*math.sin(t)) for t in a for r,o in p]);k=len(p);f=[(i*k+j,i*k+j+1,((i+1)%n)*k+j+1,((i+1)%n)*k+j) for i in range(n) for j in range(k-1)];return v,f
def bar(a,b,w0,w1,d0,d1,back=.03): # a spoke: from hub to rim, radius/angle ends
    (r0,t0,o0),(r1,t1,o1)=a,b;p=np.array([r0*math.cos(t0),0,r0*math.sin(t0)]);q=np.array([r1*math.cos(t1),0,r1*math.sin(t1)]);e=(q-p)/np.linalg.norm(q-p);s=np.array([-e[2],0,e[0]]);y=np.array([0,1,0]);v=[]
    for c,w,o in((p,w0,o0),(q,w1,o1)):v+=[c-s*w+y*(o-back),c-s*w*.75+y*o,c+s*w*.75+y*o,c+s*w+y*(o-back)]
    return np.array(v),[(0,1,5,4),(1,2,6,5),(2,3,7,6),(0,4,7,3),(0,3,2,1),(4,5,6,7)]
def wheel(style,R,w,M):
    rim=R*(.80 if style!='steel' else .72);o=w/2;parts=[('tyre',*lathe([(rim-.008,o-.03),(rim+.006,o-.004),(rim+.02,o+.002),(R-.035,o+.004),(R-.012,o-.008),(R,o-.028),(R,-o+.028),(R-.012,-o+.008),(rim,-o)]),M['rubber']),
      ('lip',*lathe([(rim-.045,o-.07),(rim-.022,o-.03),(rim-.014,o-.008),(rim,o-.004),(rim+.004,o-.012)]),M['rim']),('barrel',*lathe([(rim-.02,o-.03),(rim-.035,-o+.02)]),M['dark']),('back',*lathe([(0.001,-.01),(rim-.03,-.01)]),M['dark']),('disc',*lathe([(.05,o-.10),(rim*.72,o-.10)]),M['disc']),('hub',*lathe([(.001,o-.022),(.028,o-.024),(.036,o-.034),(.062,o-.040),(.07,o-.07)]),M['rim'])]
    sp=[]
    T=lambda i,n:i/n*2*math.pi+math.pi/2
    if style=='mesh':
        for i in range(10):
            t=T(i,10)
            for s in(1,-1):sp+=[bar((.055,t,o-.045),(rim*.60,t+s*.10,o-.045),.010,.007,0,0),bar((rim*.60,t+s*.10,o-.045),(rim-.016,t+s*.30,o-.02),.007,.008,0,0)]
    elif style=='five':
        for i in range(5):
            for s in(1,-1):sp.append(bar((.05,T(i,5)+s*.22,o-.045),(rim-.014,T(i,5)+s*.17,o-.02),.014,.011,0,0))
    elif style=='three':
        for i in range(3):sp.append(bar((.03,T(i,3),o-.04),(rim-.012,T(i,3),o-.022),.055,.034,0,0))
    elif style=='blade':
        for i in range(5):sp.append(bar((.03,T(i,5),o-.04),(rim-.012,T(i,5)+.06,o-.02),.03,.052,0,0))
    else:
        for i in range(8):sp.append(bar((.03,T(i,8),o-.05),(rim-.012,T(i,8),o-.03),.02,.026,0,0))
    V_,F_,k=[],[],0
    for v,f in sp:V_.append(v);F_+=[tuple(x+k for x in q) for q in f];k+=len(v)
    parts.append(('spokes',np.vstack(V_),F_,M['rim']));return parts
def ellipsoid(c,r,n=28,m=18,clip=None):
    v=[];
    for i in range(m+1):
        for j in range(n):
            a,b=math.pi*i/m,2*math.pi*j/n;p=[math.sin(a)*math.cos(b),math.sin(a)*math.sin(b),math.cos(a)];p=[math.copysign(abs(x)**.8,x) for x in p];x=min(p[0],clip) if clip is not None else p[0];v.append((c[0]+r[0]*x,c[1]+r[1]*p[1],c[2]+r[2]*p[2]))
    return np.array(v),[(i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n) for i in range(m) for j in range(n)]
def build(key):
    m=importlib.import_module(key);C=m.CAR;solids=m.build();dec=m.decals();L=m.L
    M=dict(rubber=mat('rubber',(.016,.016,.017),rough=.72),rim=mat('rim',C.get('rimc',(.55,.56,.57)),.9,.28),black=mat('black',(.014,.014,.016),rough=.25,coat=.5),dark=mat('dark',(.012,.012,.013),rough=.8),disc=mat('disc',(.16,.155,.15),.8,.4),chrome=mat('chrome',(.75,.75,.76),1,.12),glass=mat('mglass',(.10,.12,.14),.9,.06),plastic=mat('plastic',(.02,.02,.022),rough=.45))
    P=mat('paint',C['paint'],C['metal'],C['rough'],1);body=mat('body',C['paint'],C['metal'],C['rough'],1);decal_paint(body,dec[0],dec[1],dec[2] if len(dec)>2 else None,L,C.get('zgate',.84));root=bpy.data.objects.new('car',None);bpy.context.collection.objects.link(root);front=[]
    def add(name,v,f,mt,parent=root,smooth=True):
        o=mesh(name,v,f,None,mt);o.parent=parent
        if not smooth:o.data.polygons.foreach_set('use_smooth',np.zeros(len(o.data.polygons),bool))
        return o
    M['fabric']=mat('fabric',C.get('top',(.30,.035,.028)),rough=.75);M['body']=body;M['paint']=P
    for v,f,n,mt in solids:mesh('solid',v,f,n,M[mt]).parent=root
    for i,(u,z) in enumerate(C['wheels']):
        for s in(1,-1):
            h=bpy.data.objects.new('hub',None);bpy.context.collection.objects.link(h);h.parent=root;h.location=(u,s*C['track'][i],C['r'][i]);h.rotation_euler=(0,0,0 if s>0 else math.pi)
            if i==0:front.append((h,0 if s>0 else math.pi))
            for name,a,q,mt in wheel(C['wheel'],C['r'][i],C['tyre'][i],M):add(name,a,q,mt,h,name not in('spokes',))
    for (u,y,z) in C['mirrors']:
        for s in(1,-1):
            sc=C.get('mirror',(.075,.105,.062));add('mir',*ellipsoid((u,s*y,z),sc,clip=.45),C.get('mirmat') and M['plastic'] or P);add('mg',*ellipsoid((u+sc[0]*.455,s*y,z),(.004,sc[1]*.80,sc[2]*.78)),M['glass']);add('arm',*ellipsoid((u-.01,s*(y-.12),z-.05),(.035,.12,.018)),M['plastic'])
    for (y,z,ry,rz) in C.get('pipes',[]):
        for s in(1,-1):
            for prof,mt in(([(1.,-.14),(1.,.0),(.93,.006),(.84,.0),(.82,-.12)],'chrome'),([(.83,-.05),(.001,-.05)],'dark')):
                a,q=lathe(prof,40);a=np.stack([L-C.get('pipein',.03)+a[:,1],s*y+a[:,0]*ry,z+a[:,2]*rz],1);add('pipe',a,q,M[mt])
    for e in C.get('extra',[]):add('x',*e(ellipsoid,lathe),M[e.__doc__ or 'plastic'])
    return root,front,L
HERO=dict(dist=4.5,eye=1.35,W=4,H=1.6,foot=.25,res=260);TRAFFIC=dict(dist=10,eye=1.6,W=5.4,H=2.15,foot=.08,res=150);SIDE=dict(dist=14,eye=.9,W=5.16,H=1.8,foot=.02,res=290.7)
if __name__=='__main__':
    key,out,modes,smp=sys.argv[1:5];k=float(sys.argv[5]) if len(sys.argv)>5 else 1;s=reset();s.cycles.samples=int(smp);s.render.use_persistent_data=True;s.render.threads_mode='FIXED';s.render.threads=int(os.environ.get('T','4'));world(s);root,front,L=build(key)
    hero=key in('c199','elice')
    for g in modes.split(','):
        if g=='side':
            cam={**SIDE};camera(s,res=cam.pop('res')*k,**cam);root.matrix_world=mathutils.Matrix.Translation((0,1,0))@mathutils.Matrix(((1,0,0,-L/2),(0,1,0,0),(0,0,1,0),(0,0,0,1)))@mathutils.Matrix.Diagonal((1,1,1,1))
        else:
            cam={**(HERO if hero else TRAFFIC)};camera(s,res=cam.pop('res')*k,**cam);d=float(g.strip('f'));place(root,L,d,g[0]=='f')
            for h,r in front:h.rotation_euler=(0,0,r+math.radians(d*.55)*(1 if hero else 0)*-1)
        s.render.filepath=f'{out}_{g}.png';bpy.ops.render.render(write_still=True)
