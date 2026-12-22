"""Keep the original game files and checks, then validate the additions."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

with ZipFile('../pace2/The-Wilds-Pace-2-Refinement.zip') as previous:
    files=set(previous.namelist())
    changed={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Game changes',sorted(changed))
    assert changed=={'wilds/js/models/pool.js','wilds/js/components/terrain.js',
        'wilds/js/components/ui.js','wilds/js/components/inventory.js','wilds/js/components/view.js','wilds/js/solids.js','wilds/js/game.js',
        'wilds/js/models/wilderness.js','wilds/js/components/player.js','wilds/js/models/pois.js','wilds/sw.js'}

files.update(['checks/pace3.test.mjs','checks/pace3-report.py','checks/package-pace3.py',
    'checks/pace3-camera.json','checks/pace3-parity.json','Pace-3-performance.md'])
for check in ('camera','parity','upgrade','stress'):
    files.add('checks/pace3-'+check+'.cjs')
files.add('checks/pace3-vs3-deep.json')
for n in (1,2):
    p=Path(f'checks/pace3-vs3-check{n}.json')
    run=json.loads(p.read_text())
    assert not run['profile'] and run['throttle']==2 and run['trace'][-1]['ms']>=36000
    assert run['switches']>=50 and run['zooms']>100 and len(run['chunks'])>=5
    assert max(x['yawErr'] for x in run['trace'])<.0001
    files.add(p.as_posix())
for name in ('pace2','pace3'):
    files.add(f'checks/{name}-vs3-profile.json')
    for suffix in ('1','2','release1','release2','build1','build2','final1','final2'):
        path=Path(f'checks/{name}-vs3-{suffix}.json')
        run=json.loads(path.read_text())
        assert run['throttle']==2 and not run['profile']
        assert run['switches']>=50 and run['zooms']>100 and len(run['chunks'])>=5
        trace=run['trace']
        assert trace[-1]['ms']>=36000 and {r['mode'] for r in trace}=={'first','third','overhead'}
        assert max(r['yawErr'] for r in trace)<.0001 and max(r['err'] for r in trace)<.5
        assert not any(r.get('bad') or r['step']>1.5 for r in trace)
        files.add(path.as_posix())
camera=json.loads(Path('checks/pace3-camera.json').read_text())
assert len(camera['turns'])==9 and len(camera['routes'])==2
assert all(r['clips']==0 for r in camera['routes'])
pixels=json.loads(Path('checks/pace3-parity.json').read_text())
assert len(pixels)==18 and max(p['major'] for p in pixels)<.001
assert all(p['initial']==[False,False] for p in pixels if p['mode']=='herd')

out=Path('The-Wilds-Pace-3-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=3) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist())
    print('Verified',len(z.namelist()),out.stat().st_size)
