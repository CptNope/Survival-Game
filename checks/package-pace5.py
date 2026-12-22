"""Keep the original game files and checks, then validate the additions."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

with ZipFile('../pace4/The-Wilds-Pace-4-Refinement.zip') as previous:
    files=set(previous.namelist())
    changed={name for name in files if name.startswith('wilds/') and previous.read(name)!=Path(name).read_bytes()}
    print('Game changes',sorted(changed))
    assert changed=={'wilds/js/components/ground-batches.js','wilds/sw.js'}

files.update(['checks/pace5.test.mjs','checks/pace5-report.py','checks/package-pace5.py',
    'checks/pace5-camera.json','checks/pace5-parity.json','Pace-5-performance.md'])
for check in ('camera','parity','upgrade','stress'):
    files.add('checks/pace5-'+check+'.cjs')
import runpy
read=runpy.run_path('checks/pace5-report.py')['read']
for build,tags in [('pace4',['base','pair','repeat','reverse','buffers1','buffers2']),('pace5',['one','pair','long','repeat','reverse','buffers1','buffers2','endurance'])]:
    for tag in tags:
        run=read(build,tag)
        if tag in ('long','endurance'): assert run['trace'][-1]['ms']>=120000
        files.add(f'checks/{build}-vs5-{tag}.json')
files.update(['checks/pace5-uploads.cjs','checks/pace5-uploads.json'])
cost=json.loads(Path('checks/pace5-uploads.json').read_text())
assert cost['pace4']['frames']==cost['pace5']['frames'] and len(cost['pace4']['frames'])==180
assert cost['pace5']['indexBytes']==0 and cost['pace5']['grassBytes']<cost['pace4']['grassBytes']
camera=json.loads(Path('checks/pace5-camera.json').read_text())
assert len(camera['turns'])==9 and len(camera['routes'])==2
assert all(r['clips']==0 for r in camera['routes'])
pixels=json.loads(Path('checks/pace5-parity.json').read_text())
assert len(pixels)==18 and max(p['major'] for p in pixels)<.001
assert all(p['initial']==[False,False] for p in pixels if p['mode']=='herd')

terrain=[p for p in pixels if p['mode']!='herd']
assert len(terrain)==15 and all(p['glError']==0 and p['peak']<=1 for p in terrain)

out=Path('The-Wilds-Pace-5-Refinement.zip')
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=3) as z:
    for name in sorted(files):
        if not name.endswith('/'): z.write(name,name)
with ZipFile(out) as z:
    assert z.testzip() is None
    assert all(p.as_posix() in z.namelist() for p in Path('wilds').rglob('*') if p.is_file())
    assert all(z.read(n)==Path(n).read_bytes() for n in z.namelist())
    print('Verified',len(z.namelist()),out.stat().st_size)
