# DESIGN.md — Sổ ôn Backend (apps/web)

Đọc trước khi dựng màn mới. Lời chủ dự án thắng mọi mặc định của skill (evon ui-ux, frontend-design).

## Brief
- **Sản phẩm:** nền tảng ôn phỏng vấn Java backend, công khai phần đọc, đăng nhập Google để lưu tiến độ và mở phần luyện (người dùng nói).
- **Cho ai:** người học backend từ Junior tới Senior, mở hằng ngày, chủ yếu đọc và luyện (đoán từ nội dung).
- **Việc chính:** đọc bài theo lộ trình; luyện câu hỏi phỏng vấn (đọc, ôn lại, phỏng vấn thử); chạy mô phỏng hệ thống; tự tay làm bài tập MiniWallet.
- **Khác biệt:** mô phỏng hệ thống chạy thật (request qua gateway, cache, DB, Kafka) và bài rút từ dự án thật của tác giả.

## Hướng thị giác: "bản vẽ kỹ thuật" (đổi 24/11/2026)
Chủ dự án: bản cũ "nặc mùi AI", "không tinh giản", muốn "góc cạnh", tham khảo kỷ luật của portfolio.khoipn.com (không chép).
- **Góc vuông ở mọi bậc.** `--radius-*` trong `@theme` đều 0; `rounded-full` chỉ cho chấm trạng thái và avatar người dùng.
- **Một mặt phẳng, kẻ tóc chia vùng.** Sidebar, header, nội dung cùng nền `--background`; ranh giới là `border-border` 1px. Không card nổi, không bóng trong trang (`--elevation-card: none`). Bóng chỉ cho lớp nổi: `shadow-popover`, `shadow-modal`.
- **Danh sách là dòng kẻ, không là card.** Lộ trình, thư viện, mục lục sách, dự án, kinh nghiệm: `border-y` + `divide-y`. Khối cần khung (mô phỏng, phiên ôn, form) là một khung kẻ tóc `border border-border bg-card`.
- **Khối code là cửa sổ** (chủ dự án chốt 24/11): thanh trên có ba chấm nhạt, tên ngôn ngữ viết hoa ngắn (JAVA, YAML, BASH…) hoặc tên file từ `title="…"`, nút Chép / Đã chép bên phải (`features/posts/server/code-window.ts`, `components/code-copy.tsx`). Mermaid không thành cửa sổ.
- **Khung hình:** sơ đồ, mô phỏng, code nằm trong khung kẻ tóc, nhãn nhỏ ở góc (`figure-frame`, `figure-label`, chữ mono chỉ ở đây và trong nhật ký).
- **Một chỗ táo bạo mỗi màn:** lộ trình là trace tám span vẽ lần lượt; Ôn lại (Phỏng vấn) là chồng câu năm hộp Leitner dựng lên; mô phỏng là gói tin chạy trên sơ đồ. Hôm nay không có màn trình diễn: chỉ ba việc (đổi 24/11/2026). Màn đăng nhập không có chỗ táo bạo (chủ dự án 25/11: sơ đồ "bấm nút thì chuyện gì xảy ra" thiếu chuyên nghiệp). Mọi chuyển động tắt khi `prefers-reduced-motion`.
- **Cấm (mùi AI):** vạch màu đầu card, pill khắp nơi, viền trái màu dày cho khối chú thích, nhãn IN HOA trên tiêu đề, chuỗi meta nối bằng `·`, card bo góc giống hệt nhau cùng một bóng mờ, gradient trang trí. Không chữ nhấn màu gạch chân trong tiêu đề, không nhãn HOT/NEW.

