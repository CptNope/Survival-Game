"""Summarize each complete paired run and each camera using nearest ranks."""
import json
import math
import sys
from pathlib import Path
def data(name,n):
    return json.loads(Path(f'checks/{name}-vs2-{n}.json').read_text())
def row(label,build,rows):
    c=sorted(x['cpu'] for x in rows)
    p=lambda q:c[math.ceil(q*len(c))-1]
    values=[label,'Flow' if build=='flow' else 'Pace 2',len(c),p(.5),p(.95),p(.99),c[-1],
        max((x['cpu'] for x in rows if x.get('switchAt')),default='–'),
        sum(x>1000/60 for x in c),sum(x['present']>24 for x in rows)]
    print('| '+' | '.join(map(str,values))+' |')
def table(groups):
    print('| Group | Build | Frames | Median | P95 | P99 | Peak | Peak switch | Overruns | Gaps |')
    print('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|')
    for label,ns,keep in groups:
        for build in ('flow','pace2'):
            row(label,build,[r for i in ns for r in data(build,i)['trace'] if keep(r)])
    print()
if __name__=='__main__':
    ns=sys.argv[1:] or ['1','2','verify1','verify2']
    table([(n,[n],lambda x:True) for n in ns])
    table([('All',ns,lambda x:True)]+[(m.title(),ns,lambda r,v=m:r['mode']==v) for m in ('first','third','overhead')])
    table([('2.6–4.5 s',ns,lambda r:2600<=r['ms']<=4500)])
