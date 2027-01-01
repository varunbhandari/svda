import numpy as np,json
from scipy.ndimage import map_coordinates,gaussian_filter1d as gf,gaussian_filter
from scipy.interpolate import splprep,splev
J=json.load(open('line.json'));L=np.array(J['line'])
D=np.load('near8.npz');Z=D['z'].astype(float);X0,Y0=float(D['x0']),float(D['y0'])
def H(x,y):return map_coordinates(Z,[Y0-np.asarray(y)-.5,np.asarray(x)-X0-.5],order=1,mode='nearest')
def resamp(P,ds):
  s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))];n=int(round(s[-1]/ds));t=np.linspace(0,s[-1],n+1);return np.c_[np.interp(t,s,P[:,0]),np.interp(t,s,P[:,1])]
def nor(P):
  T=np.gradient(P,axis=0);T/=np.hypot(*T.T)[:,None];return T,np.c_[T[:,1],-T[:,0]] # right normal
P=resamp(L,2.0);P=np.c_[gf(P[:,0],1.5),gf(P[:,1],1.5)]
# refine centre to the flat bench seen in lidar
off=np.arange(-9,9.01,.5);tot=[]
for it in range(2):
  T,N=nor(P)
  h=np.stack([H(P[:,0]+N[:,0]*o,P[:,1]+N[:,1]*o) for o in off],1)
  sl=np.gradient(h,.5,axis=1);rough=np.abs(np.gradient(sl,.5,axis=1))
  c=np.arange(-4,4.01,.5);cost=[]
  for k in c:
    m=(off>=k-3.3)&(off<=k+3.3);S=sl[:,m];cost.append(np.abs(S-np.median(S,1)[:,None]).mean(1)+.012*np.abs(k))
  C=gf(np.stack(cost,1),6,axis=0);k=c[C.argmin(1)];k=gf(k,6);tot.append((np.abs(k).mean(),np.abs(k).max()))
  P=P+N*k[:,None]
  P=resamp(P,2.0);P=np.c_[gf(P[:,0],2.),gf(P[:,1],2.)]
print('offset',tot)
P=resamp(P,1.0);T,N=nor(P)
z=np.mean([H(P[:,0]+N[:,0]*o,P[:,1]+N[:,1]*o) for o in(-1.5,0,1.5)],0)
s=np.arange(len(P))
print('len',len(P),'z top',z[:5].mean(),'bottom',z[-5:].mean(),'min max',z.min(),z.max())
zs=gf(z,12);res=gf(z,1.5)-gf(z,9)
print('bump rms',res.std(),np.percentile(np.abs(res),[90,99,100]))
th=np.unwrap(np.arctan2(T[:,1],T[:,0]));kap=gf(np.gradient(th),4)
print('min radius',1/np.abs(kap).max(), 'turns R<60:',np.sum(np.diff((np.abs(kap)>1/60).astype(int))==1),'total deg',np.degrees(np.abs(np.diff(th)).sum()))
g=np.gradient(zs);print('grade mean',(z[0]-z[-1])/len(P),'max',g.min(),g.max())
i=np.argsort(-np.abs(res))[:12];print('largest bumps at',sorted(i),res[i])
# rises while descending = dips
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
f,a=plt.subplots(2,2,figsize=(15,11));a[0,0].imshow(Z[::3,::3],extent=[X0,X0+Z.shape[1],Y0-Z.shape[0],Y0],cmap='terrain');a[0,0].plot(*P.T,'r',lw=1);a[0,0].plot(*L.T,'k',lw=.5)
a[0,1].plot(s,z);a[0,1].twinx().plot(s,g*100,'r',lw=.5);a[1,0].plot(s,res);a[1,1].plot(s,kap);plt.savefig('p.png',dpi=65)
np.savez('proc.npz',P=P,z=z,zs=zs,res=res,kap=kap)
