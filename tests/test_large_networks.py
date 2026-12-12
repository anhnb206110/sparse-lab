from pathlib import Path
import sys,threading,unittest
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sparse_lab.solvers.core import Problem,SolveRequest,assemble,solve as sparse_solve
from sparse_lab.solvers import large_networks as implicit


class LargeNetworkTests(unittest.TestCase):
    def test_implicit_rows_match_explicit_csr(self):
        for model in ('springs','resistors'):
            for N in (2,3,4,7,80):
                for cross in (True,False):
                    p=Problem(model=model,node_count=N,cross_link=cross)
                    s=assemble(p)
                    for i in (0,N//2,N-1):
                        r=implicit.row(p,i);a,z=s.A.indptr[i:i+2]
                        self.assertEqual(r['columns'],s.A.indices[a:z].tolist())
                        np.testing.assert_allclose(r['values'],s.A.data[a:z],atol=1e-12)
                        self.assertAlmostEqual(r['rhs'],s.b[i])

    def test_all_four_methods_match_full_sparse_iterates(self):
        for model in ('springs','resistors'):
            for cross in (True,False):
                p=Problem(model=model,node_count=9,cross_link=cross,load_node=5,force=-7,voltage=-12)
                s=assemble(p)
                for method in ('jacobi','gs','sor','ssor'):
                    req=SolveRequest(problem=p,maxiter=3,initial=2,omega=1.4)
                    a=sparse_solve(s,req,method)
                    b=implicit.solve(p,req,method,threading.Event(),lambda *a:None,lambda:0)
                    np.testing.assert_allclose(b['x'],a['x'],atol=1e-12)
                    self.assertAlmostEqual(b['residual'],a['residual'],places=10)

    def test_hundred_million_preview_and_samples_are_exact(self):
        for model in ('springs','resistors'):
            p=Problem(model=model,node_count=100000000,load_node=50000000)
            d=implicit.describe(p)
            self.assertEqual(d['full_N'],100000000)
            self.assertLessEqual(d['N'],80)
            self.assertEqual(len(d['rows']),d['N'])
            self.assertEqual(d['sample_indices'][0],0)
            self.assertEqual(d['sample_indices'][-1],99999999)
            if model=='springs':self.assertIn(49999999,d['sample_indices'])
            self.assertGreater(d['nnz'],100000000)

    def test_sparsity_image_matches_aggregated_true_csr(self):
        for model in ('springs','resistors'):
            for N in (81,173,1001):
                p=Problem(model=model,node_count=N)
                d=implicit.describe(p);A=assemble(p).A.tocoo();size=min(N,160)
                expected=np.zeros((size,size),dtype=int)
                expected[A.row*size//N,A.col*size//N]=1
                np.testing.assert_array_equal(d['occupancy'],expected)


if __name__=='__main__':unittest.main(verbosity=2)
