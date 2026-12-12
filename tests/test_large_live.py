from pathlib import Path
import sys
import threading
import unittest
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sparse_lab.solvers.core import Problem,SolveRequest,assemble,solve as sparse_solve
from sparse_lab.solvers import large_grid as large


class LargeLiveTests(unittest.TestCase):
    def test_matrix_free_matches_sparse_all_methods(self):
        for source in ('none','constant','gaussian'):
            p=Problem(n=8,top=80,bottom=-5,left=7,right=4,source=source,strength=125)
            s=assemble(p)
            self.assertAlmostEqual(large.norm_rhs(p),np.linalg.norm(s.b),places=10)
            self.assertAlmostEqual(large.norm_rhs(p,3),np.linalg.norm(s.b-s.A@np.full(64,3.)),places=10)
            for method in ('jacobi','gs','sor','ssor'):
                req=SolveRequest(problem=p,initial=3,maxiter=2,omega=1.7)
                matrix=sparse_solve(s,req,method)
                stencil=large.solve(p,req,method,threading.Event(),lambda *args:None,lambda:0)
                np.testing.assert_allclose(stencil['x'],matrix['x'],atol=1e-12)
                self.assertAlmostEqual(stencil['residual'],matrix['residual'],places=10)

    def test_large_preview_does_not_allocate_full_grid(self):
        p=Problem(n=10000)
        d=large.describe(p)
        self.assertEqual(d['full_N'],100000000)
        self.assertEqual(d['nnz'],499960000)
        self.assertEqual(len(d['b']),6400)
        self.assertEqual(d['matrix_preview'][0][1],-1)
        self.assertEqual(d['matrix_preview'][0][2],0)
        # Formula-generated CSR pointers match actual CSR on a small grid.
        s=assemble(Problem(n=8))
        for index in (0,7,8,27,56,63):
            r=large.row(s.config,index)
            self.assertEqual(r['pointer'],s.A.indptr[index:index+2].tolist())

    def test_pacing_publishes_real_steps_and_excludes_wait_from_timeout(self):
        p=Problem(n=3)
        seen=[]
        req=SolveRequest(problem=p,maxiter=3,iteration_rate=4)
        out=sparse_solve(assemble(p),req,'jacobi',seconds=.1,
                         progress=lambda method,k,r,x,ms,h:seen.append((k,x.copy())))
        self.assertEqual([k for k,_ in seen],[0,1,2,3])
        self.assertEqual(out['status'],'maxiter')
        self.assertGreater(out['pacing_ms'],450)
        self.assertLess(out['compute_ms'],100)
        self.assertEqual(seen[1][1][0],25)


if __name__=='__main__':unittest.main(verbosity=2)
