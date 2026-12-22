"""Package the tested game and preserve the prior artwork and its source files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

with ZipFile('../glide/The-Wilds-Glide-Refinement.zip') as previous:
    files=set(previous.namelist())
    diff={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Changed game files',sorted(diff))
    assert diff=={'wilds/js/'+s+'.js' for s in (
        'components/terrain','components/exploration','components/ui','components/view',
        'main','solids','game','models/pois','models/creatures')}|{'wilds/sw.js'}
files.update(['checks/stress.cjs','checks/route.cjs','checks/stride.test.mjs','checks/stride-camera.cjs',
    'checks/stride-camera.json','checks/stride-models.mjs','checks/package-stride.py','Stride-performance.md'])
for name in ('glide','stride'):
    for kind in ('route1','stress1','stress2','stress3'):
        p=Path(f'checks/{name}-{kind}.json')
        data=json.loads(p.read_text())
        assert len(data['trace'])>300
        assert {row['mode'] for row in data['trace']}=={'first','third','overhead'}
        if kind.startswith('stress'):
            assert data['switches']>=50 and data['zooms']>100
            if name=='stride': assert max(x['yawErr'] for x in data['trace'])<.0001
        files.add(p.as_posix())
camera=json.loads(Path('checks/stride-camera.json').read_text())
assert len(camera['turns'])==9 and len(camera['routes'])==2
out=Path('The-Wilds-Stride-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=5) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist() if n.startswith(('wilds/','checks/')) or n in ('README.md','Play The Wilds.cmd','Stride-performance.md'))
    print('Verified',len(z.namelist()),out.stat().st_size)
