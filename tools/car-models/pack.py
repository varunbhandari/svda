import cv2,numpy as np,os,sys
H=os.path.dirname(os.path.abspath(__file__));D=H+'/../../cars/' # packs the pictures in fr/ into the game's cars folder
def put(n,i,q=88):cv2.imwrite(D+n+'.webp',i,[cv2.IMWRITE_WEBP_QUALITY,q])
def grid(f,c):
    f=[cv2.imread(x,-1) for x in f];f+=[np.zeros_like(f[0])]*(-len(f)%c);return np.vstack([np.hstack(f[i:i+c]) for i in range(0,len(f),c)])
h=[f'{i*2.5-30:g}' for i in range(25)];t=[f'{i*4.5-36:g}' for i in range(17)]
for k in('c199','elice'):
    f=[f'{H}/fr/{k}_{d}.png' for d in h]
    if all(map(os.path.exists,f)):
        for n in range(3):put(f'{k}_{n}',grid(f[n*9:n*9+9],3))
    if os.path.exists(f'{H}/fr/{k}_side.png'):put(k+'_side',cv2.imread(f'{H}/fr/{k}_side.png',-1))
for k in('vortecce','rt100','van','van2','van3'):
    for a,p in(('rear',''),('front','f')):
        f=[f'{H}/fr/{k}_{p}{d}.png' for d in t]
        if all(map(os.path.exists,f)):put(f'{k}_{a}_0',grid(f,4),85)
