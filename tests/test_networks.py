from pathlib import Path
import sys,unittest
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sparse_lab.solvers.core import Problem,SolveRequest,assemble,describe,make_step,reference,solve


class NetworkTests(unittest.TestCase):
    def test_two_node_analytical_cases(self):
        springs=assemble(Problem(model='springs',node_count=2,stiffness=10,force=10,load_node=1,cross_link=False))
        np.testing.assert_allclose(springs.A.toarray(),[[20,-10],[-10,20]])
        np.testing.assert_allclose(reference(springs)['x'],[2/3,1/3])
        circuit=assemble(Problem(model='resistors',node_count=2,resistance=10,voltage=10,cross_link=False))
        np.testing.assert_allclose(circuit.A.toarray(),[[.2,-.1],[-.1,.2]])
        np.testing.assert_allclose(reference(circuit)['x'],[20/3,10/3])

    def test_weighted_splitting_and_trace(self):
        for model in ('springs','resistors'):
            s=assemble(Problem(model=model,node_count=7))
            A=s.A.toarray();D=np.diag(np.diag(A));L=np.tril(A,-1);U=np.triu(A,1)
            self.assertGreater(np.linalg.eigvalsh(A).min(),0)
            self.assertGreater(np.ptp(A.diagonal()),0)
            for method in ('jacobi','gs','sor','ssor'):
                w=1 if method in ('jacobi','gs') else 1.4
                x=np.linspace(-1,2,7);expected=x+(s.b-A@x)/A.diagonal() if method=='jacobi' else x+np.linalg.solve(D/w+L,s.b-A@x)
                if method=='ssor':expected+=np.linalg.solve(D/w+U,s.b-A@expected)
                step=make_step(s.A,method,w);step.b=s.b
                np.testing.assert_allclose(step(x,s.b-s.A@x),expected,atol=1e-12)
                req=SolveRequest(problem=s.config,omega=w,maxiter=2)
                result=solve(s,req,method)
                replay=np.zeros(7)
                for sweep in result['trace']:
                    np.testing.assert_allclose(sweep['base'],replay,atol=1e-12)
                    for update in sweep['updates']:replay[update['index']]=update['new']
                np.testing.assert_allclose(replay,result['x'],atol=1e-12)

    def test_all_methods_solve_both_models_and_cross_links_change_matrix(self):
        for model in ('springs','resistors'):
            p=Problem(model=model,node_count=7)
            s=assemble(p);ref=np.array(reference(s)['x'])
            self.assertTrue(describe(s)['graph'])
            self.assertEqual(describe(s)['N'],7)
            without=assemble(p.model_copy(update={'cross_link':False}))
            self.assertGreater(s.A.nnz,without.A.nnz)
            for method in ('jacobi','gs','sor','ssor'):
                result=solve(s,SolveRequest(problem=p,omega=1.3,rtol=1e-8),method)
                self.assertEqual(result['status'],'converged')
                np.testing.assert_allclose(result['x'],ref,rtol=1e-6,atol=1e-7)


if __name__=='__main__':unittest.main(verbosity=2)
