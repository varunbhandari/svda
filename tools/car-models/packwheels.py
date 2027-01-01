# Packs the wheel maps in wm/ into cars/KEY_wheels*.webp (no loss: the colours are positions) and cars/KEY_rim.webp.
# Each frame is two half-size pictures: on top red, green = place on the wheel, blue = brightness; below red = rim showing, green = tread showing.
import cv2,numpy as np,os,sys
H=os.path.dirname(os.path.abspath(__file__));D=H+'/../../cars/'
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def spread(a,m,n=5): # carry the values a few pixels past the edge, so smoothing never mixes in black
    a=a*m[...,None];m=m.astype(np.float32)
    for _ in range(n):
        s=cv2.blur(a,(3,3));w=cv2.blur(m,(3,3));new=(m==0)&(w>1e-4);a[new]=s[new]/w[new][:,None];m[new]=1
    return a
def one(key,g,rim):
    w=cv2.imread(f'{H}/wm/{key}_{g}.png')[...,::-1].astype(np.float32)/255;p=cv2.imread(f'{H}/fr/{key}_{g}.png',-1).astype(np.float32)/255;uv=w[...,:2];isr=w[...,2]>.75;ist=(w[...,2]>.25)&~isr
    n=rim.shape[0];sam=cv2.remap(rim,uv[...,0]*n-.5,(1-uv[...,1])*n-.5,cv2.INTER_LINEAR);lum=lambda x:x@np.float32([.07,.72,.21]);a=lum(lin(p[...,:3]).astype(np.float32));b=lum(lin(sam).astype(np.float32));m=isr.astype(np.float32);sg=max(2,np.sqrt(isr.sum()/3.14)*.3)
    f=lambda x:cv2.GaussianBlur(x*m,(0,0),sg);gain=np.clip(f(a)/(f(b)+1e-5),0,2)*isr/2
    top=spread(np.dstack([uv,gain]),(isr|ist));h=lambda x:cv2.resize(x,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA);H2=w.shape[0]//2;half=lambda x:cv2.resize(x,(w.shape[1]//2,H2),interpolation=cv2.INTER_AREA)
    # half size by taking the average only over pixels that carry a value
    k=(top.sum(2)>0).astype(np.float32);t=half(top)/np.maximum(half(k),1e-3)[...,None];t[half(k)<.01]=0
    c=np.dstack([half(m),half(ist.astype(np.float32)),np.zeros((H2,w.shape[1]//2),np.float32)]);return np.vstack([t,c])
def pack(key,modes,name,cols):
    rim=cv2.imread(f'{H}/wm/{key}_rim.png',-1).astype(np.float32)/255;rim=rim[...,:3]
    f=[one(key,g,rim) for g in modes];f+=[np.zeros_like(f[0])]*(-len(f)%cols);s=np.vstack([np.hstack(f[i:i+cols]) for i in range(0,len(f),cols)]);cv2.imwrite(D+name+'.webp',(s[...,::-1]*255).round().astype('uint8'),[cv2.IMWRITE_WEBP_QUALITY,101]);return s.shape
if __name__=='__main__':
    h=[f'{i*2.5-30:g}' for i in range(25)];t=[f'{i*4.5-36:g}' for i in range(17)]
    for k in sys.argv[1:] or ['c199','elice','vortecce','rt100','van','van2','van3']:
        r=cv2.imread(f'{H}/wm/{k}_rim.png',-1);cv2.imwrite(f'{D}{k}_rim.webp',r[...,:3],[cv2.IMWRITE_WEBP_QUALITY,90])
        if k in('c199','elice'):print(k,pack(k,h,k+'_wheels',5))
        else:print(k,pack(k,t,k+'_rear_wheels',4),pack(k,['f'+g for g in t],k+'_front_wheels',4))
