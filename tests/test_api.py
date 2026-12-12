from pathlib import Path
import sys
import time
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from sparse_lab.server import app


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_limits_and_validation(self):
        for body in ({"n":0}, {"n":10001}, {"n":3.5}, {"source":"eval(1)"}, {"top":"nan"}):
            self.assertEqual(self.client.post('/api/problem', json=body).status_code, 422)
        self.assertEqual(self.client.post('/api/solve', json={"omega":2}).status_code, 422)
        self.assertEqual(self.client.post('/api/row', json={"n":2,"index":4}).status_code, 422)
        self.assertEqual(self.client.get('/api/jobs/unknown').status_code, 404)

    def test_sparse_export_and_row(self):
        out = self.client.post('/api/matrix', json={"n":3}).json()
        self.assertEqual(out['shape'], [9,9])
        self.assertEqual(out['indptr'][-1], 33)
        row = self.client.post('/api/row', json={"n":3,"index":4}).json()
        self.assertEqual(row['columns'], [1,3,4,5,7])
        self.assertEqual(row['values'], [-1,-1,4,-1,-1])

    def test_background_comparison(self):
        start = self.client.post('/api/solve', json={"problem":{"n":3},"methods":["jacobi","gs","sor","ssor"]})
        self.assertEqual(start.status_code, 202)
        jid = start.json()['id']
        for _ in range(200):
            status = self.client.get(f'/api/jobs/{jid}').json()
            if status['status'] in ('done','error'):
                break
            time.sleep(.02)
        self.assertEqual(status['status'], 'done')
        result = self.client.get(f'/api/jobs/{jid}/result').json()
        self.assertEqual(len(result['results']), 4)
        for r in result['results']:
            self.assertEqual(r['status'], 'converged')
            self.assertGreater(len(r['trace']), 0)
            self.assertAlmostEqual(result['reference']['x'][4], 25)


if __name__=='__main__':
    unittest.main(verbosity=2)
