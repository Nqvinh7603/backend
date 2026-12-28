# Khung bài v2 "Gọn, dễ hiểu" / Post template v2 "Short and plain"

Khung cho mọi bài mới và mọi bài viết lại, từ 28/11/2026. Quy tắc câu chữ chung vẫn ở [docs/content-style.md](../../../docs/content-style.md); file này thay phần "Khung bài" ở đó. Bài mẫu: `race-condition-volatile-deadlock`, `transaction-isolation-locking`, `web-va-rest-api`. Khung trống: `vi/mau-bai-viet.md` (bản nháp, chỉ hiện khi chạy dev).

> Từ 28/12/2026: giọng viết, đề mục và cách dùng bảng theo [docs/writing-voice.md](../../../docs/writing-voice.md). Khung dưới đây chỉ còn đúng ở phần ngân sách chữ, khối đặc biệt và `check:posts`.

## Vì sao đổi

- Thời agent, chi tiết tra lúc nào cũng được. Thứ người đọc cần là **ý chính nhớ được** và **đủ hiểu để duyệt code AI viết**.
- Bài dài và sâu không giúp nhớ hơn. Bài ngắn, câu đơn giản, có số và ví dụ nhỏ thì giúp.
- Cách viết lấy theo đáp án phỏng vấn dạng "ôn nhanh" (`src/content/interview/README.md`, mục "Cách viết đáp án").

## Các phần, theo thứ tự

| # | Tiếng Việt | English | Quy tắc |
| --- | --- | --- | --- |
| 0 | Thẻ 5 phút | (same) | Khối `:::summary`: một sơ đồ ` ```mermaid ` đầu khối, đúng 5 gạch đầu dòng (mỗi dòng ≤ 25 từ), cuối khối `**Đọc tiếp nếu:** …` / `**Read on if:** …`. |
| 1 | `## 1. Vấn đề` | `## 1. The problem` | ≤ 3 dòng. Một tình huống thật, có số. Không định nghĩa, không code. |
| 2 | `## 2. Ý chính` | `## 2. Key idea` | Giải thích bằng lời thường, không gắn ngôn ngữ. Đúng **một** sơ đồ hoặc bảng giải thích, cộng một bảng **Dùng khi / Không dùng khi** (`Use when / Don't use when`). Mục con `### 2.1 …` được đặt dạng câu hỏi. |
| 3 | `## 3. Trong Java` | `## 3. In Java` | **Một** khối code ≤ 20 dòng, kết quả ghi ở comment (`// 4000000`). Một dòng cho ngôn ngữ khác: "Ngôn ngữ khác: Go …; Node.js …". |
| 4 | `## 4. Làm việc với AI` | `## 4. Working with AI` | **Giao cho AI:** một câu. **Tự kiểm:** checklist `- [ ]` 3–5 mục, mỗi mục kiểm được bằng mắt hoặc bằng lệnh. Prompt mẫu tuỳ chọn. |
| 5 | `## 5. Bài tập` | `## 5. Exercises` | 1–2 bài thời AI (bảng dưới), `### Bài n: …`, lời giải gập trong `::::deep[Lời giải Bài n]`. |
| 6 | `## Tóm tắt` | `## Summary` | 3–5 gạch đầu dòng đọc thuộc được. Thay cho "Ghi nhớ" cũ. |
| 7 | `## Từ vựng tiếng Anh` | `## English vocabulary` | Bảng, giữ ở cuối; site tự ẩn. |

Giữ nguyên nếu bài đã có: frontmatter (`title`, `description`, `area`, `level`, `kind`, `series`, `tags`), dòng `> Cụm bài …` ngay sau frontmatter, khối `::::sheet` và `::::lab` (chỉ hiện ở trang tóm tắt và lộ trình). Khối "Ôn câu hỏi phỏng vấn" do site tự gắn từ kho câu hỏi, không viết tay. Tối đa một dòng "Đọc thêm: [bài](…)" sau mục Tóm tắt.

## Ngân sách

| Thứ đo | Mức tối đa |
| --- | --- |
| Chữ hiển thị bản vi (`node apps/web/scripts/count-words.mjs src/content/posts/vi/<slug>.md`, cột `visible`) | **700 từ** |
| Tổng chữ kể cả khối gập (không tính code, sơ đồ, `::::sheet`, `::::lab`, từ vựng) | khoảng **1.400 từ** |
| Khối `::::deep` ngoài lời giải bài tập | **2** |
| Khối code ngoài khối gập | 1 ở mục 3 (≤ 20 dòng), cộng code đề bài tập |
| Callout `:::pitfall` / `:::til` / `:::tradeoff` | 0–2, chỉ khi đúng là bẫy hay gặp |

