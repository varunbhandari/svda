import sys;sys.argv=['x']
src=open('proc.py').read().split("P=resamp(L,2.0)")[0];exec(src)
near={k:np.array(v) for k,v in J['near'].items()}
def pick(e,inner,names):   # neighbour road whose far part continues straightest
  best=None
  for k in names:
    for v in(near[k],near[k][::-1]):
      if np.hypot(*(v[0]-e))<25:
        q=resamp(v,2.)
        if len(q)<15:continue
        a=e-inner;b=q[14]-q[0];c=a@b/np.hypot(*a)/np.hypot(*b);print(k,'cos',round(c,2),len(q)*2)
        if best is None or c>best[0]:best=(c,q)
  return best[1]
t=pick(L[0],resamp(L,2.)[10],['Schueren Road1','Saddle Peak Road3']+[k for k in near if 'Saddle' in k or 'Schueren' in k])
b=pick(L[-1],resamp(L,2.)[-11],[k for k in near if 'Mulh' in k])
top=t[3:75][::-1];bot=b[3:90];S0=len(top)*2
Q=np.r_[top,resamp(L,2.)[2:-2],bot]
P=resamp(Q,2.0);P=np.c_[gf(P[:,0],1.5),gf(P[:,1],1.5)]
off=np.arange(-9,9.01,.5)
for it in range(2):
  T,N=nor(P);h=np.stack([H(P[:,0]+N[:,0]*o,P[:,1]+N[:,1]*o) for o in off],1);sl=np.gradient(h,.5,axis=1)
  c=np.arange(-4,4.01,.5);cost=[]
  for k in c:
    m=(off>=k-3.3)&(off<=k+3.3);S=sl[:,m];cost.append(np.abs(S-np.median(S,1)[:,None]).mean(1)+.012*np.abs(k))
  C=gf(np.stack(cost,1),6,axis=0);k=gf(c[C.argmin(1)],6)
  P=resamp(P+N*k[:,None],2.0);P=np.c_[gf(P[:,0],2.),gf(P[:,1],2.)]
P=resamp(P,2.0);T,N=nor(P);n=len(P)
z1=np.mean([H(P[:,0]+N[:,0]*o,P[:,1]+N[:,1]*o) for o in(-1.5,0,1.5)],0);z=gf(z1,.7)
off=np.arange(-3,3.01,.5);h=np.stack([H(P[:,0]+N[:,0]*o,P[:,1]+N[:,1]*o) for o in off],1)
bank=gf(np.clip((h*off).sum(1)/(off**2).sum(),-.12,.12),3)
d0=np.hypot(*(P-L[0]).T).argmin();d1=np.hypot(*(P-L[-1]).T).argmin()
print('n',n,'stunt idx',d0,d1,(d1-d0)*2)
th=np.unwrap(np.arctan2(T[:,1],T[:,0]));kap=gf(np.gradient(th)/2,2.5);print('minR',1/np.abs(kap).max())
# max strip extents
O=np.array([5.6,7.5,10.5,14.5,19]);ext=np.full((n,2),19.)
for i in range(n):
  D2=P-P[i];dist=np.hypot(*D2.T);m=(np.abs(np.arange(n)-i)>25)&(dist<42);lat=D2@N[i]
  for sd,sg in((0,-1),(1,1)):
    mm=m&(lat*sg>0)
    if mm.any():ext[i,sd]=min(ext[i,sd],dist[mm].min()/2)
    kk=-kap[i]*sg          # right normal: left-turn(+) centre is on the left
    if kk>0:ext[i,sd]=min(ext[i,sd],.8/kk)
from scipy.ndimage import minimum_filter1d as mf
for sd in(0,1):ext[:,sd]=gf(mf(ext[:,sd],5),2)
print('ext min',ext.min())
ox,oy=np.round(P.mean(0));rec=[]
for i in range(n):
  r=[round(P[i,0]-ox,2),round(z[i],3),round(-(P[i,1]-oy),2),round(bank[i],4)]
  for sd,sg in((0,-1),(1,1)):
    e=ext[i,sd];oo=np.where(O<=5.6,O,5.6+(O-5.6)*(e-5.6)/(19-5.6)) if e>5.6 else O*e/19
    hh=H(P[i,0]+N[i,0]*oo*sg,P[i,1]+N[i,1]*oo*sg)-z[i];hh[0]=np.clip(hh[0],bank[i]*sg*3.9-.35,bank[i]*sg*3.9+.35)
    r+=[round(e,1)]+[round(v,2) for v in hh]
  rec.append(r)
import os;out=os.path.dirname(os.path.abspath(__file__))+'/../'
w=lambda f,a:open(out+f,'w').write('[\n'+',\n'.join(json.dumps(x,separators=(',',':')) for x in a)+'\n]\n')
w('road.json',rec)
G=12;x0,x1=P[:,0].min()-420,P[:,0].max()+420;y0,y1=P[:,1].min()-420,P[:,1].max()+420
xs=np.arange(x0,x1,G);ys=np.arange(y1,y0,-G);Zs=gaussian_filter(Z,3)
g=map_coordinates(Zs,np.meshgrid(Y0-ys,xs-X0,indexing='ij'),order=1,mode='nearest')
w('terrain.json',[[G,round(x0-ox,2),round(-(y1-oy),2),len(xs),len(ys)]]+np.round(g,1).tolist())
A=np.load('far8.npz');B=np.load('far7.npz');res=float(A['res']);F=np.r_[A['z'],B['z']];F[F<-100]=0;F=gaussian_filter(F.astype(float),1)[::3,::3]
w('backdrop.json',[[res*3,round(float(A['x0'])-ox,1),round(-(float(A['y0'])-oy),1),F.shape[1],F.shape[0]]]+np.round(F).astype(int).tolist())
json.dump(dict(first=int(d0),last=int(d1)),open('idx.json','w'))
print(g.shape,F.shape,ox,oy)
np.savez('final.npz',P=P,z=z,z1=z1,kap=kap,bank=bank)
# lidar cross-check: map elevation change in feet
print('ft',z[d0]*3.28084,z[d1]*3.28084,'miles',(d1-d0)*2/1609.34,'bank',np.abs(bank).max())
gg=np.gradient(gf(z,4))/2;print('grade',gg.min(),gg.max())
i=np.argmax(np.where(np.arange(n)>d0+20,gg,0)[:d1-300]);print('dip idx',i,'mi from Mulholland',(d1-i)*2/1609.34)
