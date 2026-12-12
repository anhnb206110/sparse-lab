---
title: Sparse Lab
emoji: 🧮
colorFrom: blue
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
short_description: Jacobi, Gauss–Seidel, SOR, SSOR cho hệ tuyến tính thưa
---

# Sparse Lab

> **Triển khai:** mỗi lần đẩy lên nhánh `main`, GitHub Actions chạy kiểm thử rồi đồng bộ mã sang Hugging Face Space (Docker). Xem mục [Triển khai](#triển-khai) ở cuối.

Web demo bằng tiếng Việt cho bài tấm nhiệt và bốn phương pháp **Jacobi, Gauss–Seidel, SOR, SSOR**. Backend NumPy/SciPy CSR cho lưới nhỏ và Numba stencil cho lưới lớn. Thiết kế theo video `output/sparse-iter-video/v11/v11d`: nền trắng, Google Sans Flex, nhấn xanh `#1f6fc0`.

## Ba mô hình có thể chọn

Chọn **Bài toán mô phỏng** ở đầu cột cài đặt:

- **Tấm nhiệt · Poisson:** giữ nguyên chế độ lưới, nguồn và biên; hỗ trợ n≤10.000 mỗi cạnh.
- **Chuỗi lò xo · cân bằng lực:** 2–100.000.000 nút tự do, hai đầu neo u=0. Chỉnh số nút, lực, nút chịu lực, độ cứng chuẩn và thêm/bỏ liên kết chéo. Độ cứng trên xương sống xen kẽ k và 0,6k; nhánh chéo 0,4k. Lắp hệ K u=F từ cân bằng lực. Với tối đa 80 nút, vẽ từng lò xo và chuyển vị; hệ lớn dùng biểu đồ điểm mẫu có chỉ số gốc. Tọa độ vẽ được co giãn để nhìn rõ; số chuyển vị là kết quả tính thật. Đây là mô hình tuyến tính tìm cân bằng tĩnh, không phải mô phỏng dao động theo thời gian.
- **Mạng điện trở · điện thế nút:** 2–100.000.000 nút chưa biết, nguồn điện áp cố định và đất 0 V. Chỉnh điện áp nguồn, điện trở chuẩn và nhánh chéo. Trọng số cạnh là độ dẫn g=1/R; xương sống xen kẽ g và 0,6g; các nhánh chéo có 0,5g hoặc 0,7g. Lắp hệ nút G V=b theo Kirchhoff. Với tối đa 80 nút, tô màu điện thế và vẽ chiều dòng nhánh Iij=gij(Vi−Vj); hệ lớn hiện mẫu điện thế theo chỉ số gốc, không suy ra dòng ở nhánh thiếu mẫu. Khi đổi đồng đều mọi điện trở, điện thế có thể giữ nguyên nhưng dòng điện thay đổi; đổi nhánh chéo thay đổi phân bố điện thế.

Cả ba dùng chung bốn phương pháp, so sánh, điều kiện dừng, theo dõi trực tiếp/làm chậm, phát lại và trace từng nút cho hệ nhỏ. Mạng mới dùng đường chéo và trọng số thật; không chia cố định cho 4 hay áp công thức ω tối ưu Poisson. Chọn nút để xem lực/dòng trên các cạnh, phương trình và hàng CSR. Điểm neo/nguồn/đất được loại khỏi danh sách ẩn và đưa sang b.

**Mạng lớn:** giới hạn 80 chỉ dành cho hình vẽ chi tiết, không giới hạn số ẩn. N>80 tính kết nối ngầm bằng Numba/float64 cho cả bốn phương pháp, không dựng A, b, vector phần dư hay danh sách cạnh đầy đủ. Jacobi dùng hai vector 8N byte mỗi vector; GS/SOR/SSOR dùng một vector. Kiểm RAM trống trước khi cấp phát. Chỉ gửi tối đa 80 mẫu của nghiệm thật về trình duyệt, luôn gồm hai đầu và vị trí lực; phần dư tính trên toàn N ẩn. Các điểm mẫu không được nối thành mạng vật lý nhỏ giả. Hàng bất kỳ được sinh đúng từ kết nối gốc; file tải xuống là mô tả mô hình để tái tạo A, không phải CSR đầy đủ. Số ẩn bằng nhau chưa đồng nghĩa tốc độ hội tụ bằng nhau: mạng chuỗi và lưới Poisson có cấu trúc/phổ khác nhau.

## Chạy

Từ thư mục dự án trên máy hiện tại:

```powershell
./apps/poisson-demo/run.ps1
```

Mở **http://127.0.0.1:8765**. Máy hiện tại có sẵn môi trường Python phù hợp; launcher thử môi trường `.venv` của demo trước rồi môi trường `vieneu-env` cạnh dự án. Có thể chỉ định `-Python <duong-dan-python.exe>` và `-Port 8766`.

Cài độc lập (Python 3.10+), không cần Node hay bước build frontend:

```powershell
cd apps/poisson-demo
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r requirements.txt
./.venv/Scripts/python.exe server.py --port 8765
```

Backend chỉ lắng nghe `127.0.0.1`. Frontend được phục vụ cùng origin, không phụ thuộc CDN. API có tài liệu tại `/api/docs`.

## Dùng thử

1. Chọn lưới 3 × 3, chọn Jacobi và **Chạy mô phỏng**.
2. Chuyển bộ phát sang **Từng nút · 3 bước đầu**, bấm bước tiếp hoặc phát ở 0,25 nút/s. Nút góc trên trái được cập nhật từ 0 lên 25 trong bài mặc định.
3. Thử Gauss–Seidel: các láng giềng đã quét được dùng ngay. SOR thêm hệ số ω; SSOR có một lượt xuôi và một lượt ngược trong mỗi bước.
4. Bấm lên tấm để chọn điểm; mở **Hệ phương trình** để xem hàng tương ứng. Tab **Ma trận thưa** cho xem cấu trúc A, CSR và tải A/b thật dạng JSON.
5. Chọn 31 × 31, bấm gợi ý ω cho SOR, rồi **So sánh cả 4 phương pháp**. Các phương pháp dùng chung A, b, x₀ và ngưỡng dừng; SOR/SSOR dùng cùng ω đã nhập. Chọn tên trong bảng hoặc chú giải đồ thị để phát lại.

## Bài toán và thuật toán

- Miền vuông đơn vị; `−Δu = f`, biên Dirichlet `u = g`, độ dẫn nhiệt không đổi; `f = Q/κ`.
- `n` là số điểm **trong** mỗi cạnh, `h=1/(n+1)`, `N=n²`; tổng điểm kể cả biên `(n+2)²`. Hàng i=1 ở sát mép trên. Đánh số 1-based `m=(i−1)n+j`.
- Nhân phương trình sai phân với h²: `4uᵢⱼ − tổng 4 láng giềng = h²fᵢⱼ`. Biên được chuyển sang b. A đường chéo 4, láng giềng trong −1, `nnz=5n²−4n`.
- Tấm mặc định: mép trên 100 °C, ba mép khác 0 °C. Nguồn có thể bằng 0, đều hoặc Gaussian ở tâm (độ rộng chuẩn hóa 0,12). Không có sự nhập nhằng nhiệt độ ở góc: giá trị trung bình chỉ để vẽ, không tham gia stencil điểm trong.
- Bài **kiểm chứng nghiệm toàn 1** dùng biên 1 và nguồn 0, tương đương b=A·1. Đây là bài kiểm số liệu trong video, khác với bài tấm 100 °C.
- Với n≤100: NumPy tính vector; SciPy lưu CSR và giải tam giác thưa. Không dựng ma trận đặc N×N hay nghịch đảo đặc để giải; chỉ cắt tối đa 9×9 để xem. Với n>100: dùng stencil trực tiếp, biên đệm và vòng lặp Numba float64. Không cấp phát A, b hoặc vector phần dư đầy đủ; GS/SOR vẫn quét theo hàng đúng thứ tự, SSOR vẫn xuôi rồi ngược.
- Jacobi: `x ← x + (b−Ax)/4`. GS/SOR: hiệu chỉnh bằng hệ tam giác dưới `D/ω+L`; GS có ω=1. SSOR thực hiện **SOR xuôi rồi SOR ngược**, không dùng công thức SSOR cũ đã sửa trong video.
- Tất cả kiểm **phần dư thật** sau mỗi bước: `‖b−Ax‖₂ ≤ max(rtol ‖b‖₂, atol)`, với `atol=1e−12`. Khi b=0, UI hiện phần dư tuyệt đối.
- Nghiệm đối chứng với n≤100 dùng SciPy `spsolve` của **cùng hệ lưới**. Sai khác đó là sai số giải hệ; không phải sai số rời rạc so với nghiệm PDE liên tục. Lưới lớn không giải trực tiếp đối chứng; UI ghi rõ và không hiện một sai số giả.
- Gợi ý `ω=2/(1+sin(π/(n+1)))` cho SOR trên lưới Poisson này. Không coi đây là ω tối ưu SSOR hay cam kết ít bước nhất với mọi b/x₀/ngưỡng dừng.

## Phát lại và giới hạn

- **Trực tiếp trong lúc giải:** backend gửi trạng thái thật, số bước và phần dư; trình duyệt cập nhật khoảng mỗi 100 ms, không phải chờ giải xong. Chọn **Làm chậm khi giải** để giới hạn 0,25–64 bước lặp/giây bằng thanh tốc độ. Có thể đổi tốc độ hoặc bỏ làm chậm ngay khi đang chạy. Thời gian chờ chủ động được loại khỏi thời gian tính và giới hạn tính toán.
- **Phát lại sau khi giải:** 0,25–64 bước/nút mỗi giây, độc lập với thời gian tính thật. Có dừng, tua, về đầu và đi từng bước. Đây là tiến trình giải số, không phải mô phỏng nhiệt theo thời gian vật lý.
- Cài đặt có bốn nhóm thu gọn độc lập và nút ẩn toàn bộ. Ở màn hình ≥1000 px và cao ≥650 px, vùng kết quả tự neo khi cuộn tới cách mép trên 12 px. Hình tự co vừa chiều cao còn lại; bộ phát luôn trong vùng quan sát. Công thức/ma trận dài cuộn bên trong. Đồ thị có thể thu gọn riêng. Trên màn hình nhỏ vùng kết quả cuộn bình thường.
- Chế độ từng nút dành cho n≤9, lưu tối đa 3 bước đầu, với đúng giá trị trước/sau, láng giềng cũ/mới và thứ tự quét. Với Jacobi, các ô lần lượt hiện là **bộ đệm đang ghi**; đọc láng giềng vẫn từ bước cũ. Phần dư tại lúc đang quét được tính trên bản đang ghi; đường hội tụ ghi các bước hoàn tất.
- Với lưới lớn, snapshot được lấy thưa có nhãn bước thật; không nội suy thành các bước chưa tính. Đồ thị có lịch sử phần dư sau mọi bước. Hai đầu k=0 và bước cuối luôn có snapshot.
- n=1–10.000 (tối đa **100 triệu ẩn**), tối đa 20.000 bước. Giới hạn tính mỗi phương pháp chọn 20 giây–1 giờ; mặc định 1 phút và loại thời gian chờ làm chậm. Hết giới hạn được ghi rõ, không báo hội tụ giả. Có hủy tác vụ; backend chạy một tác vụ tại một thời điểm, giữ tối đa 6 kết quả trong RAM.
- n>100: ảnh lấy mẫu tối đa **80×80 từ lưới gốc**. Các ô ảnh kề nhau không được trình bày là láng giềng thật. Phần dư vẫn tính trên **tất cả ẩn**, không lấy trên ảnh mẫu. Ma trận hiển thị kích thước thật; tải xuống là mô tả stencil và biên/nguồn để tái tạo, không phải file CSR nhiều GB. Có thể nhập bất kỳ hàng gốc nào trong tab phương trình.
- n=10.000 cần khoảng **1,49 GiB cho hai lưới float64 Jacobi** (GS/SOR/SSOR dùng một lưới ~0,75 GiB), cộng bộ nhớ nền và JIT. Kiểm tra RAM trống trước khi cấp phát. Chạy được một bước không đồng nghĩa hội tụ nhanh; lưới rất mịn có thể cần rất nhiều bước.
- Thời gian tính thực gồm cập nhật và kiểm phần dư, loại phần dựng ảnh, lưu snapshot và truyền JSON. Thời gian đo một lần tùy máy/triển khai, không phải benchmark tổng quát. SSOR hiển thị cả bước lẫn lượt quét để so sánh công sức.
- Khi đang giải trực tiếp, thang màu có thể mở rộng khi xuất hiện giá trị vượt mức. Khi phát lại kết quả, thang màu cố định theo các snapshot. Khi ma trận lớn, ảnh cấu trúc gom ô và ghi rõ; n≤100 tải được CSR đầy đủ, n>100 tải mô tả stencil.
- Thang nhiệt dùng xanh lam → xanh nhạt → kem → cam → đỏ; canvas và chú giải dùng chung các mốc màu. Chữ trên ô đổi sáng/tối theo màu nền. Giữa thang là giữa miền giá trị đang hiển thị, không mặc định là 0 °C. Phần readme-strip dưới vùng mô phỏng đã bỏ; quy ước chi tiết nằm trong tài liệu này.
- Bản này phục vụ demo cục bộ; không có lưu kết quả qua lần khởi động lại.

## Kiểm tra

```powershell
python -m unittest discover -s tests -v
```

Kiểm tra stencil, biên/nguồn, n=1, trường hợp b=0, đối chiếu từng lượt với phép tách ma trận độc lập, trace từng nút, dừng/hủy, API và số liệu 31×31 trong video. Bài b=A·1, rtol=10⁻⁶: Jacobi **2213**, GS **1108**, SOR **82** ở ω≈1,821465; SSOR **95** ở ω=1,9.

`tests/ui_smoke.mjs`, `tests/layout_smoke.mjs`, `tests/live_smoke.mjs` kiểm thử trình duyệt headless (cần Playwright, chỉ cho phát triển). Có thể đặt `POISSON_PLAYWRIGHT_MODULE` và `POISSON_CHROME` để dùng bản cài sẵn. Ảnh và báo cáo tại `artifacts/`. `tests/check_100m.py` là phép thử chủ động một bước Jacobi trên 100 triệu ẩn, cần RAM phù hợp và server đang chạy; không nằm trong bộ kiểm thử thường xuyên.

## Nguồn đối chiếu

- Nội dung/video tại `../../output/sparse-iter-video/v11/`: `script11c_visual.json`, `results11.md`, `experiment11.py`; SSOR dùng lượt xuôi/ngược theo bản đã sửa.
- SciPy CSR: https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.csr_matrix.html
- Giải tam giác: https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve_triangular.html
- Giải trực tiếp đối chứng: https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve.html
- Font Google Sans Flex (OFL): https://github.com/google/fonts/tree/main/ofl/googlesansflex

## Triển khai

Ứng dụng chạy dạng container Docker trên **Hugging Face Spaces**. Space đọc cấu hình từ khối YAML ở đầu tệp này (`sdk: docker`, `app_port: 7860`).

Quy trình CI/CD nằm trong `.github/workflows/ci-cd.yml`:

1. **test**: cài `requirements-dev.txt`, chạy `python -m unittest discover -s tests -v`.
2. **docker**: build `Dockerfile`, chạy thử container và gọi `/api/health`.
3. **deploy** (chỉ khi đẩy lên `main`): tải mã lên Space bằng `huggingface_hub` (tự tạo Space nếu chưa có).

Cấu hình một lần trong *Settings → Secrets and variables → Actions* của repo GitHub:

- Secret `HF_TOKEN`: token Hugging Face có quyền *write*.
- Variable `HF_SPACE`: tên Space dạng `<tài-khoản>/sparse-lab`.

Chạy container ở máy:

```bash
docker build -t sparse-lab .
docker run -p 7860:7860 sparse-lab   # mở http://localhost:7860
```

Bản công khai chỉ xử lý **một tác vụ giải mỗi lúc** (tác vụ thứ hai nhận mã 409 cho tới khi tác vụ trước xong), và cỡ bài toán lớn bị giới hạn bởi RAM của Space.
