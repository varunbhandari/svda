import rasterio,numpy as np,json,os
from rasterio.windows import from_bounds
from rasterio.warp import transform
os.environ['CURL_CA_BUNDLE']=os.path.expanduser('~/.ccr/ca-bundle.crt')
R=json.load(open('roads.json'))
def utm(p):
  x,y=transform('EPSG:4326','EPSG:26911',[a[0] for a in p],[a[1] for a in p]);return np.c_[x,y]
st=[r for r in R if r['name']=='Stunt Road']
a=[r for r in st if len(r['pts'])==305][0]['pts'];b=[r for r in st if len(r['pts'])==6][0]['pts']
line=utm(a+b[1:])           # top -> bottom
near={}
for n in('Mulholland Highway','Saddle Peak Road','Schueren Road'):
  for i,r in enumerate([r for r in R if r['name']==n]):near[f'{n}{i}']=utm(r['pts']).tolist()
json.dump(dict(line=line.tolist(),near=near),open('line.json','w'))
print(line.min(0),line.max(0),'len',np.hypot(*np.diff(line,axis=0).T).sum())
base='/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_LosAngeles_B23/TIFF/USGS_1M_11_x34y37%d_CA_LosAngeles_B23.tif'
for k in(8,7):
 with rasterio.open(base%k) as d:
  print(d.bounds,d.res,d.overviews(1),d.nodata,d.crs)
  x0,y0=line.min(0)-450;x1,y1=line.max(0)+450
  Y0=max(y0,d.bounds.bottom);Y1=min(y1,d.bounds.top)
  if Y1>Y0:
    w=from_bounds(np.floor(x0),np.floor(Y0),np.ceil(x1),np.ceil(Y1),d.transform).round_offsets().round_lengths()
    z=d.read(1,window=w);t=d.window_transform(w);np.savez(f'near{k}.npz',z=z,x0=t.c,y0=t.f);print('near',z.shape,z.min(),z.max(),t.c,t.f)
  z=d.read(1,out_shape=(250,250));np.savez(f'far{k}.npz',z=z,x0=d.bounds.left,y0=d.bounds.top,res=(d.bounds.right-d.bounds.left)/250);print('far',z.min(),z.max())
