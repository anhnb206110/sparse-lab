"""Local-only FastAPI app. Run: python server.py [--port 8765]."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import threading
import time
import uuid

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import numpy as np

from solver import Problem, SolveRequest, assemble, describe, reference, row_data, solve
from hardware import memory_info

ROOT = Path(__file__).resolve().parent
app = FastAPI(title="Poisson Lab", docs_url="/api/docs")
app.mount("/static", StaticFiles(directory=ROOT/"static"), name="static")
pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="poisson")
jobs = {}
lock = threading.Lock()


@app.get("/")
def index():
    return FileResponse(ROOT/"static/index.html")


@app.get("/api/health")
def health():
    return {"ok": True, "backend": "NumPy + SciPy CSR / Numba stencil", "memory": memory_info(),
            "models": ['poisson','springs','resistors']}


@app.post("/api/problem")
def problem(p: Problem):
    if p.model!='poisson' and p.node_count>80:
        from large_networks import describe as network_describe
        return network_describe(p)
    if p.model == 'poisson' and p.n > 100:
        from large_solver import describe as large_describe
        return large_describe(p)
    return describe(assemble(p))


@app.post("/api/matrix")
def matrix(p: Problem):
    if p.model!='poisson' and p.node_count>80:
        return dict(format='implicit-weighted-network',shape=[p.node_count,p.node_count],
                    config=p.model_dump(),note='Exact topology and edge weights are generated from the model parameters; full CSR is not allocated.')
    if p.model == 'poisson' and p.n > 100:
        return dict(format="five-point-stencil",shape=[p.n*p.n,p.n*p.n],
                    diagonal=4,neighbors=-1,h=1/(p.n+1),config=p.model_dump(),
                    note="Matrix-free: reconstruct rows from stencil; full CSR is not allocated.")
    s = assemble(p)
    return dict(format="csr", index_base=0, shape=list(s.A.shape),
                data=s.A.data.tolist(), indices=s.A.indices.tolist(),
                indptr=s.A.indptr.tolist(), b=s.b.tolist(), config=p.model_dump())


class RowRequest(Problem):
    index: int = Field(0, ge=0)


@app.post("/api/row")
def row(p: RowRequest):
    if p.index >= (p.n*p.n if p.model=='poisson' else p.node_count):
        raise HTTPException(422, "Chỉ số hàng nằm ngoài ma trận.")
    config = Problem(**p.model_dump(exclude={"index"}))
    if p.model!='poisson' and p.node_count>80:
        from large_networks import row as network_row
        return network_row(config,p.index)
    if p.model == 'poisson' and p.n > 100:
        from large_solver import row as large_row
        return large_row(config,p.index)
    return row_data(assemble(config), p.index)


def worker(job_id, req):
    with lock:
        job = jobs[job_id]
        job["status"] = "running"
    try:
        large = req.problem.model == 'poisson' and req.problem.n > 100
        large_network = req.problem.model!='poisson' and req.problem.node_count>80
        s = None if large or large_network else assemble(req.problem)
        ref = None if large or large_network else reference(s)
        results = []

        def update(method, k, residual, x, compute_ms, history):
            sample = history[::max(1, len(history)//250)]
            if sample[-1][0] != k:
                sample = sample + [history[-1]]
            snapshot = dict(method=method, iteration=k, residual=residual,
                            x=x.tolist(), compute_ms=compute_ms, history=sample)
            with lock:
                job["revision"] += 1
                snapshot["revision"] = job["revision"]
                job["progress"] = snapshot

        for method in dict.fromkeys(req.methods):
            if job["cancel"].is_set():
                break
            if large_network:
                from large_networks import solve as network_solve
                result=network_solve(req.problem,req,method,job['cancel'],update,lambda:job['rate'],seconds=req.time_budget)
            elif large:
                from large_solver import solve as large_solve
                result = large_solve(req.problem,req,method,job["cancel"],update,lambda:job["rate"],seconds=req.time_budget)
            else:
                result = solve(s, req, method, cancel=job["cancel"], progress=update,
                               pace=lambda: job["rate"],seconds=req.time_budget)
                ref_x = np.array(ref["x"])
                denom = float(np.linalg.norm(ref_x))
                err = float(np.linalg.norm(np.array(result["x"])-ref_x))
                result["reference_error"] = err/denom if denom else err
                result["reference_error_relative"] = bool(denom)
            results.append(result)
        with lock:
            job["result"] = dict(config=req.model_dump(), problem=problem(req.problem), reference=ref, results=results)
            job["status"] = "cancelled" if job["cancel"].is_set() else "done"
    except Exception as exc:
        with lock:
            job["status"] = "error"
            job["error"] = str(exc)


@app.post("/api/solve", status_code=202)
def start(req: SolveRequest):
    with lock:
        if any(j["status"] in ("queued", "running") for j in jobs.values()):
            raise HTTPException(409, "Một phép tính đang chạy. Hãy dừng phép tính đó trước.")
        expired = [key for key, val in jobs.items() if val["status"] not in ("queued", "running") and time.time()-val["created"]>1800]
        for key in expired:
            del jobs[key]
        while len(jobs) >= 6:
            del jobs[next(iter(jobs))]
        jid = uuid.uuid4().hex
        jobs[jid] = dict(status="queued", created=time.time(), progress=None, cancel=threading.Event(),
                         revision=0, rate=req.iteration_rate)
    pool.submit(worker, jid, req)
    return {"id": jid}


def find(jid):
    if jid not in jobs:
        raise HTTPException(404, "Kết quả đã hết hạn hoặc không tồn tại.")
    return jobs[jid]


@app.get("/api/jobs/{jid}")
def status(jid: str):
    with lock:
        job = find(jid)
        return dict(status=job["status"], progress=job.get("progress"), error=job.get("error"))


@app.get("/api/jobs/{jid}/result")
def result(jid: str):
    with lock:
        job = find(jid)
        if "result" not in job:
            raise HTTPException(409, "Kết quả chưa sẵn sàng.")
        return job["result"]


@app.post("/api/jobs/{jid}/cancel")
def cancel(jid: str):
    with lock:
        find(jid)["cancel"].set()
    return {"ok": True}


class PaceRequest(BaseModel):
    rate: float = Field(0, ge=0, le=64, allow_inf_nan=False)


@app.post("/api/jobs/{jid}/pace")
def pace(jid: str, request: PaceRequest):
    with lock:
        find(jid)["rate"] = request.rate
    return {"ok": True, "rate": request.rate}


if __name__ == "__main__":
    import uvicorn
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    uvicorn.run(app, host="127.0.0.1", port=args.port)
