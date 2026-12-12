"""Opt-in scale benchmark: four methods at 1M; Jacobi at 100M unknowns."""
import json,math,time
from pathlib import Path
import httpx

out=Path(__file__).resolve().parents[1]/'artifacts';out.mkdir(exist_ok=True)
reports=[]
with httpx.Client(base_url='http://127.0.0.1:8766',timeout=120) as c:
    for N in (1000000,100000000):
        for model in ('springs','resistors'):
            for method in (('jacobi','gs','sor','ssor') if N==1000000 else ('jacobi',)):
                p=dict(model=model,node_count=N,load_node=N//2,stiffness=10,force=10,resistance=10,voltage=10,cross_link=True)
                start=time.perf_counter();response=c.post('/api/solve',json=dict(problem=p,methods=[method],maxiter=1))
                response.raise_for_status();jid=response.json()['id']
                while True:
                    status=c.get(f'/api/jobs/{jid}').json()
                    if status['status'] in ('done','error','cancelled'):break
                    time.sleep(.1)
                assert status['status']=='done',status
                payload=c.get(f'/api/jobs/{jid}/result').json();r=payload['results'][0];d=payload['problem']
                assert d['full_N']==N and r['iterations']==1 and len(r['x'])<=80
                if method=='jacobi':
                    if model=='springs':
                        # Interior force node, left/right stiffness 10 and 6 N/m.
                        expected=math.hypot(10*10/16,6*10/16)
                    else:
                        # First node diagonal .1*(1+1+.5+.7), three free neighbors.
                        value=1/.32;expected=math.sqrt((.1*value)**2+(.05*value)**2+(.07*value)**2)
                    assert abs(r['residual']-expected)<1e-9,(model,r['residual'],expected)
                report=dict(model=model,N=N,method=method,iterations=1,status=r['status'],
                            compute_ms=r['compute_ms'],elapsed_seconds=time.perf_counter()-start,
                            residual=r['residual'],returned_samples=len(r['x']),
                            full_array_bytes=8*N*(2 if method=='jacobi' else 1),matrix_allocated=False)
                reports.append(report);print(json.dumps(report),flush=True)
    (out/'large-network-checks.json').write_text(json.dumps(dict(status='PASS',full_convergence_test=False,cases=reports),indent=2),encoding='utf-8')
