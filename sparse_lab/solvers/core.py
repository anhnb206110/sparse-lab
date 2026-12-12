"""Five-point Poisson on a unit square; row 0 is next to the top edge.

Only interior nodes are unknown. A has diagonal 4, neighbors -1, with h²
absorbed into b. Lexicographic GS/SOR, not red-black ordering. No dense inverse.
"""
from dataclasses import dataclass
import math
import time
from typing import Literal

import numpy as np
from pydantic import BaseModel, ConfigDict, Field
from scipy import sparse
from scipy.sparse.linalg import spsolve, spsolve_triangular

from ..messages import AppError


class Problem(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    n: int = Field(15, ge=1, le=10000)
    preset: Literal["plate", "ones"] = "plate"
    top: float = Field(100, ge=-1000, le=1000)
    bottom: float = Field(0, ge=-1000, le=1000)
    left: float = Field(0, ge=-1000, le=1000)
    right: float = Field(0, ge=-1000, le=1000)
    source: Literal["none", "constant", "gaussian"] = "none"
    strength: float = Field(100, ge=-10000, le=10000)
    model: Literal['poisson','springs','resistors'] = 'poisson'
    node_count: int = Field(7, ge=2, le=100000000)
    stiffness: float = Field(10, gt=0, le=10000)
    force: float = Field(10, ge=-1000, le=1000)
    load_node: int = Field(4, ge=1, le=100000000)
    resistance: float = Field(10, gt=0, le=10000)
    voltage: float = Field(10, ge=-1000, le=1000)
    cross_link: bool = True


class SolveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    problem: Problem = Field(default_factory=Problem)
    methods: list[Literal["jacobi", "gs", "sor", "ssor"]] = Field(default_factory=lambda: ["sor"], min_length=1, max_length=4)
    omega: float = Field(1.7, gt=0, lt=2)
    rtol: float = Field(1e-6, ge=1e-10, le=0.1)
    atol: float = Field(1e-12, ge=0, le=0.1)
    maxiter: int = Field(10000, ge=1, le=20000)
    initial: float = Field(0, ge=-1000, le=1000)
    iteration_rate: float = Field(0, ge=0, le=64)
    time_budget: float = Field(60, ge=1, le=3600)


@dataclass
class System:
    config: Problem
    A: object
    b: np.ndarray
    source: np.ndarray
    boundary: dict
    h: float
    metadata: dict | None = None


def assemble(p: Problem) -> System:
    if p.model != 'poisson':
        from .networks import assemble_network
        return assemble_network(p)
    n = p.n
    h = 1 / (n + 1)
    T = sparse.diags([-np.ones(n - 1), 2 * np.ones(n), -np.ones(n - 1)], [-1, 0, 1], shape=(n, n), format="csr")
    I = sparse.eye(n, format="csr")
    A = (sparse.kron(I, T) + sparse.kron(T, I)).tocsr()
    A.eliminate_zeros()
    A.sort_indices()
    boundary = {k: getattr(p, k) for k in ("top", "bottom", "left", "right")}
    q = np.zeros((n, n))
    if p.preset == "ones":
        boundary = dict.fromkeys(boundary, 1.0)
    elif p.source == "constant":
        q.fill(p.strength)
    elif p.source == "gaussian":
        coords = np.arange(1, n + 1) * h
        X, Y = np.meshgrid(coords, coords)
        q = p.strength * np.exp(-((X - 0.5)**2 + (Y - 0.5)**2) / (2 * 0.12**2))
    b = h*h*q
    b[0, :] += boundary["top"]
    b[-1, :] += boundary["bottom"]
    b[:, 0] += boundary["left"]
    b[:, -1] += boundary["right"]
    return System(p, A, b.ravel(), q, boundary, h)


def row_data(s: System, index: int):
    a, z = s.A.indptr[index:index+2]
    cols = s.A.indices[a:z]
    n = s.config.n
    return dict(index=int(index), i=index//n+1 if s.config.model=='poisson' else index+1, j=index%n+1 if s.config.model=='poisson' else 1, rhs=float(s.b[index]),
                columns=cols.tolist(), values=s.A.data[a:z].tolist(),
                pointer=[int(a), int(z)], csr_positions=list(range(int(a), int(z))))


def describe(s: System):
    n = s.config.n
    N = s.b.size
    coo = s.A.tocoo()
    size = min(N, 160)
    # Occupancy image: aggregation is explicitly labeled in the UI.
    bins = np.zeros((size, size), dtype=np.uint8)
    bins[np.minimum(coo.row*size//N, size-1), np.minimum(coo.col*size//N, size-1)] = 1
    return dict(n=n, N=N, h=s.h, nnz=s.A.nnz, density=s.A.nnz/(N*N),
                csr_bytes=s.A.data.nbytes+s.A.indices.nbytes+s.A.indptr.nbytes,
                dense_bytes=N*N*8, boundary=s.boundary,
                b=s.b.tolist(), source=s.source.ravel().tolist(),
                omega_sor=2/(1+math.sin(math.pi/(n+1))) if s.config.model=='poisson' else None,
                matrix_preview=s.A[:min(N, 9), :min(N, 9)].toarray().tolist(),
                occupancy=bins.tolist(), occupancy_aggregated=N>size,
                row=row_data(s, 0), norm_b=float(np.linalg.norm(s.b)), **(s.metadata or {}))


def make_step(A, method, omega):
    diagonal = A.diagonal()
    if method == "jacobi":
        return lambda x, r: x + r/diagonal
    w = 1.0 if method == "gs" else omega
    normalize = sparse.diags(w/diagonal,format='csr')
    lower = (sparse.eye(A.shape[0], format="csr") + normalize@sparse.tril(A, k=-1, format="csr")).tocsr()
    upper = (sparse.eye(A.shape[0],format='csr')+normalize@sparse.triu(A,k=1,format='csr')).tocsr() if method == "ssor" else None

    def step(x, r):
        x = x + spsolve_triangular(lower, w*r/diagonal, lower=True, unit_diagonal=True)
        if upper is not None:
            x = x + spsolve_triangular(upper, w*(step.b - A@x)/diagonal, lower=False, unit_diagonal=True)
        return x
    return step


def node_trace(s, method, omega, initial, iterations):
    """Exact elementary sweeps for small teaching grids, separate from timing."""
    N = s.b.size
    if N > 81:
        return []
    x = np.full(N, initial, dtype=float)
    diagonal = s.A.diagonal()
    w = 1 if method in ("jacobi", "gs") else omega
    trace = []
    for k in range(1, min(iterations, 3)+1):
        for reverse in ([False, True] if method == "ssor" else [False]):
            base = x.copy()
            read = base if method == "jacobi" else x
            updates = []
            processed = set()
            for m in (range(N-1, -1, -1) if reverse else range(N)):
                a, z = s.A.indptr[m:m+2]
                neighbors = []
                total = 0.
                for col, v in zip(s.A.indices[a:z], s.A.data[a:z]):
                    if col == m:
                        continue
                    total += -v * read[col]
                    neighbors.append(dict(index=int(col), value=float(read[col]), fresh=method!="jacobi" and int(col) in processed))
                old = float(x[m])
                raw = float((s.b[m]+total)/diagonal[m])
                x[m] = (1-w)*old+w*raw
                processed.add(m)
                updates.append(dict(index=m, old=old, new=float(x[m]), raw=raw, neighbors=neighbors))
            trace.append(dict(iteration=k, direction="backward" if reverse else "forward", base=base.tolist(), updates=updates))
    return trace


def solve(s: System, req: SolveRequest, method, cancel=None, progress=None, seconds=20, pace=None):
    setup_start = time.perf_counter()
    step = make_step(s.A, method, req.omega)
    if method != "jacobi":
        step.b = s.b
    x = np.full(s.b.size, req.initial, dtype=float)
    norm_b = float(np.linalg.norm(s.b))
    threshold = max(req.rtol*norm_b, req.atol)
    r = s.b-s.A@x
    norm_r = float(np.linalg.norm(r))
    history = [[0, norm_r, norm_r/norm_b if norm_b else None]]
    frames = [dict(k=0, x=x.tolist())]
    # Bound snapshot memory independently of n and iteration count.
    frame_budget = max(8, min(220, 350000//s.b.size))
    stride = 1
    status = "converged" if norm_r <= threshold else "maxiter"
    setup_ms = (time.perf_counter()-setup_start)*1000
    compute_ms = 0.
    started = time.perf_counter()
    waited = 0.
    last_publish = 0.
    if progress:
        progress(method, 0, norm_r/norm_b if norm_b else norm_r, x, compute_ms, history)
    k = 0
    if status != "converged":
        for k in range(1, req.maxiter+1):
            if cancel is not None and cancel.is_set():
                status = "cancelled"
                k -= 1
                break
            if time.perf_counter()-started-waited > seconds:
                status = "time_limit"
                k -= 1
                break
            iteration_start = time.perf_counter()
            t = iteration_start
            x = step(x, r)
            r = s.b-s.A@x  # True residual, never a recursively accumulated estimate.
            norm_r = float(np.linalg.norm(r))
            compute_ms += (time.perf_counter()-t)*1000
            if not np.isfinite(norm_r):
                raise AppError("non_finite")
            history.append([k, norm_r, norm_r/norm_b if norm_b else None])
            if k % stride == 0:
                frames.append(dict(k=k, x=x.tolist()))
                if len(frames) > frame_budget:
                    stride *= 2
                    frames = [f for f in frames if f["k"] % stride == 0]
            rate = pace() if pace else req.iteration_rate
            now = time.perf_counter()
            if progress and (rate > 0 or now-last_publish >= .1 or k == 1 or norm_r <= threshold or k == req.maxiter):
                progress(method, k, norm_r/norm_b if norm_b else norm_r, x, compute_ms, history)
                last_publish = now
            if norm_r <= threshold:
                status = "converged"
                break
            if rate > 0:
                delay = max(0., 1/rate-(time.perf_counter()-iteration_start))
                wait_start = time.perf_counter()
                if cancel is not None:
                    cancel.wait(delay)
                else:
                    time.sleep(delay)
                waited += time.perf_counter()-wait_start
    if frames[-1]["k"] != k:
        frames.append(dict(k=k, x=x.tolist()))
    return dict(method=method, omega=1 if method in ("jacobi", "gs") else req.omega,
                status=status, iterations=k, sweeps=k*(2 if method=="ssor" else 1),
                history=history, frames=frames, snapshot_stride=stride,
                trace=node_trace(s, method, req.omega, req.initial, k),
                setup_ms=setup_ms, compute_ms=compute_ms,
                wall_ms=(time.perf_counter()-started)*1000,
                pacing_ms=waited*1000,
                residual=norm_r, relative_residual=norm_r/norm_b if norm_b else None,
                threshold=threshold, x=x.tolist())


def reference(s: System):
    t = time.perf_counter()
    x = spsolve(s.A, s.b)
    return dict(x=x.tolist(), ms=(time.perf_counter()-t)*1000,
                residual=float(np.linalg.norm(s.b-s.A@x)))
