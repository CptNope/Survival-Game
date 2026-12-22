"""Keep the original game files and checks, then validate the additions."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

with ZipFile('../pace/The-Wilds-Pace-Refinement.zip') as previous:
    files=set(previous.namelist())
    changed={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Game changes',sorted(changed))
    assert changed=={'wilds/js/components/ground-batches.js','wilds/js/components/terrain.js',
        'wilds/js/components/ui.js','wilds/js/components/view.js','wilds/js/game.js',
        'wilds/js/models/wilderness.js','wilds/sw.js'}

files.update(['checks/pace2.test.mjs','checks/pace2-report.py','checks/package-pace2.py',
    'checks/pace2-camera.json','checks/pace2-parity.json','Pace-2-performance.md'])
for check in ('camera','parity','upgrade','stress','stream'):
    files.add('checks/pace-2'+check+'.cjs')
files.add('checks/pace2-vs2-stream.json')
for name in ('flow','pace2'):
    for suffix in ('1','2','verify1','verify2','preload1','preload2'):
        path=Path(f'checks/{name}-vs2-{suffix}.json')
        run=json.loads(path.read_text())
        assert run['throttle']==2 and not run['profile']
        assert run['switches']>=50 and run['zooms']>100 and len(run['chunks'])>=5
        trace=run['trace']
        assert trace[-1]['ms']>=36000 and {r['mode'] for r in trace}=={'first','third','overhead'}
        assert max(r['yawErr'] for r in trace)<.0001 and max(r['err'] for r in trace)<.5
        assert not any(r.get('bad') or r['step']>1.5 for r in trace)
        files.add(path.as_posix())
camera=json.loads(Path('checks/pace2-camera.json').read_text())
assert len(camera['turns'])==9 and len(camera['routes'])==2
assert all(r['clips']==0 for r in camera['routes'])
pixels=json.loads(Path('checks/pace2-parity.json').read_text())
assert len(pixels)==18 and max(p['major'] for p in pixels)<.001
assert all(p['initial']==[False,False] for p in pixels if p['mode']=='herd')

out=Path('The-Wilds-Pace-2-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=3) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist())
    print('Verified',len(z.namelist()),out.stat().st_size)
