# DESIGN.md — Sổ ôn Backend (apps/web)

Đọc trước khi dựng màn mới. Lời chủ dự án thắng mọi mặc định của skill (evon ui-ux, frontend-design).

## Brief
- **Sản phẩm:** nền tảng ôn phỏng vấn Java backend, công khai, đăng nhập Google để lưu tiến độ (người dùng nói).
- **Cho ai:** người học backend từ Junior tới Senior, mở hằng ngày, chủ yếu đọc và luyện (đoán từ nội dung).
- **Việc chính:** học tiếp theo lộ trình; ôn thẻ và câu hỏi phỏng vấn; xem mô phỏng hệ thống.
- **Khác biệt:** mô phỏng hệ thống chạy thật (request qua gateway, cache, DB, Kafka) và bài rút từ dự án thật của tác giả.

## Bộ mặt và token
- **Bộ mặt:** Soft (P13): sidebar trắng không viền, nội dung trên nền xám `#f5f6fb`, card nổi `shadow-card` + `ring-1 ring-black/3`.
- **Màu nhấn:** xanh navy `#1e40af` (tối: `#60a5fa`). Chủ dự án không thích tím. Logo: gradient `#1e3a8a → #2563eb`.
- **Font:** Inter (một họ), code JetBrains Mono.
- **Cỡ chữ (lấy theo javabuilder, chủ dự án chọn):** thân 16/24; hero 50/56 w900 (34 ở điện thoại); tên trang và tiêu đề khối 30/36 w800; tên card 16 w700; mô tả 14; nút 14 w600; link sidebar 16 w500.
- **Dark mode:** có, mặc định sáng.
- Token nằm ở `src/app/globals.css`; đổi brand ở `--primary`, `.brand-mark`.

## Luật đã chốt với chủ dự án
- Không làm giống javabuilder quá: không chữ nhấn màu gạch chân trong tiêu đề, không nhãn HOT/NEW, không pill cấp độ trên ảnh bìa.
- Tránh "mùi AI": vạch màu trên đầu card, pill khắp nơi, dòng meta nối bằng dấu `·`, nhãn IN HOA trên mọi tiêu đề.
- Cấp độ hiện bằng `LevelMeter` (ba vạch), không bằng pill.
- Ảnh bìa: `TechCover` với logo công nghệ thật (Simple Icons, giữ màu thương hiệu), chọn theo tag/slug của bài.
- Chuyển động: một mô phỏng có chủ đích (trang chủ, trang Mô phỏng), không fade-up từng khối; tôn trọng `prefers-reduced-motion`.

## Khung app
- Sidebar 16rem, thu gọn được thành 4.5rem (lưu localStorage). Nhóm: (Hôm nay) · Học · Luyện · Của tôi; mục Quản trị chỉ hiện với OWNER/ADMIN/EDITOR.
- Điện thoại: menu trượt trái (500/350ms, lớp phủ `bg-black/15`), thanh dưới 4 mục + Thêm.
- Lưới card ở điện thoại thành hàng cuộn ngang có snap (vùng chứa quyết định bề rộng, card không tự đặt).

## Màn đã dựng
Trang chủ, Lộ trình (trục dọc có số), Bài viết, Thư viện (lọc trên URL), Sách tóm tắt, Ôn thẻ (Leitner), Phỏng vấn thử, Mô phỏng hệ thống (12 luồng), Về tác giả, Quản trị (người dùng, lời mời, đóng góp, cài đặt, nhật ký), Nhận lời mời. Còn giữ chỗ: Hôm nay (dashboard người đã đăng nhập), Tiến độ, Đã lưu, Dự án MiniWallet.
