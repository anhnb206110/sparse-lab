"""Opt-in one-step 100M-unknown integration check against the running server."""
import json,math,time
from pathlib import Path
import httpx

out=Path(__file__).resolve().parents[1]/'artifacts'
out.mkdir(exist_ok=True)
with httpx.Client(base_url='http://127.0.0.1:8765',timeout=120) as c:
    hardware=c.get('/api/health').json()['memory']
    started=time.perf_counter()
    response=c.post('/api/solve',json={'problem':{'n':10000},'methods':['jacobi'],'maxiter':1})
    response.raise_for_status();jid=response.json()['id']
    while True:
        status=c.get(f'/api/jobs/{jid}').json()
        if status['status'] in ('done','error','cancelled'):break
        time.sleep(.25)
    assert status['status']=='done',status
    result=c.get(f'/api/jobs/{jid}/result').json();r=result['results'][0]
    assert result['problem']['full_N']==100000000
    assert r['iterations']==1 and r['status']=='maxiter'
    assert len(r['x'])==6400
    expected=math.sqrt(3125*10000-3750)
    assert abs(r['residual']-expected)<1e-6,(r['residual'],expected)
    assert r['x'][0]==25 and r['x'][-1]==0
    report=dict(status='PASS',n=10000,N=100000000,method='Jacobi',iterations=1,
                convergence_test='NOT a full convergence test',compute_ms=r['compute_ms'],
                elapsed_seconds=time.perf_counter()-started,residual=r['residual'],
                expected_residual=expected,memory_before=hardware,
                grid_storage_bytes=2*(10002**2)*8,returned_values=len(r['x']),matrix_allocated=False)
    (out/'100m-check.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))
