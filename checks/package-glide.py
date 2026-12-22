"""Package the tested game and preserve the prior artwork and its source files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

with ZipFile('../highlands/The-Wilds-Highlands-Refinement.zip') as previous:
    files=set(previous.namelist())
    diff={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Changed game files',sorted(diff))
    assert diff=={'wilds/js/'+s+'.js' for s in (
        'components/terrain','components/player','components/touch','components/exploration',
        'components/pois','components/view','components/legends','components/seasons',
        'main','movement','view','game','models/pois','models/camp','models/herd','models/wilderness')}|{'wilds/sw.js'}
files.update(['checks/pacing.cjs','checks/glide.test.mjs','checks/glide-camera.cjs','checks/glide-camera.json',
    'checks/places-glide.mjs','checks/package-glide.py','Glide-performance.md'])
for name in ('highlands','glide'):
    for j in (1,2,3):
        p=Path(f'checks/{name}-pacing{j}.json')
        data=json.loads(p.read_text())
        assert len(data['trace'])>300
        assert {row['mode'] for row in data['trace']}=={'first','third','overhead'}
        files.add(p.as_posix())
assert len(json.loads(Path('checks/glide-camera.json').read_text())['turns'])==9
out=Path('The-Wilds-Glide-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=5) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist() if n.startswith(('wilds/','checks/')) or n in ('README.md','Play The Wilds.cmd','Glide-performance.md'))
    print('Verified',len(z.namelist()),out.stat().st_size)
