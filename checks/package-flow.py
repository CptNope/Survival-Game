"""Package the tested game and preserve the prior artwork and its source files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

with ZipFile('../stride/The-Wilds-Stride-Refinement.zip') as previous:
    files=set(previous.namelist())
    diff={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Changed game files',sorted(diff))
    assert diff=={'wilds/js/'+s+'.js' for s in (
        'components/terrain','components/player','components/pois','components/archery',
        'game','models/pool')}|{'wilds/sw.js'}
files.update(['wilds/js/components/ground-batches.js','checks/flow-stress.cjs','checks/flow.test.mjs',
    'checks/flow-camera.cjs','checks/flow-camera.json','checks/flow-upgrade.cjs','checks/parity.cjs',
    'checks/flow-parity.json','checks/package-flow.py','Flow-performance.md'])
for name in ('stride','flow'):
    for n in (3,4,5,6):
        p=Path(f'checks/{name}-flow-stress{n}.json')
        data=json.loads(p.read_text())
        r=data['trace']
        assert len(r)>500 and {row['mode'] for row in r}=={'first','third','overhead'}
        assert data['switches']>=50 and data['zooms']>100
        assert data['throttle']==(2 if n%2==0 else 1)
        assert max(x['yawErr'] for x in r)<.0001
        assert max(x['err'] for x in r)<.5
        files.add(p.as_posix())
camera=json.loads(Path('checks/flow-camera.json').read_text())
assert len(camera['turns'])==9 and len(camera['routes'])==2
pixels=json.loads(Path('checks/flow-parity.json').read_text())
assert len(pixels)==15 and max(p['major'] for p in pixels)<.001
out=Path('The-Wilds-Flow-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=5) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist() if n.startswith(('wilds/','checks/')) or n in ('README.md','Play The Wilds.cmd','Flow-performance.md'))
    print('Verified',len(z.namelist()),out.stat().st_size)
