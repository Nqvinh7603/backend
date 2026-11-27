# DESIGN.md — SteelReed (apps/web)

Đọc trước khi dựng màn mới. Lời chủ dự án thắng mọi mặc định của skill (evon ui-ux, frontend-design).

## Brief
- **Sản phẩm:** nền tảng ôn phỏng vấn Java backend, công khai phần đọc, đăng nhập Google để lưu tiến độ và mở phần luyện (người dùng nói).
- **Cho ai:** lập trình viên Java chuẩn bị phỏng vấn backend, mở hằng ngày, chủ yếu đọc và luyện (đoán từ nội dung).
- **Việc chính:** đọc bài theo lộ trình; luyện câu hỏi phỏng vấn (đọc, ôn lại, phỏng vấn thử); chạy mô phỏng hệ thống; tự tay làm bài tập MiniWallet.
- **Khác biệt:** mô phỏng hệ thống chạy thật (request qua gateway, cache, DB, Kafka) và bài rút từ dự án thật của tác giả.

## Brand: SteelReed (chủ dự án chốt 26/11/2026)
- **Tên:** SteelReed (vi và en như nhau; trước là "Sổ ôn Backend" / "Backend Notebook"). Nghĩa: steel = nền vững; reed ≈ read, cọng sậy uốn mà không gãy. Tên miền https://steelreed.com.
- **Tagline:** EN "Read your way to a steel-solid backend." / VI "Đọc đến đâu, chắc đến đó." Hiện ở dải trái màn đăng nhập, mô tả manifest và mô tả mặc định (meta, og) (`web.tagline` trong `lib/i18n.ts`).
- **Thông điệp chính** (chủ dự án chốt 26/11/2026, tên trang + câu dẫn của Hôm nay, `features/home/strings.ts`): VI "Hiểu tận gốc Java backend. Trả lời phỏng vấn tự tin." / EN "Understand Java backend at the root. Answer interviews with confidence."; câu dẫn mang số câu phỏng vấn đếm lúc build. Không dùng sáo ngữ "từ Junior tới Senior" trong tiêu đề, câu dẫn, mô tả (cấp độ vẫn là bộ lọc, nhãn trong tính năng).
- **Thương hiệu trước, tác giả kín đáo:** không khối tác giả ở sidebar; link "Giới thiệu / About" ở chân trang cạnh Điều khoản, Quyền riêng tư; © 2026 SteelReed. Liên hệ: contact@steelreed.com (`profile.links.email`).
- **Logo "Channel S":** hai thanh thép uốn ghép thành chữ S vuông, khe cắt ở thanh giữa là mối hàn. Lưới 24, vẽ trong 4–20, không nét nào mảnh hơn 2 đơn vị (rõ ở 16px), một màu `currentColor`. Một nguồn path: `LOGO_PATHS` trong `features/brand/logo.tsx`; script chép lại đúng path đó.
- **Ô logo:** vuông, nền navy phẳng `#1e40af` (tối `#2563eb`), dấu trắng; không gradient, không bóng (`.brand-mark`).
- **Tài sản tĩnh** (`scripts/build-brand-assets.mjs`): `favicon.svg` (ô bo 6/32), `favicon.ico` (16/32/48), `apple-touch-icon.png`, `icons/icon-192|512.png`, `icons/maskable-512.png` (dấu trong vùng an toàn 80%), `email/logo@2x.png`, `brand/steelreed-lockup(-dark).svg` (chữ "SteelReed" Inter 800 đã đổi thành nét). Trong app tên là chữ Inter thật; ở ảnh tĩnh (bìa, icon) chữ đã đổi thành nét. Email giữ tên là chữ HTML (ảnh bị chặn mặc định ở nhiều ứng dụng thư).
- **Bìa bài:** góc dưới trái là ô trắng 28px + dấu màu chặng + "SteelReed" Inter 800 (`build-post-covers.mjs`).

