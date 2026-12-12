# Sparse Lab

[![CI/CD](https://github.com/anhnb206110/sparse-lab/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/anhnb206110/sparse-lab/actions/workflows/ci-cd.yml)
[![Demo](https://img.shields.io/badge/demo-sparse--lab.onrender.com-1f6fc0)](https://sparse-lab.onrender.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) · **Tiếng Việt**

Ứng dụng web minh họa bốn phương pháp lặp **Jacobi, Gauss–Seidel, SOR và SSOR** cho hệ tuyến tính thưa. Có ba bài toán vật lý: tấm nhiệt (phương trình Poisson), chuỗi lò xo và mạng điện trở. Bạn đổi tham số, chạy phép giải thật trên Python và xem từng bước lặp, từng lượt quét, phần dư và cấu trúc ma trận thưa.

**Dùng thử:** <https://sparse-lab.onrender.com>. Giao diện có tiếng Việt và tiếng Anh: bấm nút `EN`/`VI` ở góc phải, hoặc thêm `?lang=en` vào địa chỉ.

> [!WARNING]
> **Bản demo công khai có tài nguyên rất hạn chế.** Nó chạy trên gói miễn phí của Render: khoảng 512 MB RAM, CPU dùng chung, chỉ một phép tính mỗi lúc cho mọi người truy cập. Mỗi phương pháp được tính tối đa 5 phút, và máy chủ tự ngủ sau khoảng 15 phút không ai dùng (lần mở đầu sau đó phải chờ khoảng một phút).
>
> Khi số ẩn vượt khoảng **250.000** (lưới Poisson lớn hơn 500 × 500), giao diện sẽ hiện cảnh báo. Với bài toán cỡ đó, hãy [chạy trên máy của bạn](#chạy-trên-máy-của-bạn): mã nguồn giống hệt bản demo, và chỉ bị giới hạn bởi RAM, CPU của máy bạn.

## Tính năng

- **Ba mô hình**, cùng dẫn về một hệ `A x = b` thưa, đối xứng xác định dương:
  - *Tấm nhiệt · Poisson*: lưới `n × n` điểm trong, lược đồ năm điểm, biên Dirichlet tùy chỉnh, nguồn nhiệt bằng 0, đều hoặc Gaussian. Có bài kiểm chứng "nghiệm toàn 1" (`b = A·1`).
  - *Chuỗi lò xo*: cân bằng lực `K u = F`, độ cứng xen kẽ, có thể thêm liên kết chéo.
  - *Mạng điện trở*: định luật Kirchhoff tại nút `G V = b`, nguồn áp và đất cố định.
- **Bốn phương pháp lặp** dùng chung `A`, `b`, `x₀` và điều kiện dừng `‖b − Ax‖₂ ≤ max(rtol‖b‖₂, atol)`, tính trên phần dư thật sau mỗi bước.
- **Theo dõi trực tiếp** trong lúc giải, có thể làm chậm từ 0,25 đến 64 bước/giây. Sau khi giải xong thì **phát lại**, tua, và **đi từng nút** trong 3 bước đầu: xem giá trị cũ, giá trị đề xuất, giá trị mới và láng giềng nào đã được cập nhật.
- **Xem ma trận**: phương trình của từng hàng, ảnh cấu trúc thưa, ba mảng CSR (`data`, `indices`, `indptr`), và tải `A`, `b` dạng JSON.
- **So sánh** bốn phương pháp: số bước, số lượt quét, thời gian tính, phần dư, sai khác so với nghiệm giải trực tiếp (`scipy.sparse.linalg.spsolve`).
- **Bài toán lớn không cần dựng ma trận**: lưới Poisson đến 10.000 × 10.000 và mạng đến 100 triệu nút được tính bằng stencil/kết nối ngầm biên dịch với Numba. Máy chủ kiểm tra RAM trống trước khi cấp phát.

## Chạy trên máy của bạn

Cần **Python 3.10 trở lên** (khuyên dùng 3.11 hoặc 3.12). Không cần Node hay bước build giao diện.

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

Mở <http://127.0.0.1:8765>. Trên Windows có thể chạy `./run.ps1` để làm các bước trên tự động. Mặc định máy chủ chỉ nghe `127.0.0.1`; dùng `--host 0.0.0.0` nếu muốn máy khác trong mạng truy cập.

Hoặc dùng Docker:

```bash
docker build -t sparse-lab .
docker run --rm -p 7860:7860 sparse-lab   # mở http://localhost:7860
```

Khi chạy trên máy riêng, giới hạn thời gian và cảnh báo của bản demo không áp dụng (xem [Cấu hình](#cấu-hình)).

### Cần bao nhiêu RAM?

Với bài toán lớn, bộ nhớ chủ yếu là các vector `float64`: Jacobi cần hai vector (16 byte/ẩn), Gauss–Seidel, SOR và SSOR cần một (8 byte/ẩn). Máy chủ cộng thêm khoảng 256 MiB cho Python, NumPy và Numba, và chỉ cho chạy khi tổng này nhỏ hơn 75% RAM đang trống.

| Bài toán | Số ẩn | Jacobi | GS / SOR / SSOR |
|---|---:|---:|---:|
| Lưới 500 × 500 | 250 nghìn | ~4 MB | ~2 MB |
| Lưới 1.000 × 1.000 | 1 triệu | ~16 MB | ~8 MB |
| Lưới 5.000 × 5.000 | 25 triệu | ~400 MB | ~200 MB |
| Lưới 10.000 × 10.000 | 100 triệu | ~1,5 GiB | ~0,75 GiB |

RAM chỉ là một giới hạn. Lưới càng mịn thì phương pháp lặp cổ điển càng cần nhiều bước (với Jacobi, số bước tăng cỡ `n²`). Vì vậy lưới lớn chủ yếu bị giới hạn bởi thời gian chạy, và chạy được một bước chưa có nghĩa là sẽ hội tụ nhanh.

## Cấu hình

Các biến môi trường dưới đây đều tùy chọn; khi không đặt, ứng dụng chạy như bản đầy đủ trên máy cá nhân.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `SPARSE_LAB_PUBLIC_DEMO` | *(trống)* | Đặt `1` để bật chế độ demo công khai: hiện cảnh báo khi bài toán lớn. |
| `SPARSE_LAB_SOFT_LIMIT_UNKNOWNS` | `250000` | Ngưỡng số ẩn bắt đầu hiện cảnh báo. |
| `SPARSE_LAB_MAX_SECONDS` | *(không giới hạn)* | Giới hạn thời gian tính tối đa cho mỗi phương pháp; giao diện khóa các lựa chọn dài hơn. |
| `SPARSE_LAB_SOURCE_URL` | link repo này | Đường dẫn mã nguồn hiện trong cảnh báo và thanh trên cùng. |
| `PORT` | `7860` | Cổng của container Docker. |

Bản demo trên Render dùng `SPARSE_LAB_PUBLIC_DEMO=1` và `SPARSE_LAB_MAX_SECONDS=300` (xem [`render.yaml`](render.yaml)).

## Mô hình và thuật toán

- **Tấm nhiệt.** Miền vuông đơn vị, `−Δu = f`, biên Dirichlet `u = g`. `n` là số điểm trong mỗi cạnh, `h = 1/(n+1)`, `N = n²`. Nhân lược đồ năm điểm với `h²` cho `4uᵢⱼ − (tổng bốn láng giềng) = h²fᵢⱼ`. Giá trị biên được chuyển sang `b`, nên `A` có 4 trên đường chéo, −1 ở các láng giềng và `nnz = 5n² − 4n`. Đánh số theo hàng, bắt đầu từ mép trên.
- **Lò xo và điện trở.** Mỗi nút tự do là một ẩn; điểm neo hoặc nguồn/đất đã biết được chuyển sang vế phải. Trọng số cạnh là độ cứng `k` hoặc độ dẫn `g = 1/R`; xương sống xen kẽ trọng số chuẩn và 0,6 lần, nhánh chéo có trọng số riêng.
- **Jacobi**: `x ← x + D⁻¹(b − Ax)`. **Gauss–Seidel / SOR**: quét theo thứ tự, dùng ngay giá trị mới, SOR trộn với hệ số `ω`. **SSOR**: một lượt SOR xuôi rồi một lượt SOR ngược trong mỗi bước.
- Gợi ý `ω = 2/(1 + sin(π/(n+1)))` là ω tối ưu của SOR cho lưới Poisson này; nó không phải ω tối ưu cho SSOR hay cho các mô hình mạng.
- **Lưới nhỏ** (`n ≤ 100`, mạng ≤ 80 nút): dựng `A` dạng CSR bằng SciPy, giải tam giác thưa, có nghiệm đối chứng giải trực tiếp. **Lưới lớn**: stencil hoặc kết nối ngầm viết bằng Numba, không dựng `A`, `b` hay vector phần dư đầy đủ. Giao diện chỉ nhận tối đa 80 × 80 điểm mẫu của nghiệm thật, còn phần dư luôn tính trên toàn bộ ẩn.

Bài kiểm chứng `b = A·1`, lưới 31 × 31, `rtol = 10⁻⁶` cho đúng số bước tham chiếu: Jacobi **2213**, Gauss–Seidel **1108**, SOR **82** (ω ≈ 1,821465), SSOR **95** (ω = 1,9).

## Giới hạn

- Lưới Poisson `n ≤ 10.000` (100 triệu ẩn); mạng tối đa 100 triệu nút; tối đa 20.000 bước; giới hạn tính 20 giây đến 1 giờ mỗi phương pháp.
- Máy chủ chạy **một phép tính tại một thời điểm**; yêu cầu thứ hai nhận mã `409` cho đến khi phép tính trước xong hoặc bị dừng. RAM giữ tối đa 6 kết quả; kết quả cũ hơn 30 phút bị xóa khi có phép tính mới, và không có gì được lưu qua lần khởi động lại.
- Thời gian hiển thị là số đo một lần trên máy đang chạy, không phải benchmark.

## API

Tài liệu tương tác ở `/api/docs`. Các điểm cuối chính:

| Phương thức | Đường dẫn | Việc |
|---|---|---|
| `GET` | `/api/health` | Trạng thái, RAM, cấu hình demo |
| `POST` | `/api/problem` | Mô tả bài toán: kích thước, `nnz`, ảnh cấu trúc |
| `POST` | `/api/matrix` | `A`, `b` dạng CSR (hoặc mô tả stencil với bài lớn) |
| `POST` | `/api/row` | Một hàng của `A` |
| `POST` | `/api/solve` | Bắt đầu giải, trả về `id` |
| `GET` | `/api/jobs/{id}` · `/result` | Tiến độ và kết quả |
| `POST` | `/api/jobs/{id}/cancel` · `/pace` | Dừng, đổi tốc độ |

Thông báo lỗi trả về theo header `Accept-Language` (`vi` hoặc `en`).

## Kiểm thử

```bash
pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
```

Bộ kiểm thử (26 ca) đối chiếu từng bước của bốn phương pháp với phép tách ma trận độc lập, kiểm tra stencil và biên, trường hợp `b = 0`, dừng và hủy, kết quả Numba khớp CSR, các ví dụ giải tay của lò xo và điện trở, số bước tham chiếu ở trên, API, và việc hai bộ từ điển Việt/Anh khớp khóa. Các tệp `tests/e2e/*.mjs` là kiểm thử trình duyệt bằng Playwright, chỉ dùng khi phát triển. `scripts/check_100m.py` và `scripts/check_large_networks.py` là phép thử nặng (100 triệu ẩn), không nằm trong bộ chạy thường xuyên. Ghi chép kiểm tra lúc bàn giao nằm ở [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Triển khai (CI/CD)

- **GitHub Actions** ([`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml)) chạy mỗi lần đẩy và mỗi pull request:
  1. `test`: cài `requirements-dev.txt`, chạy toàn bộ kiểm thử.
  2. `docker`: build image, chạy container với `PORT=10000` và gọi `/api/health`.
- **Render** ([`render.yaml`](render.yaml)) theo dõi nhánh `main` với chế độ *Auto-Deploy: After CI Checks Pass*: chỉ khi cả hai bước trên xanh thì Render mới build lại image và thay bản đang chạy. Bước nào đỏ thì bản cũ vẫn giữ nguyên.

Muốn có bản riêng trên Render: fork repo, vào Render chọn **New → Blueprint**, trỏ tới fork của bạn. Bỏ `SPARSE_LAB_PUBLIC_DEMO` nếu không cần cảnh báo; gói trả phí có nhiều RAM hơn.

## Cấu trúc thư mục

```
sparse_lab/                  Gói Python (ứng dụng)
├── __main__.py              Dòng lệnh: python -m sparse_lab [--host] [--port]
├── server.py                FastAPI: API, hàng đợi một tác vụ, cấu hình demo
├── messages.py              Thông báo lỗi Việt/Anh
├── hardware.py              Đọc RAM (Windows, Linux, giới hạn cgroup của container)
├── solvers/
│   ├── core.py              Mô hình yêu cầu, lắp CSR, bốn phương pháp, trace từng nút (bài nhỏ)
│   ├── networks.py          Lò xo và điện trở: lắp hệ có trọng số (bài nhỏ)
│   ├── large_grid.py        Poisson lớn: stencil Numba, không dựng A
│   └── large_networks.py    Mạng lớn: kết nối ngầm Numba
└── static/                  Giao diện HTML/CSS/JS thuần, i18n.js, font kèm giấy phép OFL
tests/                       Bộ unittest (chạy trong CI)
└── e2e/                     Kiểm thử trình duyệt bằng Playwright (chỉ khi phát triển)
scripts/                     Phép thử nặng tùy chọn (100 triệu ẩn)
docs/                        Ghi chép kiểm tra
Dockerfile, render.yaml, run.ps1, .github/workflows/
```

## Giấy phép

Mã nguồn phát hành theo [giấy phép MIT](LICENSE). Font Google Sans Flex trong `sparse_lab/static/` theo [SIL Open Font License](sparse_lab/static/OFL.txt).

## Tài liệu tham khảo

- Y. Saad, *Iterative Methods for Sparse Linear Systems*, 2nd ed., SIAM, 2003.
- D. M. Young, *Iterative Solution of Large Linear Systems*, Academic Press, 1971.
- SciPy: [`csr_matrix`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.csr_matrix.html), [`spsolve_triangular`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve_triangular.html), [`spsolve`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve.html).
