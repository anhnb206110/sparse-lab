# Kiểm tra bản bàn giao — 2026-12-08

> Ghi chép các kiểm tra đã chạy khi bàn giao mã nguồn, trên máy phát triển. Ảnh, log và báo cáo trong `artifacts/` không được đưa vào repo; có thể tạo lại bằng các script trong `tests/`. Từ sau bản này, bộ kiểm thử còn có thêm `tests/test_i18n.py` (từ điển Việt/Anh và thông báo lỗi theo ngôn ngữ).

Backend: **19 kiểm tra đạt** qua `unittest discover -s tests -v`:

- Bốn thuật toán khớp phép tách ma trận độc lập sau một bước; trace từng nút khớp nghiệm sau hai bước, gồm cả SSOR.
- Stencil không nối nhầm cuối hàng với đầu hàng kế tiếp; A đối xứng xác định dương trên lưới thử.
- Bài tấm 3×3: tâm 25; điểm giữa hàng trên 52,678571…
- n=1 cộng đúng cả bốn biên và h²f.
- Bài b=A·1, n=31, rtol=10⁻⁶ khớp số bước gốc: 2213 / 1108 / 82 / 95 với ω tương ứng.
- Vế phải bằng 0, trạng thái đã giải ngay từ đầu, giới hạn bước và hủy.
- API kiểm miền giá trị, CSR tải xuống, hàng phương trình và tác vụ so sánh nền.
- Stencil Numba khớp CSR cho cả bốn phương pháp, với nguồn 0, đều và Gaussian; chuẩn phần dư tính toàn lưới khớp phép tính độc lập.
- Hệ số/thông tin lưới 100 triệu ẩn được tạo mà không cấp phát ma trận. Công thức con trỏ CSR sinh từ stencil khớp CSR thật trên lưới thử.
- Làm chậm giải xuất bản bước thật 0,1,2,3 và loại thời gian chờ khỏi giới hạn tính toán.
- Hai mô hình mới: trường hợp hai nút lò xo có K=[[20,−10],[−10,20]], F=[10,0] cho u=[2/3,1/3]; mạch 2 nút, nguồn 10 V và ba điện trở 10 Ω cho V=[20/3,10/3].
- Jacobi/GS/SOR/SSOR với đường chéo không đều khớp phép tách ma trận độc lập; trace khớp hai bước thật. Cả bốn hội tụ về nghiệm trực tiếp cho cả hai mô hình; thêm/bỏ cạnh chéo làm thay đổi A.

`network_ui.mjs`: hai lựa chọn mô hình, điều khiển vật lý, so sánh bốn phương pháp, đổi dấu lực/điện áp, hình vẽ, phương trình/CSR có trọng số, phát từng nút, theo dõi trực tiếp, hủy và chuyển lại Poisson đều đạt. Mobile 390 px không tràn ngang; không có lỗi JavaScript. Ảnh `artifacts/network-springs.png`, `network-resistors.png`, `network-mobile.png`; báo cáo `network-ui-checks.json`.

Mạng lớn (`test_large_networks.py`): hàng hệ số ngầm khớp CSR thật ở N=2,3,4,7,80, gồm cả nhánh song song ở N=4; ba bước của cả bốn phương pháp khớp nghiệm CSR và phần dư độc lập, với lực/điện áp âm và giá trị đầu khác 0. Ảnh cấu trúc gom ô khớp CSR thật tại N=81,173,1001. Metadata N=100 triệu không cấp phát ma trận; mẫu có chỉ số gốc và chứa nút chịu lực.

`tests/check_large_networks.py` đã chạy **một bước thực** của cả bốn phương pháp trên N=1 triệu cho cả hai mô hình, và một bước Jacobi trên N=100 triệu cho mỗi mô hình. Jacobi 100 triệu: lò xo ~4,376 giây tính toán; điện trở ~4,368 giây. Hai vector float64 chứa 1,6 tỷ byte (~1,49 GiB), chưa tính bộ nhớ nền. Phần dư Jacobi khớp công thức tính độc lập. Báo cáo `artifacts/large-network-checks.json`. Không phải phép thử hội tụ hoàn toàn.

`large_network_ui.mjs` đạt: chọn 1 triệu/100 triệu ẩn, chạy trực tiếp và hủy trên 1 triệu, biểu đồ mẫu ghi rõ, truy vấn hàng gốc bất kỳ, kích thước ma trận và tên file tải theo N thật, mobile không tràn, không có lỗi JavaScript. Ảnh `large-springs.png`, `large-resistors.png`; báo cáo `large-network-ui-checks.json`.

Kiểm tra tích hợp lưới **10.000×10.000 = 100.000.000 ẩn**: một bước Jacobi thực trên máy hiện tại, không dựng A, đạt. Số đo `compute_ms=465,6868` (khoảng 0,47 giây); toàn yêu cầu khoảng 2,99 giây. Hai lưới float64 chứa 1.600.640.064 byte (~1,49 GiB). Phần dư 5589,83452348994 khớp biểu thức độc lập `sqrt(3125n−3750)`. Chỉ gửi 6400 giá trị lấy mẫu lên UI. Báo cáo `artifacts/100m-check.json`. **Đây không phải kiểm tra hội tụ hoàn toàn**, cũng không đo đỉnh RAM toàn tiến trình.

Kiểm thử `live_smoke.mjs`: trạng thái xuất hiện trước khi giải xong; đổi tốc độ và hủy trong khi giải; nhập n=10000; xem phương trình hàng 100 triệu không dựng A; kích thước thật và nhãn lấy mẫu đúng; không chồng tiêu đề, bộ phát vẫn trong viewport. Không có lỗi JavaScript.

Kiểm thử `layout_smoke.mjs`: nhóm cài đặt thu gọn giữ giá trị, ẩn/hiện toàn bộ cài đặt, vùng kết quả neo tại 12 px khi cuộn, canvas giữ tỷ lệ và bộ phát hiển thị trong màn hình 1366×768; mobile 390 px không tràn ngang.

Frontend: **8 nhóm kiểm tra đạt** bằng Chromium headless. Báo cáo chính xác tại `artifacts/ui-checks.json`; không có lỗi JavaScript chưa xử lý.

- Nạp dữ liệu Python và vẽ canvas.
- Jacobi 3×3 cập nhật nút đầu thành 25; tốc độ chậm và nút tạm dừng.
- Chọn hàng, vế phải biên, ánh xạ CSR và tải JSON.
- SSOR đảo thứ tự ở lượt thứ hai trong cùng bước.
- So sánh bốn phương pháp 15×15, gợi ý ω, chọn lại kết quả và tua đến cuối.
- Bài một ẩn ra 25 °C.
- Chuyển bài kiểm chứng ra nghiệm 1, bỏ đơn vị °C.
- Màn hình 390 px không tràn ngang; đồ thị dựng lại theo độ rộng thực.

Đã xem ảnh đầy đủ các tab tấm nhiệt, phương trình, ma trận, so sánh và màn hình nhỏ. Font phục vụ nội bộ kèm OFL, không dùng CDN. Launcher PowerShell đã kiểm cú pháp; backend đã khởi động và kiểm `/api/health` tại cổng 8765.

Thời gian chạy là số đo một lần trên máy hiện tại. Chưa có đánh giá hiệu năng trên nhiều loại máy hoặc khả năng phục vụ đồng thời nhiều người; ứng dụng được giới hạn cho demo cục bộ. Các giới hạn phát lại/lưới được ghi trong README và giao diện.
