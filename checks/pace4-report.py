"""Read all frames including startup, camera changes and CPU spikes."""
from pathlib import Path
import json, math, sys
def trace(build,suffix):
    d=json.loads(Path(f'checks/{build}-vs4-{suffix}.json').read_text())
    assert not d['profile'] and d['throttle']==(3 if suffix.startswith('check3x') else 2)
    rows=d['trace']
    assert rows[-1]['ms']>=36000 and not any(x.get('bad') for x in rows)
    return rows
def table(pairs,groups):
    print('| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |')
    print('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|')
    for label,keep in groups:
        for build in builds:
            rows=[r for n in pairs for r in runs[n,build] if keep(r,n)]
            times=sorted(r['cpu'] for r in rows)
            q=lambda p:times[math.ceil(len(times)*p)-1]
            switch=max([r['cpu'] for r in rows if r.get('switchAt')],default='–')
            row=[label,'Pace '+build[-1],len(rows),q(.5),q(.95),q(.99),times[-1],switch,
                sum(t>1000/60 for t in times),sum(r['present']>24 for r in rows)]
            print('| '+' | '.join(map(str,row))+' |')
    print()
if __name__=='__main__':
    pairs=sys.argv[1:] or ['pair1','pair2']
    builds=['pace4'] if pairs[0].startswith('check') else ['pace3','pace4']
    runs={(n,b):trace(b,n) for n in pairs for b in builds}
    table(pairs,[(n,lambda r,i,k=n:i==k) for n in pairs])
    table(pairs,[('All',lambda r,n:True)]+[(m.title(),lambda r,n,k=m:r['mode']==k) for m in ('first','third','overhead')])
    table(pairs,[('Opening turns',lambda r,n:2600<=r['ms']<=4500),('Frontier',lambda r,n:19500<=r['ms']<=21000),
                 ('Third person at frontier',lambda r,n:19500<=r['ms']<=21000 and r['mode']=='third')])
