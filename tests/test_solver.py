import math
from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sparse_lab.solvers.core import Problem, SolveRequest, assemble, make_step, node_trace, reference, solve


class PoissonTests(unittest.TestCase):
    def test_stencil_and_boundary(self):
        s = assemble(Problem(n=3))
        A = s.A.toarray()
        self.assertEqual(s.A.nnz, 5*9-4*3)
        self.assertEqual(A[2, 3], 0)  # No row wrapping.
        np.testing.assert_array_equal(s.b, [100, 100, 100, 0, 0, 0, 0, 0, 0])
        x = np.array(reference(s)["x"])
        self.assertAlmostEqual(x[4], 25)
        self.assertAlmostEqual(x[1], 52.67857142857143)
        np.testing.assert_allclose(A, A.T)
        self.assertGreater(np.linalg.eigvalsh(A).min(), 0)

    def test_one_interior_node_gets_all_four_edges_and_source(self):
        s = assemble(Problem(n=1, top=100, bottom=20, left=10, right=30, source="constant", strength=8))
        self.assertEqual(s.b[0], 162)  # 4 boundaries + h²f = 160 + 2.
        self.assertEqual(reference(s)["x"], [40.5])

    def test_one_sweep_matches_dense_splitting_and_node_trace(self):
        s = assemble(Problem(n=3, source="constant", strength=5))
        A = s.A.toarray()
        D, L, U = np.diag(np.diag(A)), np.tril(A, -1), np.triu(A, 1)
        x = np.linspace(-2, 3, 9)
        for method in ("jacobi", "gs", "sor", "ssor"):
            w = 1.3 if method in ("sor", "ssor") else 1
            expected = x+(s.b-A@x)/4 if method=="jacobi" else x+np.linalg.solve(D/w+L, s.b-A@x)
            if method=="ssor":
                expected += np.linalg.solve(D/w+U, s.b-A@expected)
            step = make_step(s.A, method, w)
            step.b = s.b
            np.testing.assert_allclose(step(x, s.b-s.A@x), expected, atol=1e-13)
            # Independently reconstruct elementary teaching updates and compare.
            trace = node_trace(s, method, w, 2, 2)
            actual = np.full(9, 2.)
            for sweep in trace:
                np.testing.assert_allclose(sweep["base"], actual, atol=1e-13)
                for update in sweep["updates"]:
                    actual[update["index"]] = update["new"]
            numeric = np.full(9, 2.)
            for _ in range(2):
                numeric = step(numeric, s.b-s.A@numeric)
            np.testing.assert_allclose(actual, numeric, atol=1e-13)

    def test_reference_video_benchmark(self):
        s = assemble(Problem(n=31, preset="ones"))
        omega = 2/(1+math.sin(math.pi/32))
        counts = {"jacobi":2213, "gs":1108, "sor":82, "ssor":95}
        for method, count in counts.items():
            req = SolveRequest(problem=s.config, methods=[method], omega=1.9 if method=="ssor" else omega)
            out = solve(s, req, method)
            self.assertEqual(out["status"], "converged")
            self.assertEqual(out["iterations"], count, method)
            self.assertLessEqual(out["residual"], out["threshold"])
            self.assertEqual(out["frames"][0]["k"], 0)
            self.assertEqual(out["frames"][-1]["k"], count)
            self.assertEqual(len(out["history"]), count+1)
            self.assertEqual(out["sweeps"], count*(2 if method=="ssor" else 1))

    def test_zero_rhs_and_already_solved(self):
        s = assemble(Problem(n=3, top=0))
        for m in ("jacobi", "gs", "sor", "ssor"):
            out = solve(s, SolveRequest(problem=s.config, initial=0), m)
            self.assertEqual(out["iterations"], 0)
            self.assertIsNone(out["relative_residual"])
            out = solve(s, SolveRequest(problem=s.config, initial=5), m)
            self.assertEqual(out["status"], "converged")
            self.assertLessEqual(out["residual"], out["threshold"])

    def test_iteration_limit_and_cancellation(self):
        import threading
        s = assemble(Problem(n=15))
        out = solve(s, SolveRequest(maxiter=1), "jacobi")
        self.assertEqual(out["status"], "maxiter")
        self.assertEqual(out["iterations"], 1)
        event = threading.Event()
        event.set()
        out = solve(s, SolveRequest(), "gs", cancel=event)
        self.assertEqual(out["status"], "cancelled")
        self.assertEqual(out["iterations"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