## Token
- **Màu nhấn:** navy `#1e40af` (tối `#60a5fa`). Chủ dự án không thích tím. Logo: ô vuông gradient `#1e3a8a → #2563eb`, chữ B ghép từ hai khối server.
- **Nền:** sáng `#fafbfc` / bề mặt `#ffffff` / chữ `#131a2b` / phụ `#576074` / kẻ `#e3e6ec`, đậm `#cdd2dc`. Tối `#0b0f19` / `#10151f` / `#e6eaf3` / `#9aa3b6`.
- **Tín hiệu mô phỏng:** `--signal-ok`, `--signal-warn`, `--signal-event`; nền nhật ký `--terminal`.
- **Font:** Inter (một họ), code JetBrains Mono.
- **Thang chữ (đổi 24/11/2026, chủ dự án: "chữ khó đọc, chữ to không đẹp"):** tên trang 28/36 w700 ở mọi khổ (kể cả tên bài, tên câu hỏi trên desktop; câu hỏi 24/32 ở điện thoại); hero, nếu có, không quá 40/48; H2 trong bài 24/32 w700; H3 18/28 w600; thân bài và đáp án 16/26 ở mọi khổ, màu chữ 85% (tương phản ≥ 7:1); cột đọc ~70ch (`max-w-[70ch]` ở khung trang, cột câu hỏi 44rem); chữ UI và mô tả 15; meta 13–14; menu 15. Code trong dòng 0.84em, không đậm, không ligature. Chữ menu không lớn hơn chữ nội dung.
- **Nút:** `h-10` mặc định, `h-11` lớn, `h-12` cho hành động chính của màn (Ôn N thẻ, Bắt đầu phỏng vấn). Outline: viền `border-strong`, rê chỉ đổi nền `item-hover`.
- **Dark mode:** có, mặc định sáng. Token ở `src/app/globals.css`; đổi brand ở `--primary` (`:root` và `.dark`) cùng `.brand-mark`.

## Nhãn
Bốn loại khối trong bài (một chỗ chữ: `prose.css`, `features/interview/strings.ts`, `src/lib/i18n.ts`). Chỉ `interview` thành câu luyện (mục Phỏng vấn); ba loại kia ở lại trong bài, không còn là loại thẻ ôn:
| Loại | Tiếng Việt | English |
| --- | --- | --- |
| tradeoff | Đánh đổi | Trade-off |
| pitfall | Lỗi dễ mắc | Common pitfall |
| interview | Phỏng vấn — junior (nhãn 13px xám, không ngoặc) | Interview — junior |
| til | Điều mới biết | Good to know |
Khối "Nhớ nhanh" (tóm tắt đầu bài) là nền nhạt, icon đánh dấu, không viền trái. Cấp độ hiện bằng `LevelMeter` (ba vạch), không bằng pill.
Đáp án câu phỏng vấn: đoạn in đậm đầu tiên là "Trả lời ngắn", hiện chữ thường (không đậm) trên nền nhạt với nhãn nhỏ phía trên; chi tiết bên dưới. Mục "Từ vựng tiếng Anh" / "Useful phrases for interviews" bị cắt khi render (`features/posts/server/vocab.ts`), không vào mục lục, không tính phút đọc; file Markdown giữ nguyên.

## Ảnh bìa
- `public/covers/<họ>.webp` và `<họ>-dark.webp`, 1200×600, ≤ 13 KB mỗi tấm, vẽ bằng `node scripts/build-covers.mjs` (logo Simple Icons CC0 + một sơ đồ nhỏ của khái niệm trên lưới bản vẽ; góc vuông).
- 24 họ: java, dsa, jvm, postgres, mysql, redis, kafka, rabbitmq, elasticsearch, kubernetes, docker, cicd, nginx, observability, security, spring, hibernate, mongodb, testing, git, linux, maven, system-design, senior.
- Chọn họ: `postCoverFamily(slug, tags, stageId)` trong `features/posts/tech-logos.ts` (từ khoá bài trước, rồi chặng). Thêm họ mới: thêm vào `families` của script và `CoverFamily`, chạy lại script.

