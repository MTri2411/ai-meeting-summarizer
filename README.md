# Trợ lý Biên bản Cuộc họp (AI Meeting Summarizer)

Ứng dụng web **chạy hoàn toàn trong trình duyệt, không backend, không đăng nhập**. Thư ký ghi âm hoặc tải lên file cuộc họp, AI (Google Gemini) tự động tạo:

1. **Bản tóm tắt / biên bản** theo cấu trúc 5 mục bắt buộc.
2. **File PDF biên bản** tiếng Việt (nhúng font Unicode), tải xuống được.

Mọi dữ liệu lưu **cục bộ** trên máy thư ký bằng **IndexedDB**. Việc xử lý AI gọi **trực tiếp Google Gemini API từ trình duyệt** với API key do người dùng tự nhập.

## Tính năng chính

- **Một màn hình, không điều hướng** — không đăng nhập, mở là dùng ngay. Sidebar đóng/mở; các mục phụ (Lịch sử, Thành viên, Ngữ cảnh công ty, Cài đặt) mở dạng modal.
- Khu vực chính gộp **tạo cuộc họp + xử lý + xem kết quả** tại chỗ: thông tin họp + tích chọn thành viên (mô tả riêng phiên) + thu âm trực tiếp/tải lên — tất cả trên một trang.
- **Pipeline tối ưu cho cuộc họp dài (2–3 giờ)**: ffmpeg.wasm cắt file thành từng đoạn 12–20 phút (stream-copy MP3 khi có thể — gần như tức thì), Gemini nghe song song nhiều đoạn cùng lúc và trích nội dung, cuối cùng gộp thành biên bản.
- Tiến trình hiển thị chi tiết: % tổng, trạng thái từng đoạn (đang cắt / đang phân tích / xong), ETA, nhật ký xử lý trực tiếp.
- Kết quả hiển thị inline: Tóm tắt · Biên bản PDF.
- Quản lý **danh bạ thành viên** và **hồ sơ ngữ cảnh công ty**.
- **Cơ chế học hỏi 4 lớp** nạp vào prompt; AI đề xuất cập nhật hồ sơ → lưu vào vùng **chờ duyệt**, chỉ ghi khi thư ký xác nhận.
- **Lịch sử** cuộc họp: tìm kiếm, lọc, ghim, sửa, xóa (có xác nhận; tự gỡ ghim trước khi xóa).
- **Sao lưu / Khôi phục**: xuất JSON hoặc ZIP (kèm audio), nhập có cảnh báo trùng (gộp/ghi đè), nhắc sao lưu định kỳ.
- Xóa file âm thanh gốc để tiết kiệm dung lượng (giữ lại kết quả).
- Giao diện nền trắng, màu chủ đạo #e90868 (hồng) và #39ca7d (xanh), hiệu ứng mượt (framer-motion), responsive.

## Tech stack

React + TypeScript, Vite, Tailwind CSS, framer-motion, lucide-react, Dexie (IndexedDB), Zustand (state UI + dữ liệu), ffmpeg.wasm, pdfmake, JSZip + FileSaver.

## Chạy dự án

```bash
npm install
npm run dev      # chạy môi trường phát triển
npm run build    # đóng gói SPA tĩnh vào thư mục dist/
npm run preview  # xem thử bản build
```

Sau khi build, thư mục `dist/` là SPA tĩnh có thể host ở bất kỳ static host nào (cần header COOP/COEP cho ffmpeg.wasm).

## Cấu hình API (quan trọng)

1. Mở **Cài đặt** → nhập **Gemini API key** (`AIza...`, lấy tại Google AI Studio). Key chỉ lưu trong IndexedDB của máy này, không log ra console.
2. Chọn **model Gemini** (mặc định `gemini-2.5-flash`).
3. Chọn **ngôn ngữ cuộc họp** = Tiếng Việt (`vi`) để tăng độ chính xác.
4. Chọn **chế độ**: Ưu tiên độ chính xác (đoạn 12 phút) hoặc Ưu tiên tốc độ (đoạn 20 phút, ít request hơn — khuyến nghị cho file 2h+).

### Lưu ý gọi API trực tiếp từ trình duyệt

- **CORS:** Google Gemini cho phép gọi trực tiếp từ trình duyệt nên không cần proxy.
- **Bảo mật key:** key nằm trong trình duyệt nên về lý thuyết có thể bị lộ. Chấp nhận được vì đây là máy cá nhân của thư ký với key của chính họ. Ứng dụng đã: ẩn ký tự khi nhập, không log key, không đưa key vào file sao lưu.

## Cách hoạt động của pipeline

1. **Chuẩn bị âm thanh** — đọc thời lượng file, tải trước ffmpeg.wasm nếu cần cắt.
2. **Chia đoạn** — lập kế hoạch cắt file thành các đoạn 12–20 phút (tùy chế độ).
3. **Phân tích từng đoạn** — ffmpeg cắt tuần tự và luôn chạy trước vài đoạn (hàng đợi prefetch); nhiều worker Gemini nghe song song các đoạn đã cắt và trích nội dung chính (JSON).
4. **Tạo biên bản** — gộp các tóm tắt trung gian thành biên bản 5 mục + action items + đề xuất cập nhật hồ sơ.

Tiến trình được lưu trong IndexedDB (`pipelineJobs`) — nếu lỗi hoặc đóng tab giữa chừng, có thể **tiếp tục** từ đoạn đã xong thay vì chạy lại từ đầu.

## Cấu trúc thư mục

```
src/
  components/         # AppShell, Sidebar, Modals, ErrorBoundary
  components/ui/      # GlowButton, Card, Modal, ConfirmDialog, Toaster, ProgressSteps...
  db/                 # schema Dexie + truy cập dữ liệu
  services/ai/        # AIProvider, gemini, promptBuilder (4 lớp ngữ cảnh), factory
  services/audio/     # recorder (MediaRecorder), chunker (kế hoạch chia đoạn), ffmpegSegmenter
  services/pdf/       # sinh PDF biên bản tiếng Việt
  services/backup/    # export/import JSON & ZIP
  services/pipeline   # orchestrate toàn bộ giai đoạn xử lý
  features/workspace/ # ComposePanel + ProcessingPanel + ResultsPanel (khu vực chính 1 màn hình)
  features/           # results (tabs), members, context, history, settings, learning, backup
  lib/                # tiện ích chung
  store/              # useUI (điều phối 1 màn hình), useToast (zustand)
```
