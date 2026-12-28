# Cách viết một bài

> Giọng viết và thứ tự bài: [writing-voice.md](writing-voice.md). Chỗ nào hai file khác nhau thì theo file đó.

Mục tiêu: đọc xong phần Nhớ nhanh là nhớ được ý chính; đọc hết bài là trả lời được câu hỏi phỏng vấn ở mức senior. Kiểm tra bằng `node scripts/lint-content.mjs` (thêm `--locale vi`, `--top 20` hoặc đường dẫn một file).

## Khung bài

Bài mới và bài viết lại theo **khung v2 "Gọn, dễ hiểu"**: xem [src/content/posts/README.md](../src/content/posts/README.md) (Thẻ 5 phút, Vấn đề, Ý chính, Trong Java, Làm việc với AI, Bài tập, Tóm tắt; ≤ 700 từ hiển thị). Bảng dưới là khung cũ, vẫn áp dụng cho các bài chưa viết lại.

| Phần | Quy tắc |
| --- | --- |
| Frontmatter | Giữ nguyên `title`, `description`, `area`, `level`, `kind`, `series`, `tags`. `title` nêu câu hỏi bài trả lời hoặc thứ bài so sánh: "Cache-aside, write-around và bài toán lệch dữ liệu cache–DB". |
| Dòng cụm bài | `> Cụm bài **…**: …` nếu bài thuộc một cụm. |
| Mở bài | Tối đa 3 câu: vấn đề có thật (có số), câu hỏi bài trả lời, bài nên đọc trước. |
| `:::summary` | 3–5 gạch đầu dòng, mỗi dòng ≤ 25 từ, đọc lại là nhớ. Có thể thêm một dòng `**Hình dung:**` (ẩn dụ). |
| `::::sheet`, `::::lab` | Chỉ hiện ở trang tóm tắt; giữ nguyên cú pháp. |
| `## 1. …`, `## 2. …` | Đánh số theo thứ tự học: khái niệm trước, cơ chế sau, case study và sự cố cuối. Một khái niệm một mục. |
| Câu mở mục | Mỗi mục mở bằng một câu nêu ý chính: `**Ý chính:** …`. Đọc riêng các câu này phải ra dàn ý của bài. |
| So sánh | Dùng bảng hoặc `:::tradeoff`, không viết thành đoạn văn. |
| Code | Chỉ khi làm rõ ý; ≤ 25 dòng, có comment. Dài hơn thì đưa vào `::::deep[…]`. |
| Đào sâu | Chi tiết, lời giải, kết quả chạy để trong `::::deep[…]` (gập sẵn). |
| Bẫy, mẹo | `:::pitfall[…]{level=…}`, `:::til[…]{level=…}`: tiêu đề là một câu khẳng định. |
| `## Bài tập`, `## Ghi nhớ` | Ghi nhớ là danh sách "làm được gì" sau khi đọc. |
| `## Câu hỏi phỏng vấn` | `:::interview[Câu hỏi]{level=junior|mid|senior}`: dòng đầu là **một câu trả lời in đậm**, sau đó ≤ 4 dòng ngắn. |
| `## Từ vựng tiếng Anh` / `## Useful phrases for interviews` | Giữ nguyên ở cuối file; site tự bỏ khi render. |

Bản tiếng Anh (`en/`) cùng slug, cùng thứ tự mục và cùng số khối mỗi loại (`npm run check:posts` kiểm tra).

## Quy tắc câu chữ