## Khung app
- Sidebar 16rem cùng nền trang, kẻ phải; thu gọn được thành 4.5rem (lưu localStorage). **Sáu mục không nhãn nhóm** (đổi 24/11/2026): Hôm nay `/`, Lộ trình `/roadmap/`, Bài viết `/posts/` (tab Thư viện | Đọc theo chương = `/book/`), Phỏng vấn `/interview/` (tab Chủ đề | Ôn lại | Phỏng vấn thử), Mô phỏng `/architecture/`, Bài tập `/project/`. Sau đó nhóm Của tôi (Tiến độ, Đã lưu) và Quản trị (hiện khi người dùng có ít nhất một quyền quản trị, `ADMIN_PERMISSIONS` trong `features/admin/rbac.ts`; từng tab trong khu quản trị cũng theo quyền), nhãn nhóm chữ thường 13px; mục đang xem `bg-primary-light text-primary`. Không thêm mục menu mới cho một loại nội dung: thêm thành tab trong mục có sẵn.
- Header 56px, kẻ dưới. Điện thoại: menu trượt trái (500/350ms, lớp phủ `bg-black/15`), thanh dưới 4 mục (Hôm nay, Lộ trình, Bài viết, Phỏng vấn) + Thêm.
- Tab trong trang: `LinkTabs` (`src/components/link-tabs.tsx`), mỗi tab một URL, gạch chân 2px màu nhấn, chữ 15px.
- Cài như app: `src/app/manifest.ts` (standalone, navy), `public/favicon.ico`, `public/apple-touch-icon.png`.
- Đầu trang dùng chung: `PageHeader`, `PageBody` (`src/components/page-header.tsx`).

## Phương án đã chọn (wireframe: `$TMPDIR/evon-design/backend-redesign/wireframe.html?s=<màn>&v=<phương án>`)
| Màn | Phương án | Vì sao |
| --- | --- | --- |
| Khung app | A: sidebar trên nền trang, kẻ tóc; sáu mục (24/11) | đọc và luyện xen nhau: menu phải luôn thấy; ít mục để khỏi rối |
| Hôm nay | Ba dòng kẻ: đọc tiếp, câu cần ôn, bước bài tập (24/11) | chủ dự án: "cô đọng, không độn"; mô phỏng vẫn ở mục Mô phỏng |
| Bài viết | A: cột đọc 70ch, bìa trên tiêu đề, mục lục dính phải có vạch tiến độ | không thêm cột trái thứ hai; dưới xl mục lục gập ở đầu bài |
| Thư viện | A: tìm trước, dòng ngang có ảnh bìa nhỏ, 24 bài/trang (`?page=`) | 168 bài, so bằng tiêu đề, mô tả, thời gian, cấp độ; phân trang `‹ 1 2 3 4 5 … 7 ›`, dưới sm `‹ 2 / 7 ›` |
| Lộ trình | A: trace tổng quan rồi từng chặng | thấy cả đường đi trước khi mở bài |
| Sách (Đọc theo chương) | A: mục lục kiểu sách + Đọc tiếp, là tab thứ hai của Bài viết | sách đọc theo thứ tự |
| Chương sách | A: mục lục chương trái, trang tóm tắt phẳng | giữ vị trí đang đọc |
| Phỏng vấn | Chủ đề → Bộ (một bài) → Câu (URL riêng `/interview/<chủ đề>/<bài>/<câu>/`); trình đọc hai cột: danh sách câu trái (tìm, Tất cả / Chưa học, cấp độ, "3/11"), câu và đáp án phải | học theo javabuilder nhưng mỗi câu có link riêng, chữ 16/26, không badge |
| Ôn lại | C: năm hộp Leitner, tab trong Phỏng vấn; `/review/` chuyển về đây | lịch Leitner cũ giữ nguyên (khoá `interview-<slug>` trong `cards`) |
| Mô phỏng | Danh sách 12 luồng dễ → khó, mỗi dòng ba bước đầu đánh số; mỗi luồng một URL; số bước nằm trên mũi tên sơ đồ | số trong danh sách khớp số trên sơ đồ |
| Bài tập | Theo chặng MiniWallet, dòng kẻ, "n/m bước" bên phải; trang bài: nhiệm vụ, các bước để tick, kết quả phải thấy, thử phá, ba câu agent hỏi | tick lưu ở `labs[slug]` như bản cũ |
| Phỏng vấn thử | A: thiết lập là một câu | bắt đầu nhanh, đọc là hiểu buổi phỏng vấn |
| Mô phỏng | B: kiểu debugger | chữ của bước nằm cạnh gói đang chạy |
| Về tác giả | A: cột danh tính dính trái | CV, GitHub luôn trong tầm tay |
| Đăng nhập / Đăng ký | B: form một cột bên phải, từ lg thêm dải thương hiệu tĩnh bên trái (đổi 25/11) | chủ dự án thấy sơ đồ + giải thích kỹ thuật thiếu chuyên nghiệp; Google lên đầu, rồi "hoặc", rồi email + mật khẩu |
| Quản trị | A: tab gạch dưới + bảng phẳng | bảng cần bề ngang |

