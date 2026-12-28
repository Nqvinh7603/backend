# Cách viết một bài

> Giọng viết và thứ tự bài: [writing-voice.md](writing-voice.md). Chỗ nào hai file khác nhau thì theo file đó.

Bài viết: xem thêm [src/content/posts/README.md](../src/content/posts/README.md). Bài học: [src/content/learn/README.md](../src/content/learn/README.md). Câu hỏi: [src/content/interview/README.md](../src/content/interview/README.md).

## Quy tắc câu chữ

1. **Câu vừa hơi đọc.** Trên 35 từ thì tách, nhưng đừng băm mọi câu thành câu cụt. Dài ngắn xen nhau.
2. **Chủ động.** "Writer xoá key", không viết "key được xoá bởi writer".
3. **Định nghĩa thuật ngữ ở lần đầu dùng**, kèm tiếng Anh trong ngoặc: "tỉ lệ đọc trúng (hit rate)". Sau đó dùng một tên duy nhất trong cả bài.
4. **Số thay cho tính từ.** "nhanh" → "p99 < 50 ms"; "nhiều" → "10.000 req/s"; "hiếm" → "khe dưới 1 ms".
5. **Không nhắc lại.** Một ý chỉ nói ở một mục; chỗ khác thì link tới mục đó.
6. **Không rào đón.** Bỏ "Trong bài này chúng ta sẽ…", "Như đã biết…", "Có thể nói…", "Tóm lại,".
7. **Không tính từ quảng cáo.** Bỏ "mạnh mẽ", "tuyệt vời", "vô cùng", "cực kỳ", "hoàn hảo", "liền mạch".
8. **Không "mùi AI".** Không "hãy cùng", không "không chỉ… mà còn…", không chuỗi gạch ngang (—) nối nhiều ý, không đặt heading là câu hỏi tu từ.
9. **Heading là nhãn hoặc khẳng định**, không phải câu hỏi tu từ: "Lần thử 1: update cache trước hay sau DB" thay cho "…trước hay sau DB?".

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

## Lint

`node scripts/lint-content.mjs` còn chấm theo khuôn cũ (số gạch đầu dòng của `:::summary`, câu mở mục). Chỉ dùng nó để tìm câu quá dài và từ quảng cáo, đừng viết theo điểm của nó.
