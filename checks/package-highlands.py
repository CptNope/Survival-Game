from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,struct
with ZipFile('../relics/The-Wilds-Relics-Refinement.zip') as previous:
 files=set(previous.namelist())
 diff=[name for name in sorted(files) if name.startswith('wilds/') and not name.endswith('/') and previous.read(name)!=Path(name).read_bytes()]
 print('Changed game files',diff)
 assert set(diff)=={'wilds/js/'+s+'.js' for s in ('components/terrain','components/player','components/touch','components/exploration','components/pois','components/view','view','game','models/pois','models/camp')}|{'wilds/sw.js'}
files.update(['checks/highlands.test.mjs','checks/highlands.cjs','checks/walk.cjs','checks/stream.cjs','checks/highlands.json','checks/highlands-walk.json','checks/relics-walk.json','checks/highlands-stream.json','checks/relics-stream.json','Highlands-comparison.mp4','wilds/js/models/highlands.js','checks/package-highlands.py'])
folder=Path('sculpt/highlands')
for p in folder.iterdir():
 if p.suffix in ('.png','.txt','.glb','.py','.blend') or p.name.endswith('-api.json') or p.name=='forms.json':
  files.add(p.as_posix())
d=json.loads((folder/'forms.json').read_text())
assert len(d)==16
for name,model in d.items():
 b=(folder/(name+'.glb')).read_bytes()
 assert len(b)==struct.unpack_from('<I',b,8)[0]
 j=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
 assert len(j['meshes'])==1
 m=j['meshes'][0]['primitives'][0]
 assert 'COLOR_0' in m['attributes']
 assert j['accessors'][m['indices']]['count']==len(model['f'])*3
assert len(json.loads(Path('checks/highlands.json').read_text())['points'])==12
assert Path('Highlands-comparison.mp4').stat().st_size>100000
assert {'checks/upgrade.cjs','checks/movie.py','checks/film.cjs','checks/run.py','Play The Wilds.cmd','README.md'}.issubset(files)
out=Path('The-Wilds-Highlands-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=6) as z:
 for name in sorted(files):
  if not name.endswith('/'):z.write(name,name)
with ZipFile(out) as z:
 assert z.testzip() is None
 assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
 assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist() if n.startswith('wilds/') or n.startswith('sculpt/highlands/') or n=='Highlands-comparison.mp4')
 print('Verified',len(z.namelist()),out.stat().st_size)