## Màn xác thực (theo evon `layouts/form.md`)
- Khung chung `features/auth/auth-screen.tsx` cho /login, /signup, /forgot-password, /reset-password, /invite: form một cột `max-w-[26rem]`, không viền; dưới lg logo nằm trên tiêu đề. Từ lg thêm dải trái `bg-card` kẻ phải: logo + tên site, một câu giá trị, ba lợi ích có dấu tích, © ở đáy. Không sơ đồ, không số liệu, không chuyển động, không giải thích kỹ thuật.
- Thứ tự: thông báo (bị khoá / lỗi Google) → nút Google → "hoặc" → email, mật khẩu → nút chính → dòng chuyển màn ("Chưa có tài khoản? Tạo tài khoản") → một dòng nhỏ về dữ liệu. Ô và nút `h-12`, nhãn trên ô, placeholder hướng dẫn. Chưa có trang điều khoản / quyền riêng tư nên dòng nhỏ không dẫn link.
- Gợi ý và câu lỗi nằm dưới ô (lỗi thay gợi ý); lỗi chung là khối nền đỏ nhạt trên form; "Quên mật khẩu?" ở hàng nhãn, đứng sau ô trong DOM.
- Có nút mắt hiện mật khẩu; không ô nhập lại, không "ghi nhớ đăng nhập" (cần backend đổi thời hạn phiên).
- Luồng: /login → /forgot-password (202 trung tính) → thư → /reset-password/?token= (204 xong, 410 xin liên kết mới); /signup → 202 "kiểm tra hộp thư" → thư → /?login=verified (băng xanh ở trang chủ).

## Màn đã dựng
Trang chủ, Lộ trình, Bài viết, Thư viện (lọc trên URL), Sách tóm tắt + chương, Ôn thẻ (Leitner), Phỏng vấn thử, Mô phỏng hệ thống (12 luồng), Về tác giả, Đăng nhập / Đăng ký / Quên và đặt lại mật khẩu, Quản trị (người dùng, lời mời, đóng góp, vai trò, bản tin, cài đặt, nhật ký), Nhận lời mời, Hủy nhận email (/unsubscribe). Còn giữ chỗ (dùng `ComingSoon`): Dự án MiniWallet, Tiến độ, Đã lưu.

## Email
- Spring Boot dựng mọi thư từ một layout (`apps/api/src/main/resources/templates/mail/`): bảng 600px, CSS inline, logo PNG `public/email/logo@2x.png`, một nút navy góc vuông (ô bảng, không VML), link dự phòng, chân thư nói vì sao nhận thư. Có `color-scheme` + `prefers-color-scheme` cho Apple Mail/Outlook.com; Gmail tự đảo màu.
- Ảnh trong thư là PNG/JPEG ở `public/email/` (`node scripts/build-email-assets.mjs`): email không hiện SVG, Outlook cho Windows không hiện WebP. Không dùng ảnh chứa chữ.
- Ô "Nhận email khi có bài mới" luôn bỏ trống mặc định (đăng ký, nhận lời mời, /me).
