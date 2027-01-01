import pyarrow.fs as fs, pyarrow.parquet as pq, pyarrow.compute as pc, os, json, struct, sys
from concurrent.futures import ThreadPoolExecutor
B=(-118.70,34.06,-118.62,34.12)
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or os.environ['https_proxy'],tls_ca_file_path=os.path.expanduser('~/.ccr/ca-bundle.crt'))
p='overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment'
fl=[f.path for f in s.get_file_info(fs.FileSelector(p))]
print(len(fl),flush=True)
def scan(f):
  h=pq.ParquetFile(s.open_input_file(f));m=h.metadata
  ix={m.schema.column(i).path:i for i in range(m.num_columns)}
  out=[]
  for r in range(m.num_row_groups):
    g=m.row_group(r);st=lambda c:g.column(ix['bbox.'+c]).statistics
    if st('xmin').min<=B[2] and st('xmax').max>=B[0] and st('ymin').min<=B[3] and st('ymax').max>=B[1]:out.append(r)
  if not out:return []
  t=h.read_row_groups(out,columns=['id','geometry','bbox','names','class','subtype'])
  b=t['bbox'].combine_chunks()
  k=pc.and_(pc.and_(pc.less(b.field('xmin'),B[2]),pc.greater(b.field('xmax'),B[0])),pc.and_(pc.less(b.field('ymin'),B[3]),pc.greater(b.field('ymax'),B[1])))
  return t.filter(k).to_pylist()
res=[]
with ThreadPoolExecutor(12) as ex:
  for x in ex.map(scan,fl):res+=x
def wkb(b):
  n=struct.unpack('<I',b[5:9])[0];return [struct.unpack('<2d',b[9+16*i:25+16*i]) for i in range(n)]
o=[]
for r in res:
  if r['subtype']!='road':continue
  o.append(dict(id=r['id'],name=(r['names'] or {}).get('primary'),cls=r['class'],pts=wkb(r['geometry'])))
json.dump(o,open('roads.json','w'))
from collections import Counter
print(len(o),Counter(x['name'] for x in o if x['name']).most_common(60))
