"""Package the tested game with the existing artwork, tests and new evidence."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json
with ZipFile('../flow/The-Wilds-Flow-Refinement.zip') as previous:
    files=set(previous.namelist())
    changed={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Game changes',sorted(changed))
    assert changed=={'wilds/js/components/ground-batches.js','wilds/js/components/terrain.js','wilds/sw.js'}
files.update(['checks/pace-stress.cjs','checks/pace.test.mjs','checks/pace-camera.cjs',
    'checks/pace-camera.json','checks/pace-upgrade.cjs','checks/pace-parity.cjs','checks/pace-parity.json',
    'checks/pace-terrain.mjs','checks/pace-terrain.json','checks/package-pace.py','Pace-performance.md'])
for name in ('flow','pace'):
    for n in (1,2,3):
        p=Path(f'checks/{name}-run{n}.json')
        data=json.loads(p.read_text())
        r=data['trace']
        assert len(r)>500 and {row['mode'] for row in r}=={'first','third','overhead'}
        assert data['switches']>=50 and data['zooms']>100
        assert max(x['yawErr'] for x in r)<.0001 and max(x['err'] for x in r)<.5
        files.add(p.as_posix())
files.add('checks/pace-turn.cjs')
for i,name in enumerate(['flow','pace','pace','flow','pace','flow','flow','pace']):
    p=Path(f'checks/{name}-turn{i}.json')
    d=json.loads(p.read_text())
    assert d['switches']==6 and d['throttle']==2
    files.add(p.as_posix())
camera=json.loads(Path('checks/pace-camera.json').read_text())
assert len(camera['turns'])==9 and len(camera['routes'])==2
pixels=json.loads(Path('checks/pace-parity.json').read_text())
assert len(pixels)>=15 and max(p['major'] for p in pixels)<.001
out=Path('The-Wilds-Pace-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=3) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist() if n.startswith(('wilds/','checks/')) or n in ('README.md','Play The Wilds.cmd','Pace-performance.md'))
    print('Verified',len(z.namelist()),out.stat().st_size)
