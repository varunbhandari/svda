# Car bodies as smooth solids: a side outline, a plan outline and an end-on outline, rounded into each other.
# u = metres back from the nose, y = metres from the centre line, z = metres above the road.
import numpy as np
from scipy.interpolate import splprep,splev,PchipInterpolator
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes
def curve(pts,closed=True,n=500,s=0.,corner=()):
    p=np.array(pts,float)
    if closed and not np.allclose(p[0],p[-1]):p=np.vstack([p,p[:1]])
    t,_=splprep(p.T,s=s,per=closed,k=3);return np.array(splev(np.linspace(0,1,n),t)).T
def sd2(poly,X,Y): # exact signed distance to a closed outline, negative inside
    a=poly[:-1];b=poly[1:];d=np.full(X.shape,1e9);ins=np.zeros(X.shape,bool)
    for (ax,ay),(bx,by) in zip(a,b):
        ex,ey=bx-ax,by-ay;L=ex*ex+ey*ey
        if L<1e-14:continue
        wx,wy=X-ax,Y-ay;h=np.clip((wx*ex+wy*ey)/L,0,1);d=np.minimum(d,(wx-ex*h)**2+(wy-ey*h)**2);c=(ay>Y)!=(by>Y)
        if ey:ins^=c&(X<ex*(Y-ay)/ey+ax)
    return np.where(ins,-1,1)*np.sqrt(d)
def smax(a,b,k):h=np.maximum(k-np.abs(a-b),0)/k;return np.maximum(a,b)+h*h*k*.25
def smin(a,b,k):return -smax(-a,-b,k)
class Grid:
    def __init__(s,L,W,H,h=.0125):
        s.h=h;s.u=np.arange(-.15,L+.15,h);s.y=np.arange(-.03,W+.12,h);s.z=np.arange(.04,H+.1,h);s.U,s.Y,s.Z=np.meshgrid(s.u,s.y,s.z,indexing='ij',sparse=True);s.shape=(len(s.u),len(s.y),len(s.z))
    def side(s,pts,**k):A,B=np.meshgrid(s.u,s.z,indexing='ij');return sd2(curve(pts,**k),A,B)[:,None,:]
    def plan(s,pts,n=400): # half outline from nose to tail, mirrored
        p=np.array(pts,float);q=np.vstack([p,(p*[1,-1])[::-1][1:-1]]);A,B=np.meshgrid(s.u,s.y,indexing='ij');return sd2(curve(q,n=n),A,B)[:,:,None]
    def end(s,pts,n=400):
        p=np.array(pts,float);q=np.vstack([p,(p[1:-1]*[-1,1])[::-1]]);A,B=np.meshgrid(s.y,s.z,indexing='ij');return sd2(curve(q,n=n),A,B)[None,:,:]
    def ball(s,c,r):return (np.sqrt(((s.U-c[0])/r[0])**2+((s.Y-c[1])/r[1])**2+((s.Z-c[2])/r[2])**2)-1)*min(r)
    def mesh(s,f,smooth=1.1):
        f=gaussian_filter(np.broadcast_to(f,s.shape).astype(np.float32),smooth,mode='nearest');full=np.concatenate([f[:,:0:-1],f],1) if abs(s.y[0]+.03)<1e-9 else f
        # mirror about y=0 : resample so both halves meet exactly
        i0=int(round(.03/s.h));half=f[:,i0:] ;full=np.concatenate([half[:,:0:-1],half],1);v,t,n,_=marching_cubes(full,0.,spacing=(s.h,)*3)
        v+=[s.u[0],-(half.shape[1]-1)*s.h+(s.y[i0]),s.z[0]];fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);c=v[t].mean(1)-v.mean(0);t=t if (fn*c).sum()>0 else t[:,::-1];n=n if (n*(v-v.mean(0))).sum()>0 else -n;return v,t,n
def arches(g,f,wheels,r,ydeep,lip,width):
    for w,hw in zip(wheels,width):
        R=np.sqrt((g.U-w[0])**2+(g.Z-w[1])**2)
        if lip:f=smin(f,smax(smax(R-(r+.05),np.abs(g.Y-(hw-.1))-.1-lip,.05),-(g.Z-.2),.04),.07)
        cut=smax(R-r,ydeep-g.Y,.03);f=smax(f,-cut,.016)
    return f
