"""Summarize full 4x runs. Do not drop the startup, turns or slow frames."""
import math,json,sys
from pathlib import Path

def read(build,tag):
    run=json.loads(Path(f'checks/{build}-vs5-{tag}.json').read_text())
    assert run['throttle']==4 and not run['profile']
    rows=run['trace']
    assert rows[0]['ms']==0 and rows[-1]['ms']>=90000
    assert not any(r.get('bad') or r['err']>.5 or r['yawErr']>.0001 or r['step']>1.5 for r in rows)
    assert {r['mode'] for r in rows}=={'first','third','overhead'}
    assert run['switches']>=175 and run['zooms']>=320 and len(run['chunks'])>=15
    return run

def table(groups):
    print('| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |')
    print('|---|---:|---:|---:|---:|---:|---:|---:|---:|')
    for label,rows in groups:
        c=sorted(r['cpu'] for r in rows)
        pct=lambda p:c[math.ceil(len(c)*p)-1]
        slowest=max((r['cpu'] for r in rows if r.get('switchAt')),default='–')
        cols=[label,len(rows),pct(.5),pct(.95),pct(.99),c[-1],slowest,
              sum(x>1000/60 for x in c),sum(r['present']>24 for r in rows)]
        print('| '+' | '.join(map(str,cols))+' |')
    print()

if __name__=='__main__':
    build,*tags=sys.argv[1:] or ['pace5','buffers1','buffers2']
    runs=[read(build,n) for n in tags]
    rows=[r for d in runs for r in d['trace']]
    table([(n,d['trace']) for n,d in zip(tags,runs)])
    table([('All',rows)]+[(mode.title(),[r for r in rows if r['mode']==mode]) for mode in ('first','third','overhead')])
    table([('First 36 s',[r for r in rows if r['ms']<=36000]),('After 36 s',[r for r in rows if r['ms']>36000]),
        ('Opening turns',[r for r in rows if 2600<=r['ms']<=4500]),
        ('Frontier',[r for r in rows if 19500<=r['ms']<=21000])])
    for tag,run in zip(tags,runs):
        frames=run['trace']
        print(tag,run['switches'],run['zooms'],len(run['chunks']),run['jumps'],run['dodges'],
              'max queue',max(r['queue'] for r in frames),'engine dt>24',sum(r['dt']>24 for r in frames),
              'max dt',max(r['dt'] for r in frames),'max err',max(r['err'] for r in frames))