Bản `en/` cùng slug, cùng thứ tự mục và cùng số khối mỗi loại (`npm run check:posts`). Bản tiếng Anh thường ít chữ hơn 5–10%.

## Câu chữ

- **Một ý một câu.** Câu nào dài quá hai dòng thì tách.
- **In đậm từ khoá** ở lần đầu. Thuật ngữ giữ tiếng Anh, lần đầu kèm giải nghĩa: "race condition (tranh chấp dữ liệu)".
- So sánh dùng **bảng**, không viết thành đoạn.
- Code nhỏ, kết quả ở comment cuối dòng: `a == b;  // false`.
- Danh sách dạng `- **Từ khoá**: giải thích ngắn`.
- Tiếng Việt tự nhiên, không dịch từng chữ. Không nhắc khoá học, slide hay nguồn ghi chép.
- Vẫn áp dụng quy tắc trong `docs/content-style.md`: không rào đón, không tính từ quảng cáo, số thay cho tính từ.

## Giữ gì, bỏ gì

**Giữ** thứ một kỹ sư đang làm việc thật sự cần: định nghĩa, cơ chế cốt lõi, mặc định nguy hiểm (timeout 0, MySQL RR không chặn lost update), lựa chọn và đánh đổi, bẫy hay gặp.

**Xoá hẳn, không gập:**

- danh mục đầy đủ (mọi status code, mọi loại lock, mọi quy tắc happens-before);
- lịch sử và chuyện bên lề (SSL 3.0, tên cũ của mã lỗi, RFC nào năm nào);
- kết quả chạy dài, thread dump đầy đủ, demo nhiều phiên bản;
- API ít dùng, cấu hình hiếm;
- giải thích lặp lại giữa thẻ 5 phút, thân bài và khối gập;
- đoạn dẫn sang quá nhiều bài khác (giữ một dòng "Đọc thêm").

Agent tra được chi tiết khi cần. Mô tả PR liệt kê gọn các nhóm đã xoá (không cần từng sự kiện).

## Kiểu bài tập thời AI

| Kiểu | Đề | Luyện gì |
| --- | --- | --- |
| Duyệt code AI viết | Đoạn AI sinh, kèm mô tả tự tin ("thread-safe", "đã chống trùng"), có một lỗi tinh vi | Tìm lỗi, nêu test chứng minh, sửa |
| Chọn giữa hai thiết kế | AI đưa hai hoặc ba phương án | Chọn, nêu lý do, nêu điều kiện làm lựa chọn đổi |
| Đọc sự cố | Vài số liệu dashboard, đoạn log hoặc thread dump | Chẩn đoán, việc làm trong 15 phút, sửa gốc |

Không dùng: "tự viết class X từ đầu", "viết regex Y". Những việc đó giao cho AI rồi duyệt.

## Khi viết lại bài cũ

1. Đọc bài cũ, chọn ra các ý mà người đọc phải nhớ; phần còn lại xoá theo danh sách trên.
2. Đổi tên mục theo bảng trên; "Ghi nhớ" thành "Tóm tắt".
3. `node apps/web/scripts/count-words.mjs` cho bản vi, rồi `npm run check:posts`.
4. Vẽ lại sơ đồ: `node apps/web/scripts/build-diagrams.mjs`. Bìa do CI vẽ.
5. Đổi tiêu đề thì sửa cả chữ link ở các bài cùng cụm có trích nguyên tiêu đề cũ.

---

## English summary

Every new or rewritten post (from 28/11/2026) is short and plain: a **5-minute card** (`:::summary` with one Mermaid diagram, exactly 5 bullets, a "Read on if" line), **The problem** (≤ 3 lines with numbers), **Key idea** (plain explanation, one diagram or table, a use / don't-use table), **In Java** (one code block ≤ 20 lines with results as comments, one line for other languages), **Working with AI** (what to delegate, a 3–5 item checklist, optional prompt), **Exercises** (1–2 AI-era exercises, solutions folded), **Summary** (3–5 bullets to recite, replacing "Remember") and the vocabulary table. Budget: ≤ 700 visible Vietnamese words, about 1,400 including folds, at most 2 `::::deep` folds besides exercise solutions. When rewriting, delete (don't fold) exhaustive catalogs, history and trivia, long run outputs, rarely used APIs and duplicated explanations; keep what a working engineer needs. Agents can look up the rest.
