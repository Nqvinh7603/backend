# Khung bài "Vấn đề trước, thời AI" / The "problem first, AI era" post template

Khung cho mọi bài mới và mọi bài viết lại. Quy tắc câu chữ chung vẫn ở [docs/content-style.md](../../../docs/content-style.md); file này thay phần "Khung bài" ở đó cho bài theo khung mới. Bài mẫu: `vi/mau-bai-viet.md` (bản nháp, chỉ hiện khi chạy dev). Bài đã viết theo khung: `race-condition-volatile-deadlock`, `clean-code-dat-ten-ham-va-luong-dieu-khien`.

## Vì sao đổi

- Người đọc không giữ được tập trung 5 phút trước một khối code dài. Bài phải trả lời "vấn đề gì, vì sao" trước khi đụng tới cú pháp.
- Khái niệm giải thích độc lập ngôn ngữ trước, Java sau. Người đọc dùng Go hay Node vẫn lấy được phần cốt lõi.
- AI viết được phần lớn code mẫu. Thứ còn đáng luyện là **phán đoán**: chọn thiết kế, duyệt code AI viết, đọc sự cố. Bài tập kiểu "tự viết một class X" không còn đủ.
- Một số chủ đề cần khung mới: "clean code" giờ là code dễ đọc cho cả người lẫn AI agent.

## Các phần, theo thứ tự

| # | Tiếng Việt | English | Cú pháp | Quy tắc |
| --- | --- | --- | --- | --- |
| 0 | Thẻ 5 phút | (same) | Khối `:::summary` | Một sơ đồ ` ```mermaid ` đầu khối, đúng 5 gạch đầu dòng (mỗi dòng ≤ 25 từ), cuối khối một dòng `**Đọc tiếp nếu:** …` / `**Read on if:** …`. Đọc riêng thẻ này là nắm được bài. |
| 1 | `## 1. Vấn đề thật` | `## 1. The real problem` | Đoạn văn | ≤ 3 dòng. Một tình huống ai làm backend cũng nhận ra, có số: "bán 114, kho còn -14". Không định nghĩa, không code. |
| 2 | `## 2. Vì sao …` | `## 2. Why …` | `**Ý chính:**` + một sơ đồ + bảng ngắn | Bản chất vấn đề, **không gắn ngôn ngữ**. Đúng một sơ đồ. Nêu được lỗi này cũng có ở Go, Node, database… |
| 3 | `## 3. Mô hình tư duy` | `## 3. Mental model` | `**Ý chính:**` + bảng | Cách nghĩ để tự quyết. Bắt buộc một bảng **Dùng khi / Không dùng khi**. |
| 4 | `## 4. Trong Java` | `## 4. In Java` | `**Ý chính:**` + một khối code ≤ 25 dòng + các `::::deep[…]` | Cú pháp tối thiểu. Demo dài, bảng tra cứu, kết quả chạy, callout chi tiết đều vào `::::deep`. Một dòng "Ngôn ngữ khác: Go …; C# …; Node.js …". |
| 5 | `## 5. Làm việc với AI` | `## 5. Working with AI` | `**Ý chính:**` + 3 khối in đậm | **Giao cho AI:** việc gì. **Tự kiểm trong code AI viết:** checklist `- [ ]` 5–7 mục, mỗi mục kiểm được bằng mắt hoặc bằng lệnh. **Prompt mẫu:** một khối ` ```text `. |
| 6 | `## 6. Bài tập thời AI` | `## 6. Exercises for the AI era` | `### Bài n: …` + lời giải trong `::::deep` | 2–3 bài, chọn trong bảng dưới. Lời giải luôn gập. |
| 7 | `## Ghi nhớ` | `## Remember` | Checklist `- [ ]` | "Làm được gì" sau khi đọc; có ít nhất một mục về làm việc với AI. |
| 8 | `## Từ vựng tiếng Anh` | `## English vocabulary` | Bảng | Giữ nguyên ở cuối; site tự ẩn. |