## Hướng thị giác: "bản vẽ kỹ thuật" (đổi 24/11/2026)
Chủ dự án: bản cũ "nặc mùi AI", "không tinh giản", muốn "góc cạnh", tham khảo kỷ luật của portfolio.khoipn.com (không chép).
- **Góc vuông ở mọi bậc.** `--radius-*` trong `@theme` đều 0; `rounded-full` chỉ cho chấm trạng thái và avatar người dùng.
- **Một mặt phẳng, kẻ tóc chia vùng.** Sidebar, header, nội dung cùng nền `--background`; ranh giới là `border-border` 1px. Không card nổi, không bóng trong trang (`--elevation-card: none`). Bóng chỉ cho lớp nổi: `shadow-popover`, `shadow-modal`.
- **Danh sách là dòng kẻ, không là card** — trừ lưới bài viết (Thư viện, Bài mới ở Hôm nay): card khung kẻ tóc, bìa lớn, không bóng (đổi 25/11/2026). Lộ trình, mục lục sách, dự án, kinh nghiệm: `border-y` + `divide-y`. Khối cần khung (mô phỏng, phiên ôn, form) là một khung kẻ tóc `border border-border bg-card`.
- **Khối code là cửa sổ** (chủ dự án chốt 24/11): thanh trên có ba chấm nhạt, tên ngôn ngữ viết hoa ngắn (JAVA, YAML, BASH…) hoặc tên file từ `title="…"`, nút Chép / Đã chép bên phải (`features/posts/server/code-window.ts`, `components/code-copy.tsx`). Mermaid không thành cửa sổ.
- **Khung hình:** sơ đồ, mô phỏng, code nằm trong khung kẻ tóc, nhãn nhỏ ở góc (`figure-frame`, `figure-label`, chữ mono chỉ ở đây và trong nhật ký).
- **Sơ đồ Mermaid vẽ sẵn** (đổi 26/11/2026: trên Brave chữ tràn khỏi ô khi Mermaid đo font ở trình duyệt): `scripts/build-diagrams.mjs` vẽ mọi khối ```mermaid thành `public/diagrams/<khoá>.svg` (Chromium không giao diện, Inter, nhãn `<text>` SVG thuần, `look: classic`, nhãn dài xuống dòng ở 200px), `markdown.ts` chèn thẳng SVG vào `<figure class="diagram">`. Màu là biến `--dg-*` (nền tối đổi trong `prose.css`). Thêm hay sửa sơ đồ thì chạy script và commit SVG; script báo nhãn nào rộng hơn ô chứa nó. Trình duyệt không tải Mermaid.
- **Một chỗ táo bạo mỗi màn:** lộ trình là đường ray tám ô vuông màu chặng (đổi 25/11/2026); Ôn lại (Phỏng vấn) là chồng câu năm hộp Leitner dựng lên; mô phỏng là gói tin chạy trên sơ đồ. Hôm nay không có màn trình diễn: chỉ ba việc (đổi 24/11/2026). Màn đăng nhập không có chỗ táo bạo (chủ dự án 25/11: sơ đồ "bấm nút thì chuyện gì xảy ra" thiếu chuyên nghiệp). Mọi chuyển động tắt khi `prefers-reduced-motion`.
- **Cấm (mùi AI):** vạch màu đầu card, pill khắp nơi, viền trái màu dày cho khối chú thích, chuỗi meta nối bằng `·`, card bo góc giống hệt nhau cùng một bóng mờ, gradient trang trí. Không chữ nhấn màu gạch chân trong tiêu đề, không nhãn HOT/NEW.

## Token
- **Màu nhấn:** navy `#1e40af` (tối `#60a5fa`). Chủ dự án không thích tím.
- **Amber brand (`--brand-accent`, bảng màu Forged 26/11/2026):** `#b45309` (5.0:1 trên card trắng) / tối `#f59e0b`, class `text-brand-accent`. Dùng hiếm: số chuỗi ngày ở Tiến độ. Không cho link, chữ thân, nút. Trùng giá trị với `--warning` nên đừng đặt cạnh cảnh báo.
- **Nền trung tính:** giữ bộ hiện tại (bảng Forged gần như trùng; không đổi để khỏi đụng đợt soát chữ chạy song song).
- **Nền:** sáng `#fafbfc` / bề mặt `#ffffff` / chữ `#0f172a` (đủ đậm, không làm mờ) / phụ `#606d82` (slate-500 sẫm thêm chút để ≥ 4.5:1 cả trên `--muted`) / kẻ `#e3e6ec`, đậm `#cdd2dc`. Tối `#0b0f19` / `#10151f` / `#e6eaf3` / `#94a3b8` (≥ 6.6:1).
- **Tín hiệu mô phỏng:** `--signal-ok`, `--signal-warn`, `--signal-event`; nền nhật ký `--terminal`.
- **Font:** Inter (một họ), code JetBrains Mono.
- **Thang chữ riêng của SteelReed (chủ dự án chốt 26/11/2026 sau đợt soát chữ: thang của riêng SteelReed, không chép kiểu site khác):** Inter một họ, không font thứ hai. Bậc cỡ 12 · 14 · 16 · 18 · 24 · 30 · 40 (nhịp ~1.25), **bốn weight**: 400 thân, 500 nhãn/tag và mục đang chọn, 600 nút, tên thẻ, tiêu đề khối, 700 tiêu đề trang và số. Không 800/900, **không chữ IN HOA** cho nhãn (dấu tiếng Việt chồng trên chữ hoa 11px khó đọc), không chữ dưới 12px. Bốn mức mực: 100% tiêu đề, 85% thân bài và đáp án (`prose.css`), 72% menu và dòng danh sách (`text-nav-foreground` = `color-mix(fg 72%, bg)`, #515765 7.0:1 / tối #a9adb6 8.5:1), `text-muted-foreground` cho meta. Token ở `@theme` (`globals.css`, `--text-*`, mang sẵn line-height/weight/letter-spacing), khai trong `cn` (`src/lib/utils.ts`, `TEXT_SIZES`) để không bị gộp nhầm với màu:
  | Class | Cỡ / dòng, độ đậm | Dùng cho |
  | --- | --- | --- |
  | `text-display` | 40/48 700, -0.02em | hero trang hub từ lg: Bài viết (Thư viện, Đọc theo chương), Phỏng vấn (`PageHeader isHub`); phần cuối tô màu nhấn khi có (`accent`) |
  | `text-title` | 30/38 700, -0.015em | tên trang, tên bài, chương, bài tập, chủ đề, câu hỏi từ sm (trang làm việc: Hôm nay, Lộ trình, Tiến độ, Từ vựng, pháp lý, Giới thiệu không lên display); số kết quả phiên ôn |
  | `text-title-sm` | 26/34 700, -0.01em | các tên trang trên ở điện thoại: `text-title-sm sm:text-title` |
  | `text-heading` | 24/32 700, -0.01em | tiêu đề mục trong trang (Dự án, Kinh nghiệm, Cộng đồng, kết thúc phiên) |
  | `text-stat` | 24/32 700 | số lớn trên thẻ, kèm `tabular-nums` |
  | `text-subhead` | 18/28 600 | tiêu đề khối: Bài mới, tên chặng, chữ cái từ vựng, mục đáp án (Giải thích sâu, Mẹo trả lời); thêm `font-bold` khi là số |
  | `text-lead` | 16/26 | câu mô tả dưới tên trang, đoạn 16px, chữ nút lớn và ô nhập ở điện thoại |
  | `text-item` | 16/24 600 | tên thẻ, tên dòng trong danh sách |
  | `text-desc` | 14/22 | mô tả thẻ (cả card bài viết, kẹp 2 dòng), đoạn 14px |
  | `text-nav` + `text-nav-foreground` | 14/20 400 | mục sidebar, dòng danh sách câu; đang xem 500 (`text-sidebar-accent-foreground` ở sidebar, `text-foreground` + nền + vạch trái 2px ở danh sách câu) |
  | `text-ui` | 14/20 | nút (600), tab (500, đang xem 600), ô nhập, bộ lọc, "Hiển thị x / y" |
  | `text-meta` | 12/16 (400–500) | ngày, phút đọc, số đếm |
  | `text-tag` | 12/16 500 | tag, chip cấp độ, chặng trên card |
  | `text-label` + `text-muted-foreground` | 12/16 600, chữ thường | nhãn nhóm sidebar (Của tôi), nhóm trong danh sách ("Junior" trái, số câu phải `tabular-nums`, không nối `·`), đầu cột bảng, Mục lục, nhãn hàng ở Hôm nay |
  | `text-caption` + `text-muted-foreground` | 12/16 500, chữ thường | chú thích dưới số (câu hỏi, bài viết) |
  **Không viết cỡ px tay** (`text-[14px]`): ESLint `steelreed/no-arbitrary-text-size` (`eslint.config.mjs`, chạy trong `npm run lint`) chặn mọi `text-[Npx]` trong `src`. Cỡ lẻ thật sự cần thì ghi lý do: `// eslint-disable-next-line steelreed/no-arbitrary-text-size -- <lý do>` (hiện có: nhãn "Trả lời ngắn" 13/20 trong `answer-html.tsx`, cùng cỡ nhãn trong `prose.css`). Đổi thang thì sửa `globals.css`, `TEXT_SIZES` và `utils.test.ts` (test kiểm token khớp `TEXT_SIZES`, chỉ weight 400–700, cỡ ≥ 12px).
  Link chữ đứng riêng (chân trang, "Mở thư viện", "Mọi câu về …") cao ≥ 24px (`inline-flex min-h-6 items-center`), không đổi cỡ chữ.
  Nút: 14/20 600 (lớn 16). Link hành động ("Xem chi tiết", "Mở thư viện"): 600 màu nhấn. Thân bài và đáp án giữ 16/26, màu chữ 85% (`prose.css`); H2 trong bài 24/32 700, H3 18/28 700; tên ngôn ngữ trên cửa sổ code (`.code-lang`) 12px; tên câu hỏi theo `text-title-sm sm:text-title`. Ô nhập 16px ở điện thoại (tránh iOS phóng to), 14 từ md. Code trong dòng 0.84em, không đậm, không ligature.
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
Đáp án câu phỏng vấn: ba mục H2 trong file câu hỏi (Trả lời ngắn / Giải thích sâu / Mẹo trả lời — Short answer / Deep dive / Tips & follow-ups). Trả lời ngắn trên nền nhạt với nhãn nhỏ; giải thích sâu bên dưới; mẹo trả lời trong khung kẻ tóc có icon bóng đèn. Cuối mỗi bài có khối "Ôn câu hỏi phỏng vấn về chủ đề này" (câu có `posts:` chứa slug bài). Mục "Từ vựng tiếng Anh" / "Useful phrases for interviews" bị cắt khi render (`features/posts/server/vocab.ts`), không vào mục lục, không tính phút đọc; file Markdown giữ nguyên và là nguồn của mục Từ vựng.

## Ảnh bìa (đổi 25/11/2026: chủ dự án thấy site "ít hình ảnh", muốn bìa riêng từng bài)
- **Mỗi bài một bìa**, vi và en riêng: `public/covers/posts/<lang>/<slug>.svg` (1200×630, chữ đã đổi thành nét bằng Inter nên giống nhau mọi máy) và `public/covers/og/<lang>/<slug>.png` cho og:image. Bìa chặng: `public/covers/stages/<lang>/<id>.svg`. CI (job web, cả PR lẫn main) chạy `node scripts/build-post-covers.mjs` trước test và `next build`, nên bài mới không cần commit bìa; chạy tay khi muốn xem bìa ở máy hay commit bìa cho gọn diff. Test `covers-present.test.ts` (chạy sau bước vẽ) báo bài thiếu bìa.
- **Bố cục:** nền màu chặng (đậm, chữ trắng ≥ 4.5:1) + lưới chấm + hoạ tiết nét mảnh của chặng; trái là tên chặng, chữ lớn 2–3 dòng ngắt cân, dòng phụ; phải là ô vuông trắng có bóng cứng lệch 14px chứa logo công nghệ (Simple Icons) hoặc hình nét Lucide; góc dưới trái là tên site. Card cắt bìa về 16:9 nên mọi thứ nằm trong x 72…1128.
- **Chữ trên bìa:** tiêu đề "Đầu: phần sau". Đầu dùng chung cho ≥ 2 bài ("Java cơ bản", "ORM và JPA") thành dòng nhỏ phía trên, phần sau là chữ lớn; đầu riêng thì là chữ lớn, phần sau thành dòng phụ. Quá dài thì bỏ bớt mệnh đề cuối (`features/posts/covers.ts`).
- **Màu chặng** (`STAGE_THEMES`): Java cơ bản cam `#c2410c`, CTDL teal `#0f766e`, Java nâng cao đỏ `#b91c1c`, Database xanh biển `#0369a1`, Spring xanh lá `#3f6212`, Production than `#1f2937`, System design navy `#1e3a8a`, Senior hồng sẫm `#9d174d`; ngoài lộ trình `#334155`. Cùng màu ở ô vuông nhỏ của nhãn chặng trên card.
- **Biểu tượng:** dò từ khoá trong slug trước, rồi trong tag (`KEYWORD_ICONS`), không khớp thì theo chặng. Ghi đè bằng frontmatter `coverIcon: "kafka"` (slug Simple Icons) hoặc `coverIcon: "lucide:plane"`.
- **Ảnh tự làm:** đặt `public/covers/<slug>.(webp|png|jpg)` rồi chạy script: card dùng ảnh đó (`cover-overrides.json`), og:image là ảnh đó cắt 1200×630.
- Bìa theo họ cũ (`public/covers/families/`, `scripts/build-covers.mjs`) chỉ còn cho ảnh trong email bản tin.

## Khung app
- Sidebar 16rem cùng nền trang, kẻ phải; thu gọn được thành 4.5rem (lưu localStorage). **Bảy mục không nhãn nhóm** (đổi 24/11/2026, thêm Từ vựng 26/11): Hôm nay `/`, Lộ trình `/roadmap/`, Bài viết `/posts/` (tab Thư viện | Đọc theo chương = `/book/`), Phỏng vấn `/interview/` (tab Chủ đề | Ôn lại | Phỏng vấn thử), Mô phỏng `/architecture/`, Bài tập `/project/`, Từ vựng `/vocab/` (tab Thuật ngữ | Câu mẫu | Ôn tập, icon `Languages`). Sau đó nhóm Của tôi (Tiến độ, Đã lưu) và Quản trị (hiện khi người dùng có ít nhất một quyền quản trị, `ADMIN_PERMISSIONS` trong `features/admin/rbac.ts`; từng tab trong khu quản trị cũng theo quyền), nhãn nhóm `text-label` chữ thường (12/16 600 xám); mục `text-nav` 14/20 400 màu `text-nav-foreground` (72%, để menu lùi sau nội dung), mục đang xem `bg-primary-light text-sidebar-accent-foreground` 500 (sáng = `--primary`, tối #93c5fd để đạt 7:1). Không thêm mục menu mới cho một loại nội dung: thêm thành tab trong mục có sẵn. Ngoại lệ duy nhất là Từ vựng (chủ dự án yêu cầu mục riêng, 26/11/2026).
- Header 56px, kẻ dưới. Điện thoại: menu trượt trái (500/350ms, lớp phủ `bg-black/15`), thanh dưới 4 mục (Hôm nay, Lộ trình, Bài viết, Phỏng vấn) + Thêm (mở menu trượt: Mô phỏng, Bài tập, Từ vựng, Của tôi…).
- Tab trong trang: `LinkTabs` (`src/components/link-tabs.tsx`), mỗi tab một URL, gạch chân 2px màu nhấn, chữ 14px 500 (đang xem 600).
- Cài như app: `src/app/manifest.ts` (standalone, navy), `public/favicon.ico`, `public/apple-touch-icon.png`.
- Đầu trang dùng chung: `PageHeader`, `PageBody` (`src/components/page-header.tsx`).

## Phương án đã chọn (wireframe: `$TMPDIR/evon-design/backend-redesign/wireframe.html?s=<màn>&v=<phương án>`)
| Màn | Phương án | Vì sao |
| --- | --- | --- |
| Khung app | A: sidebar trên nền trang, kẻ tóc; sáu mục (24/11) | đọc và luyện xen nhau: menu phải luôn thấy; ít mục để khỏi rối |
| Hôm nay | Ba dòng kẻ: đọc tiếp, câu cần ôn, bước bài tập (24/11) | chủ dự án: "cô đọng, không độn"; mô phỏng vẫn ở mục Mô phỏng |
| Bài viết | A: cột đọc 70ch, bìa lớn 40:21 trên tiêu đề, cột phải dính (xl): mục lục có vạch tiến độ rồi "Bài liên quan" (4 bài, ảnh nhỏ; điểm = tag chung, cùng chặng, cùng khu vực) | không thêm cột trái thứ hai; dưới xl mục lục gập ở đầu bài, bài liên quan ở cuối bài |
| Thư viện | Đổi 25/11: đầu trang có chồng ba bìa mới nhất và ba con số (bài, chủ đề, giờ đọc), thanh lọc gọn trong một khung, lưới card 3/2/1 cột (bìa 16:9, chặng, tiêu đề 2 dòng, mô tả 2 dòng, tối đa 3 tag, phút đọc + cấp độ), 24 bài/trang (`?page=`) | chủ dự án: bản dòng ngang "không xịn xò, ít hình ảnh"; phân trang `‹ 1 2 3 4 5 … 7 ›`, dưới sm `‹ 2 / 7 ›` |
| Lộ trình | Đổi 25/11: một dòng tiến độ (Đã đọc n/m bài, vạch chia tám đoạn theo số bài mỗi chặng) + nút chính "Học tiếp: <bài chưa đọc đầu tiên>"; dưới là tám chặng xếp dọc trên đường ray (ô vuông màu chặng mang số, dấu tích khi xong), mỗi chặng: tên, mục tiêu, cấp độ, vạch n/m bài, trạng thái. Chỉ chặng đang học mở sẵn (hoặc chặng trong #id); mở ra là bài theo chủ đề, dòng gọn (ô tích, bìa nhỏ, tên, phút) rồi dòng "Bài tập của chặng" (bài tập MiniWallet nằm trong bài của chặng, `features/roadmap/exercises.ts`; chặng không có bài tập thì không hiện) và link chủ đề Phỏng vấn để luyện (`features/roadmap/interview-topics.ts`) | chủ dự án: bản cũ rối (trace + tám bìa lớn + nút "Xem n bài", không có tiến độ); trang phải trả lời đang ở đâu, học gì tiếp |
| Sách (Đọc theo chương) | A: mục lục kiểu sách + Đọc tiếp, là tab thứ hai của Bài viết | sách đọc theo thứ tự |
| Chương sách | A: mục lục chương trái, trang tóm tắt phẳng | giữ vị trí đang đọc |
| Phỏng vấn | Bộ câu hỏi riêng (`src/content/interview/<vi|en>/<chủ đề>/<slug>.md`, không rút từ bài, đổi 25/11/2026). Chủ đề → Câu (`/interview/<chủ đề>/<slug>/`). Trang chủ đề Phỏng vấn: hero (nhãn nhỏ, "Ôn tập **Phỏng vấn**", dải số câu · chủ đề · cấp độ, ô tìm) rồi lưới thẻ 3/2/1 cột (icon trong ô vuông, số câu màu nhấn + chú thích "câu hỏi", tên, mô tả 2 dòng, Junior/Middle/Senior kèm số, thanh đã học, Xem chi tiết →). Trang chủ đề: khung đầu (icon, mô tả, số câu theo cấp) + danh sách lọc Tất cả / cấp độ / Chưa học. Trang câu hỏi là trình đọc Focus (A, chốt 27/11, `features/interview/focus-reader.tsx`): một cột đọc giữa 45rem ở mọi khổ; thanh trên dính dưới header ("← chủ đề" · "Câu N / M" + vạch đã học/tổng · "Danh sách câu" phím `/` · câu trước/sau); đầu câu: meta (cấp, phút đọc) → H1 → hàng nút ghost Lưu · Chia sẻ · Bình luận N; ba mục đáp án là H2 24/32, tiêu đề con H3 18/28 600; thanh dưới dính ("← Câu trước" · "Đánh dấu đã học" nút chính → "Đã học ✓" · "Câu sau →"), phím ←/→; ở điện thoại thanh tab đáy của app ẩn trên trang này. Danh sách câu trong ngăn kéo trái 420px (điện thoại toàn màn), từ sm mỗi câu một dòng (cắt …, `title` xem đủ), câu đang xem 2 dòng, câu chưa học không dấu (✓ đã học, ● đang xem, ổ khoá câu pro). Trang khoá Pro dùng cùng khung, bảng mời Pro thay đáp án, không có nút đã học | chủ dự án chốt 25/11: chia theo chủ đề cho dễ học; thẻ có viền và chip cấp độ là ngoại lệ có chủ ý cho riêng màn này |
| Ôn lại | C: năm hộp Leitner, tab trong Phỏng vấn; `/review/` chuyển về đây | khoá câu hỏi trong `cards`/`interview`/`saved` là `kb-<slug>` (chung hai ngôn ngữ); khoá cũ `interview-<slug tiêu đề>` được chuyển lúc đọc theo `features/progress/legacy-question-map.json` (`features/progress/migrate.ts`) |
| Mô phỏng | Danh sách 12 luồng dễ → khó, mỗi dòng ba bước đầu đánh số; mỗi luồng một URL; số bước nằm trên mũi tên sơ đồ | số trong danh sách khớp số trên sơ đồ |
| Bài tập | Theo chặng MiniWallet, dòng kẻ, "n/m bước" bên phải; trang bài: nhiệm vụ, các bước để tick, kết quả phải thấy, thử phá, ba câu agent hỏi | tick lưu ở `labs[slug]` như bản cũ |
| Bài tập chạy được (26/11) | Dưới các bước: khối "Viết code và chạy": đề (Markdown gọn từ API), lưới ví dụ Đầu vào / Kết quả đúng, editor là một cửa sổ code (ba chấm, `Main.java`, Về code mẫu) dùng CodeMirror 6 (`features/coderun`, tải lười), thanh dưới có Chạy ví dụ (outline) và Nộp bài (chính), Ctrl/⌘+Enter; đang chờ là vạch trượt mảnh + một dòng chữ; kết quả là danh sách kẻ (dấu tích / dấu x, Ví dụ n / Test ẩn n, nhãn kết quả, ms, MB), ví dụ sai mở sẵn ba cột Đầu vào / Kết quả đúng / Bạn in ra; lỗi biên dịch là danh sách "Dòng n: …" bấm để nhảy tới dòng, gạch sóng đỏ trong editor | code lưu ở `code[slug]`, bài đúng ở `solved[slug]` (kho tiến độ); test ẩn chỉ hiện kết quả |
| Phỏng vấn thử | A: thiết lập là một câu | bắt đầu nhanh, đọc là hiểu buổi phỏng vấn |
| Mô phỏng | B: kiểu debugger | chữ của bước nằm cạnh gói đang chạy |
| Giới thiệu | Đổi 26/11/2026: một cột 52rem nói về SteelReed (là gì, cho ai, năm bước học, khác ở đâu, miễn phí), cuối trang "Người xây dựng" (ảnh nhỏ, tên, vai trò, kinh nghiệm, link CV/GitHub) rồi Nguồn tham khảo | chủ dự án: thương hiệu trước, tác giả kín đáo |
| Đăng nhập / Đăng ký | B: form một cột bên phải, từ lg thêm dải thương hiệu tĩnh bên trái (đổi 25/11) | chủ dự án thấy sơ đồ + giải thích kỹ thuật thiếu chuyên nghiệp; Google lên đầu, rồi "hoặc", rồi email + mật khẩu |
| Quản trị | Đổi 27/11/2026 (chủ dự án: "khó dùng, chia nhỏ menu ra"): mỗi mục một URL (`/admin/users/`, `/admin/pro/orders/`…, `features/admin/sections.ts`; link cũ `?tab=` chuyển hướng ở proxy). Từ xl có menu mục 14rem bên trái (nhóm nhãn `text-label`: Tổng quan · Người dùng · Pro & thanh toán · Nội dung · Bản tin · Hệ thống; mục/nhóm không có quyền thì ẩn), dưới xl là ô chọn mục cao 44px. Ô số vuông màu nhấn (không pill) cho việc đang chờ, từ `GET /api/admin/summary` (server nhớ 30 s). Tổng quan: thẻ việc cần làm dẫn tới mục với bộ lọc mở sẵn, ba con số chính, sáu thao tác gần đây. Trang mục: tên + một câu mô tả, thanh lọc ngay dưới; bảng nắn để vừa ~860px (ngày/giờ hai dòng, gộp cột) | bảng cần bề ngang; menu trái để thấy mọi mục và việc chờ |
| Quản trị · Nội dung | Đổi 26/11: thanh lọc (tìm, loại, chặng/chủ đề, trạng thái, ngôn ngữ, sắp xếp), thanh hành động hàng loạt hiện khi có dòng được chọn (Đăng, Ẩn, Chỉ thành viên, Nổi bật, Bỏ nổi bật, Về Markdown), bảng phẳng 50 dòng / trang (keyset: Trang trước / Trang sau), trạng thái là chấm + chữ (hẹn giờ ghi giờ, "theo Markdown" khi chưa chỉnh, "EN: Ẩn" khi một ngôn ngữ khác), sao cam cho bài nổi bật; nút Sửa mở hộp thoại (trạng thái chung, nổi bật, giờ đăng, riêng từng ngôn ngữ). Trang bài / câu hỏi đang ẩn hay chỉ cho thành viên có băng vàng "Bản xem trước" cho người quản lý nội dung | trạng thái nằm ở Postgres (V10), nội dung vẫn là Markdown; cách chạy: `features/content/status.ts` |
| Từ vựng | Đầu trang gọn (tên, một câu, số thuật ngữ và câu mẫu) + ba tab URL: Thuật ngữ `/vocab/` (ô tìm + chọn chặng, dòng kẻ nhóm A–Z, từ lg có dải chữ cái dính để nhảy; mỗi dòng: thuật ngữ đậm + phiên âm bên trái, nghĩa bên phải, tối đa hai câu ví dụ chữ nhạt, "Từ bài: …"), Câu mẫu `/vocab/phrases/` (câu nói nguyên văn nhóm theo chặng, ô vuông màu chặng ở tiêu đề nhóm), Ôn tập `/vocab/practice/` (thẻ Leitner: thuật ngữ → Xem nghĩa → Chưa nhớ / Nhớ, khoá `vocab-<term>` trong `cards`) | rút từ mục từ vựng cuối bài lúc build (`features/vocab/parse.ts`): bài vi là bảng thuật ngữ, bài en là danh sách câu mẫu; thuật ngữ trùng gộp theo slug. Cả bộ là JSON tĩnh `/vocab/data/` tải phía trình duyệt, trang chỉ nhận số đếm; công khai như bài viết |

## Màn xác thực (theo evon `layouts/form.md`)
- Khung chung `features/auth/auth-screen.tsx` cho /login, /signup, /forgot-password, /reset-password, /invite: form một cột `max-w-[26rem]`, không viền; dưới lg logo nằm trên tiêu đề. Từ lg thêm dải trái `bg-card` kẻ phải: logo + tên site, một câu giá trị, ba lợi ích có dấu tích, © ở đáy. Không sơ đồ, không số liệu, không chuyển động, không giải thích kỹ thuật.
- Thứ tự: thông báo (bị khoá / lỗi Google) → nút Google → "hoặc" → email, mật khẩu → nút chính → dòng chuyển màn ("Chưa có tài khoản? Tạo tài khoản") → một dòng nhỏ về dữ liệu kèm link Điều khoản và Quyền riêng tư (`LegalNote`, cùng câu ở /login và /signup). Ô và nút `h-12`, nhãn trên ô, placeholder hướng dẫn.
- Gợi ý và câu lỗi nằm dưới ô (lỗi thay gợi ý); lỗi chung là khối nền đỏ nhạt trên form; "Quên mật khẩu?" ở hàng nhãn, đứng sau ô trong DOM.
- Có nút mắt hiện mật khẩu; không ô nhập lại, không "ghi nhớ đăng nhập" (cần backend đổi thời hạn phiên).
- Luồng: /login → /forgot-password (202 trung tính) → thư → /reset-password/?token= (204 xong, 410 xin liên kết mới); /signup → 202 "kiểm tra hộp thư" → thư → /?login=verified (băng xanh ở trang chủ).

## Màn đã dựng
Trang chủ, Lộ trình, Bài viết, Thư viện (lọc trên URL), Sách tóm tắt + chương, Ôn thẻ (Leitner), Phỏng vấn thử, Mô phỏng hệ thống (12 luồng), Giới thiệu, Đăng nhập / Đăng ký / Quên và đặt lại mật khẩu, Quản trị (người dùng, lời mời, đóng góp, vai trò, nội dung, bản tin, cài đặt, nhật ký), Nhận lời mời, Hủy nhận email (/unsubscribe), Từ vựng (thuật ngữ, câu mẫu, ôn thẻ), Điều khoản sử dụng (/terms) và Quyền riêng tư (/privacy): công khai, dựng sẵn, nội dung ở `features/legal/content.ts` (viết theo đúng những gì code làm; đổi cookie, bảng hay thời hạn lưu thì sửa trang và ngày cập nhật), link ở chân trang. Còn giữ chỗ (dùng `ComingSoon`): Dự án MiniWallet, Tiến độ, Đã lưu.

## Cộng đồng (thêm 26/11/2026)
- **Bình luận** cuối bài viết và cuối câu hỏi phỏng vấn (`features/comments`): tiêu đề "N bình luận" kẻ trên, ô viết một khung kẻ tóc, danh sách là dòng kẻ (`divide-y`), trả lời một tầng lùi vào `pl-11` (không viền trái màu). Avatar tròn 32px, tên đậm 14px, giờ tương đối `text-meta`. Hành động (Trả lời, Sửa, Xoá, Báo cáo) là nút chữ nhỏ có icon, không pill. Luồng tải khi cuộn gần tới (trang vẫn tĩnh); số bình luận ở hàng nút đầu bài. Markdown tập con dựng thẳng thành React (`markdown.tsx`), chữ 14/22 (`.comment-body` trong `prose.css`); tiêu đề khung `text-heading`.
- **Hồ sơ công khai** `/u/<tên>` (mặc định riêng tư, bật ở /me): avatar 80px + tên `text-title`, bốn ô số trong lưới kẻ tóc (`text-stat` màu nhấn + nhãn `text-caption` chữ thường), tiêu đề khối `text-subhead`, dải 14 ô vuông hoạt động, tiến độ theo chặng là dòng kẻ có vạch mảnh. Ảnh chia sẻ là mẫu tĩnh `public/og/profile-<lang>.png`.
- **Bảng xếp hạng** `/leaderboard/` (mục trong nhóm Của tôi, không cần đăng nhập để xem): hai nhóm nút (Tuần này | Mọi lúc, Chuỗi ngày | Câu hỏi) trong một khung, bảng phẳng ba cột, hạng 1–3 màu nhấn, "Xem thêm" theo con trỏ.
- **Quản trị → Bình luận** (quyền `comments.moderate`): Bị báo cáo | Đang ẩn | Bị chặn, dòng kẻ, nút Giữ lại / Xoá / Chặn bình luận (tắt khi tác giả xếp hạng ngang hoặc trên mình).

## Email
- Spring Boot dựng mọi thư từ một layout (`apps/api/src/main/resources/templates/mail/`): bảng 600px, CSS inline, logo PNG `public/email/logo@2x.png`, một nút navy góc vuông (ô bảng, không VML), link dự phòng, chân thư nói vì sao nhận thư. Có `color-scheme` + `prefers-color-scheme` cho Apple Mail/Outlook.com; Gmail tự đảo màu.
- Ảnh trong thư là PNG/JPEG ở `public/email/` (`node scripts/build-email-assets.mjs`): email không hiện SVG, Outlook cho Windows không hiện WebP. Không dùng ảnh chứa chữ.
- Ô "Nhận email khi có bài mới" luôn bỏ trống mặc định (đăng ký, nhận lời mời, /me).

## SEO và tên miền (26/11/2026)
- **Một biến cho tên miền:** `SITE_URL` (mặc định `https://steelreed.com`), đọc trong `src/lib/seo.ts` lúc `next build`. Mọi URL tuyệt đối (canonical, hreflang, og:url, og:image, JSON-LD, sitemap, robots, link chia sẻ, tên miền trong trang Quyền riêng tư) dựng từ đây. Đổi tên miền = đặt `SITE_URL` lúc build rồi build lại (CI: workflow platform, hiện `https://steelreed.com`, biến repo `SITE_URL` ghi đè được; Docker: `--build-arg SITE_URL=…`); đổi lúc chạy không có tác dụng vì trang dựng sẵn.
- **Trang công khai** khai metadata bằng `pageMetadata()` (lib/seo.ts): title theo mẫu `%s · Tên site` (trang chủ dùng tiêu đề riêng), mô tả ≤ 160 ký tự, canonical, hreflang vi/en/x-default (x-default = bản tiếng Việt), og:locale + og:locale:alternate, ảnh 1200×630 PNG (bìa bài, hoặc `covers/og/<lang>/_site.png`), Twitter `summary_large_image`.
- **JSON-LD** (lib/structured-data.ts, in bằng `<JsonLd>`): TechArticle + BreadcrumbList ở bài, WebSite + SearchAction (`/posts/?q=`) ở trang chủ, Person ở Giới thiệu (tác giả bài vẫn là Person, nhà phát hành `publisher` của bài và WebSite là Organization "SteelReed" kèm logo `icons/icon-512.png`), DefinedTermSet ở Từ vựng.
- **Ai được lập chỉ mục:** `isIndexable()` trong `features/access/gate.ts` (bỏ mục cần đăng nhập, màn xác thực, `NOINDEX_PREFIXES`). Sitemap và robots.txt cùng đọc danh sách ở đó.
- **Sitemap dạng chỉ mục:** `/sitemap.xml` liệt kê `/sitemaps/<nguồn>-<lang>-<n>.xml`, mỗi file tối đa 5.000 URL. Nguồn (bài viết, từ vựng, phỏng vấn, phần học, trang tĩnh) ở `features/seo/server/sources.ts`, đọc từ dữ liệu; mục cần đăng nhập tự bị lọc, mở khoá là tự vào sitemap. Trang tĩnh mới dưới `app/[lang]` mà công khai phải có trong menu, LEGAL_PATHS hoặc tab Từ vựng, không thì `static-pages.test.ts` báo.

## Pro (26/11/2026)

- Truy cập theo từng câu, không theo cấp: frontmatter `access: free | pro` (tiêu chí ở `src/content/interview/README.md`), ghi đè ở tab Nội dung. Chữ mời / giá không bao giờ nhắc Junior / Mid / Senior: nói "câu hỏi chuyên sâu", "bí kíp".
- Câu pro với người chưa có Pro: trang khoá (tên câu, chủ đề, cấp, danh sách câu) + `ProLockPanel` thay chỗ đáp án: nhãn Pro màu nhấn có ổ khoá, tiêu đề 18/600, vì sao khoá, 4 quyền lợi (dấu ✓ xanh), nút chính "Mở khoá Pro" + giá thấp nhất (giá ưu đãi đậm, giá thường gạch, dòng "Ưu đãi ra mắt — còn N suất" màu nhấn), dải dưới nền muted với lối "Xin mở Pro miễn phí". Góc vuông, viền 1px như mọi thẻ.
- Danh sách câu: câu pro có ổ khoá 12px xám sau tiêu đề (cả với Pro, để biết câu nào tính vào hạn mức ngày).
- Đáp án câu pro (chỉ Pro / quản trị thấy): watermark chéo email + ngày, chữ xám ~16% độ đậm trên ô 340×190, không bắt chuột, giữ khi in; không bôi đen / chuột phải / chép, thử thì toast "Nội dung được bảo vệ" ở đáy giữa. Nút "Chép" của khối code vẫn chạy, thêm dòng nguồn `// SteelReed · <email>`. Câu free, bài viết, từ vựng: không có gì trong số này.
- Thanh toán `/me/pro`: hai thẻ gói chọn một (viền nhấn khi chọn), rồi khung QR (nền trắng cả ở giao diện tối để quét được) bên trái, bên phải ba dòng chép được: chủ tài khoản, số tiền, nội dung chuyển khoản (mono, đậm, giãn chữ); ba bước đánh số; "Tôi đã chuyển khoản" là nút chính.
- Hết hạn mức ngày: trang 429 nhỏ do proxy trả (cùng kiểu trang 404 / 503), nói giờ mở lại theo giờ Việt Nam.

## Độ chau chuốt (27/11/2026)
Mọi ô tìm, bộ lọc, tab, phân trang, form, nút đi qua `docs/polish-checklist.md` trước khi ra: debounce + URL state, khung chờ / rỗng / lỗi có Thử lại, nút có trạng thái chờ + toast, ⌘K, ngày số vi-VN / en-US. Bảng phát hiện của lượt đầu nằm cuối file đó.
