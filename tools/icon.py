# Makes the app icons from the 199's side picture. Needs opencv and numpy.
import cv2,numpy as np,os
H=os.path.dirname(os.path.abspath(__file__))+'/../';S=1024
def c(h):return np.array([int(h[i:i+2],16) for i in(5,3,1)],float)
y,x=np.mgrid[0:S,0:S].astype(float);im=np.empty((S,S,3))
t=(y/(S*.62)).clip(0,1)[...,None];im[:]=c('#2f8fd8')*(1-t)+c('#bfe3f5')*t
def under(line,col):
    a=(y-line).clip(0,1)[...,None];im[:]=im*(1-a)+c(col)*a
under(500-150*np.sin(x/S*3.3+.1)-40*np.sin(x/90),'#6f8a45');under(560-70*np.sin(x/S*5+2.2),'#b9974f');under(np.full((S,S),640.),'#4a4d52')
for a in(858,896):im[a:a+20]=c('#f7b500')
i=cv2.imread(H+'cars/c199_side.webp',-1);ys,xs=np.where(i[...,3]>200);i=i[ys.min():ys.max()+1,xs.min():xs.max()+1]
w=930;h=round(i.shape[0]*w/i.shape[1]);i=cv2.resize(i,(w,h),interpolation=cv2.INTER_AREA).astype(float);a=i[...,3:]/255
X=(S-w)//2;Y=800-h
sh=np.zeros((S,S));cv2.ellipse(sh,(S//2,792),(450,30),0,0,360,.75,-1);sh=cv2.GaussianBlur(sh,(0,0),14)[...,None];im=im*(1-sh)
im[Y:Y+h,X:X+w]=im[Y:Y+h,X:X+w]*(1-a)+i[...,:3]*a
for n,s in(('icon-512',512),('icon-192',192),('apple-touch-icon',180),('favicon-32',32)):
    cv2.imwrite(f'{H}icons/{n}.png',cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA).round().astype('uint8'))