Giữ nguyên nếu bài đã có: dòng `> Cụm bài …` ngay sau frontmatter, khối `::::sheet` và `::::lab` (chỉ hiện ở trang tóm tắt và lộ trình), frontmatter `area`, `level`, `kind`, `series`. Khối "Ôn câu hỏi phỏng vấn" do site tự gắn từ kho câu hỏi, không viết tay.

## Kiểu bài tập thời AI

| Kiểu | Đề | Luyện gì |
| --- | --- | --- |
| Duyệt code AI viết | Một đoạn AI sinh, kèm mô tả tự tin ("thread-safe", "chỉ refactor"), có một lỗi tinh vi | Tìm lỗi, nêu test chứng minh, sửa |
| Chọn giữa hai thiết kế | AI đưa hai phương án | Chọn, nêu lý do, nêu điều kiện làm lựa chọn đổi (nhiều instance, plugin…) |
| Đọc sự cố | Vài số liệu dashboard, đoạn log hoặc thread dump | Chẩn đoán, việc làm trong 15 phút, sửa gốc |
| Chọn trong đề xuất của AI | Ba cái tên, ba câu SQL, ba cấu hình | Chọn và loại có lý do |

Không dùng: "tự viết class X từ đầu", "viết regex Y". Những việc đó giao cho AI rồi duyệt.

## Ngân sách và câu chữ

- Bản tiếng Việt: **≤ 1.100 từ hiển thị** (`node apps/web/scripts/count-words.mjs src/content/posts/vi/<slug>.md`, cột `visible`; không tính code, sơ đồ, `::::deep`, `::::sheet`, `::::lab`, từ vựng). Bản tiếng Anh thường ít hơn 5–10%.
- Mỗi mục `##` từ mục 2 mở bằng `**Ý chính:**` / `**Key idea:**`.
- Tiếng Việt tự nhiên, không dịch từng chữ: "mức tối đa" thay cho "trần", "viết" hoặc "cài đặt" thay cho "hiện thực hoá", "quyết định" thay cho "đưa ra quyết định". Thuật ngữ kỹ thuật giữ tiếng Anh, giải nghĩa ở lần đầu.
- Không nhắc khoá học, slide hay nguồn ghi chép.
- Bản `en/` cùng slug, cùng thứ tự mục và cùng số khối mỗi loại (`npm run check:posts`).

## Khi viết lại bài cũ theo khung này

1. Giữ mọi sự kiện đúng: số liệu, code, link, kết quả chạy. Chỗ không còn hợp phần hiển thị thì chuyển vào `::::deep`, không xoá.
2. Thứ bỏ hẳn phải ghi trong mô tả PR kèm lý do.
3. Kiểm tra máy: mọi số, mọi `inline code` và mọi link của bản cũ phải còn trong bản mới (script so sánh hai file), rồi `npm run check:posts`.
4. Vẽ lại sơ đồ: `node apps/web/scripts/build-diagrams.mjs`. Bìa do CI vẽ.
5. Đổi tiêu đề thì sửa cả chữ link ở các bài cùng cụm có trích nguyên tiêu đề cũ.

---

## English summary

Every new or rewritten post follows this order: a **5-minute card** (`:::summary` with one Mermaid diagram, exactly 5 bullets and a "Read on if" line), **The real problem** (≤ 3 lines, a concrete scenario with numbers), **Why …** (the language-agnostic essence with one diagram), **Mental model** (how to decide, with a use / don't-use table), **In Java** (minimal syntax, ≤ 25 visible lines of code, long code in `::::deep`, one line on Go/Node/C#), **Working with AI** (what to delegate, a 5–7 item checklist for verifying AI-written code, a sample prompt), **Exercises for the AI era** (review an AI snippet with a subtle bug, choose between two designs, read an incident; solutions folded), **Remember** (a "can do" checklist) and the vocabulary table. Budget: ≤ 1,100 visible words in Vietnamese. When rewriting, keep every correct fact (move it into a fold rather than delete it) and list anything dropped in the PR.