1. **Câu ngắn.** Nhắm ≤ 25 từ; trên 35 từ thì tách. Một đoạn ≤ 5 câu.
2. **Chủ động.** "Writer xoá key", không viết "key được xoá bởi writer".
3. **Định nghĩa thuật ngữ ở lần đầu dùng**, kèm tiếng Anh trong ngoặc: "tỉ lệ đọc trúng (hit rate)". Sau đó dùng một tên duy nhất trong cả bài.
4. **Số thay cho tính từ.** "nhanh" → "p99 < 50 ms"; "nhiều" → "10.000 req/s"; "hiếm" → "khe dưới 1 ms".
5. **Không nhắc lại.** Một ý chỉ nói ở một mục; chỗ khác thì link tới mục đó.
6. **Không rào đón.** Bỏ "Trong bài này chúng ta sẽ…", "Như đã biết…", "Có thể nói…", "Tóm lại,".
7. **Không tính từ quảng cáo.** Bỏ "mạnh mẽ", "tuyệt vời", "vô cùng", "cực kỳ", "hoàn hảo", "liền mạch".
8. **Không "mùi AI".** Không "hãy cùng", không "không chỉ… mà còn…", không chuỗi gạch ngang (—) nối nhiều ý, không đặt heading là câu hỏi tu từ.
9. **Heading là nhãn hoặc khẳng định**, không phải câu hỏi tu từ: "Lần thử 1: update cache trước hay sau DB" thay cho "…trước hay sau DB?". Ngoại lệ ở khung v2: mục con đánh số (`### 2.1 …`) được là câu hỏi thật người đọc sẽ hỏi.

## Nội dung từ người đóng góp

Câu hỏi hay bài đến từ [chương trình đóng góp](../apps/web/src/app/[lang]/contribute/page.tsx) (`/contribute/`) được duyệt ở Quản trị › Nội dung › Bình luận & đóng góp. Khi nhận:

1. Biên tập lại theo đúng khung và quy tắc ở trên (người gửi đã đồng ý cho sửa). Bản tiếng Anh viết như mọi câu khác.
2. Thêm `contributor: <tên>` vào frontmatter của **cả hai** bản vi và en, đúng tên ghi công trong ngăn duyệt (vd. `contributor: "Duy N."`). Người gửi chọn ẩn danh thì **không** thêm trường này. Trang câu hỏi / bài hiện dòng nhỏ "Đóng góp bởi …" / "Contributed by …".
3. Commit Markdown, rồi điền slug (câu hỏi: tên file; bài: slug bài) vào ô slug của đóng góp đó để người gửi thấy link "Đã lên trang".

`contributor` là chuỗi 1–60 ký tự; sai dạng thì site bỏ qua và test nội dung (`content.test.ts`) báo lỗi. Pro thưởng (+30 ngày) do API cộng ngay lúc bấm Nhận, không phụ thuộc bước 2–3.

## Khi sửa bài cũ

- Giữ nguyên sự kiện kỹ thuật, code, sơ đồ, link, frontmatter, slug và cú pháp khối.
- Nghi một chỗ sai kỹ thuật thì để `<!-- TODO(editor): … -->`, không tự sửa nghĩa.
- Sửa bản tiếng Việt trước, rồi áp cùng thay đổi bố cục cho bản tiếng Anh.

## Lint đo gì

| Lỗi | Ngưỡng | Điểm |
| --- | --- | --- |
| Thiếu `:::summary` / thiếu `:::interview` | | 15 mỗi lỗi |
| Summary sai số ý | ngoài 3–5 ý | 4 |
| Ý summary dài | > 25 từ | 1 mỗi ý |
| Câu dài | > 35 từ | 1 mỗi câu |
| Đoạn dài | > 5 câu | 2 mỗi đoạn |
| Cụm từ rào đón, quảng cáo, chuỗi — | danh sách trong script | 2 mỗi chỗ |
| Heading là câu hỏi | kết thúc bằng `?` | 2 |
| Code dài ngoài `::::deep` | > 40 dòng (không tính Mermaid) | 3 |
| Mục `##` không mở bằng một câu | | 3 |
| Câu trả lời phỏng vấn sai khuôn | dòng đầu không phải một câu in đậm, hoặc > 4 dòng sau | 1 |

"Từ" là một token cách nhau bởi khoảng trắng, nên với tiếng Việt là một tiếng; ngưỡng cho bản tiếng Việt vì vậy chặt hơn.
