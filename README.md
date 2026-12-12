# Sparse Lab

[![CI/CD](https://github.com/anhnb206110/sparse-lab/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/anhnb206110/sparse-lab/actions/workflows/ci-cd.yml)
[![Demo](https://img.shields.io/badge/demo-sparse--lab.onrender.com-1f6fc0)](https://sparse-lab.onrender.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**English** · [Tiếng Việt](README.vi.md)

A web app that shows four classical iterative methods — **Jacobi, Gauss–Seidel, SOR and SSOR** — solving sparse linear systems. It has three physical models: a heat plate (Poisson equation), a spring chain and a resistor network. Change the parameters, run a real solve in Python, and watch every iteration, every sweep, the residual and the sparse matrix structure.

**Try it:** <https://sparse-lab.onrender.com>. The interface is available in Vietnamese and English: use the `EN`/`VI` button in the top-right corner, or add `?lang=en` to the address.

> [!WARNING]
> **The public demo has very limited resources.** It runs on Render's free plan: about 512 MB of RAM, a shared CPU, and a single computation at a time for all visitors. Each method may compute for at most 5 minutes, and the server sleeps after about 15 minutes without traffic (the first visit afterwards waits about a minute).
>
> Above roughly **250,000 unknowns** (a Poisson grid larger than 500 × 500), the interface shows a warning. For problems that size, [run it on your own machine](#run-it-on-your-own-machine): the code is identical to the demo and is limited only by your machine's RAM and CPU.

## Features

- **Three models**, each leading to a sparse symmetric positive definite system `A x = b`:
  - *Heat plate · Poisson*: an `n × n` interior grid, five-point stencil, custom Dirichlet boundary, zero, uniform or Gaussian heat source. Includes an "all-ones solution" check (`b = A·1`).
  - *Spring chain*: force balance `K u = F`, alternating stiffness, optional cross links.
  - *Resistor network*: Kirchhoff's current law `G V = b`, with a fixed voltage source and ground.
- **Four iterative methods** sharing `A`, `b`, `x₀` and the stopping rule `‖b − Ax‖₂ ≤ max(rtol‖b‖₂, atol)`, checked on the true residual after every iteration.
- **Live view** while solving, optionally slowed to 0.25–64 iterations per second. When the solve finishes you can **replay**, scrub, and **step node by node** through the first 3 iterations to see the old value, the proposal, the new value and which neighbours were already updated.
- **Matrix views**: the equation of any row, the sparsity pattern, the three CSR arrays (`data`, `indices`, `indptr`), and a JSON download of `A` and `b`.
- **Comparison** of all four methods: iterations, sweeps, compute time, residual, and the difference from a direct solve (`scipy.sparse.linalg.spsolve`).
- **Large problems without building the matrix**: Poisson grids up to 10,000 × 10,000 and networks up to 100 million nodes run as Numba-compiled matrix-free stencils/implicit links. The server checks free RAM before allocating.

## Run it on your own machine

Requires **Python 3.10 or newer** (3.11 or 3.12 recommended). No Node or frontend build step.

```bash
git clone https://github.com/anhnb206110/sparse-lab.git
cd sparse-lab
python -m venv .venv
# Linux / macOS
source .venv/bin/activate
# Windows PowerShell
# .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m sparse_lab --port 8765
```

Open <http://127.0.0.1:8765>. On Windows, `./run.ps1` does the steps above for you. By default the server listens on `127.0.0.1` only; pass `--host 0.0.0.0` to let other machines on your network connect.

Or with Docker:

```bash
docker build -t sparse-lab .
docker run --rm -p 7860:7860 sparse-lab   # open http://localhost:7860
```

On your own machine the demo's time cap and warning do not apply (see [Configuration](#configuration)).

### How much RAM?

For large problems memory is dominated by `float64` vectors: Jacobi needs two (16 bytes per unknown), Gauss–Seidel, SOR and SSOR need one (8 bytes per unknown). The server adds about 256 MiB for Python, NumPy and Numba, and runs only if the total is below 75% of the free RAM.

| Problem | Unknowns | Jacobi | GS / SOR / SSOR |
|---|---:|---:|---:|
| 500 × 500 grid | 250 thousand | ~4 MB | ~2 MB |
| 1,000 × 1,000 grid | 1 million | ~16 MB | ~8 MB |
| 5,000 × 5,000 grid | 25 million | ~400 MB | ~200 MB |
| 10,000 × 10,000 grid | 100 million | ~1.5 GiB | ~0.75 GiB |

RAM is only one limit. The finer the grid, the more iterations classical methods need (for Jacobi, roughly `n²`), so large grids are mostly limited by run time, and completing one iteration does not mean the method will converge quickly.

## Configuration

All environment variables are optional; without them the app runs as the full local version.

| Variable | Default | Meaning |
|---|---|---|
| `SPARSE_LAB_PUBLIC_DEMO` | *(unset)* | Set to `1` for public-demo mode: warn on large problems. |
| `SPARSE_LAB_SOFT_LIMIT_UNKNOWNS` | `250000` | Number of unknowns above which the warning appears. |
| `SPARSE_LAB_MAX_SECONDS` | *(no cap)* | Maximum compute time per method; longer options are disabled in the UI. |
| `SPARSE_LAB_SOURCE_URL` | this repository | Source link shown in the warning and the top bar. |
| `PORT` | `7860` | Port of the Docker container. |

The Render demo uses `SPARSE_LAB_PUBLIC_DEMO=1` and `SPARSE_LAB_MAX_SECONDS=300` (see [`render.yaml`](render.yaml)).

## Models and algorithms

- **Heat plate.** Unit square, `−Δu = f`, Dirichlet boundary `u = g`. `n` is the number of interior points per side, `h = 1/(n+1)`, `N = n²`. Multiplying the five-point stencil by `h²` gives `4uᵢⱼ − (sum of four neighbours) = h²fᵢⱼ`. Boundary values move into `b`, so `A` has 4 on the diagonal, −1 for neighbours and `nnz = 5n² − 4n`. Rows are numbered row-wise starting at the top edge.
- **Springs and resistors.** Each free node is one unknown; known anchors or the source/ground move to the right-hand side. Edge weights are the stiffness `k` or the conductance `g = 1/R`; the backbone alternates the base weight and 0.6 times it, cross links have their own weights.
- **Jacobi**: `x ← x + D⁻¹(b − Ax)`. **Gauss–Seidel / SOR**: ordered sweeps that use new values immediately; SOR blends with a factor `ω`. **SSOR**: a forward SOR sweep then a backward SOR sweep per iteration.
- The suggestion `ω = 2/(1 + sin(π/(n+1)))` is the optimal SOR factor for this Poisson grid. It is not the optimum for SSOR or for the network models.
- **Small problems** (`n ≤ 100`, networks with ≤ 80 nodes): `A` is assembled as SciPy CSR, triangular solves are sparse, and a direct reference solution is computed. **Large problems**: matrix-free Numba stencils or implicit links; `A`, `b` and the full residual vector are never allocated. The browser receives at most 80 × 80 samples of the true solution, while the residual always covers every unknown.

The `b = A·1` check on a 31 × 31 grid with `rtol = 10⁻⁶` reproduces the reference iteration counts: Jacobi **2213**, Gauss–Seidel **1108**, SOR **82** (ω ≈ 1.821465), SSOR **95** (ω = 1.9).

## Limits

- Poisson grids with `n ≤ 10,000` (100 million unknowns); networks up to 100 million nodes; at most 20,000 iterations; a compute limit of 20 seconds to 1 hour per method.
- The server runs **one computation at a time**; a second request gets HTTP `409` until the first finishes or is stopped. RAM keeps at most 6 results; results older than 30 minutes are dropped when a new computation starts, and nothing survives a restart.
- Displayed timings are single measurements on the machine running the server, not benchmarks.

## API

Interactive docs are at `/api/docs`. Main endpoints:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Status, RAM, demo settings |
| `POST` | `/api/problem` | Problem summary: size, `nnz`, sparsity image |
| `POST` | `/api/matrix` | `A`, `b` in CSR (or a stencil description for large problems) |
| `POST` | `/api/row` | One row of `A` |
| `POST` | `/api/solve` | Start a solve, returns an `id` |
| `GET` | `/api/jobs/{id}` · `/result` | Progress and result |
| `POST` | `/api/jobs/{id}/cancel` · `/pace` | Stop, change speed |

Error messages follow the `Accept-Language` header (`vi` or `en`).

## Tests

```bash
pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
```

The suite (26 cases) checks every method step by step against an independent matrix splitting, the stencil and boundary handling, the `b = 0` case, stopping and cancellation, Numba results against CSR, hand-solved spring and resistor examples, the reference iteration counts above, the API, and that the Vietnamese and English dictionaries have matching keys. `tests/e2e/*.mjs` are Playwright browser tests for development only. `scripts/check_100m.py` and `scripts/check_large_networks.py` are heavy checks (100 million unknowns) outside the regular suite. The hand-over verification notes (in Vietnamese) are in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Deployment (CI/CD)

- **GitHub Actions** ([`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml)) runs on every push and pull request:
  1. `test`: installs `requirements-dev.txt` and runs the full suite.
  2. `docker`: builds the image, runs it with `PORT=10000` and calls `/api/health`.
- **Render** ([`render.yaml`](render.yaml)) watches `main` with *Auto-Deploy: After CI Checks Pass*: only when both jobs are green does Render rebuild the image and replace the running version. If either fails, the current version stays up.

For your own Render instance: fork the repository, choose **New → Blueprint** in Render and point it at your fork. Remove `SPARSE_LAB_PUBLIC_DEMO` if you do not want the warning; paid plans have more RAM.

## Project layout

```
sparse_lab/                  Python package (the app)
├── __main__.py              CLI: python -m sparse_lab [--host] [--port]
├── server.py                FastAPI: API, single-job queue, demo settings
├── messages.py              Vietnamese/English error messages
├── hardware.py              Free RAM (Windows, Linux, container cgroup limit)
├── solvers/
│   ├── core.py              Request models, CSR assembly, four methods, node trace (small problems)
│   ├── networks.py          Springs and resistors: weighted assembly (small problems)
│   ├── large_grid.py        Large Poisson grids: Numba stencil, no A
│   └── large_networks.py    Large networks: Numba implicit links
└── static/                  Plain HTML/CSS/JS UI, i18n.js, bundled OFL font
tests/                       unittest suite (run in CI)
└── e2e/                     Playwright browser tests (development only)
scripts/                     Heavy opt-in checks (100 million unknowns)
docs/                        Verification notes
Dockerfile, render.yaml, run.ps1, .github/workflows/
```

## License

The code is released under the [MIT License](LICENSE). The Google Sans Flex font in `sparse_lab/static/` is under the [SIL Open Font License](sparse_lab/static/OFL.txt).

## References

- Y. Saad, *Iterative Methods for Sparse Linear Systems*, 2nd ed., SIAM, 2003.
- D. M. Young, *Iterative Solution of Large Linear Systems*, Academic Press, 1971.
- SciPy: [`csr_matrix`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.csr_matrix.html), [`spsolve_triangular`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve_triangular.html), [`spsolve`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve.html).
