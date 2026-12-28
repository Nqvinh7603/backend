# Viết một bài viết

Giọng, thứ tự, đề mục và cách dùng bảng theo [docs/writing-voice.md](../../../docs/writing-voice.md). File này chỉ nói những thứ riêng của bài viết: phần nào trang web đang đọc, dài bao nhiêu, bài tập ra sao.

Khuôn cũ (Vấn đề, Ý chính, Trong Java, Làm việc với AI, Tóm tắt) đã bỏ từ 28/12/2026, vì bài nào cũng một dáng và người đọc gọi đó là AI slop. Đừng dựng lại nó. Xem cách kể ở `kafka-vs-rabbitmq-khi-nao-chon`, `exception-trong-java` và `phong-van-bi-hoi-transactional-khong-chay`.

## Phần trang web đọc

- Frontmatter: `title`, `description`, `date`, `area` (danh sách ở `src/lib/taxonomy.ts`), `level`, `access`, `kind`, `series`, `tags`. `description` là một hai câu người thường nói, không liệt kê từ khoá.
- Dòng `> Cụm bài …` ngay sau frontmatter, nếu bài thuộc một cụm. Trang dựng thanh cụm bài từ dòng này, giữ link tương đối.
- `:::summary`: 2 tới 4 câu văn thường, đọc riêng vẫn hiểu. Không gạch đầu dòng, không "Đọc tiếp nếu".
- `::::sheet` và `::::lab`: hiện ở sổ ôn và lộ trình. Đây là chỗ để tra cứu nên được dùng bảng và gạch đầu dòng.
- `## Bài tập` / `## Exercises` và `## Từ vựng tiếng Anh` / `## English vocabulary`: giữ đúng tên này nếu bài có. Lời giải gập trong `::::deep[Lời giải Bài n]`.

Các đề mục còn lại đặt theo chuyện của chính bài đó. Số mục tuỳ bài.

Bản `en/` cùng slug, cùng số mục `##`, cùng các khối code theo cùng thứ tự. `npm run check:posts` soát việc này.

## Độ dài

Cột `visible` của `node apps/web/scripts/count-words.mjs src/content/posts/vi/<slug>.md` khoảng 600 tới 900 chữ. Quá thì bỏ hẳn ý ít ai dùng, đừng giấu vào khối gập. Thường bỏ được: danh mục đầy đủ, chuyện lịch sử, API hiếm gặp, ý đã có trong `::::sheet`.

Giữ những thứ người đi làm cần: cơ chế, mặc định nguy hiểm, chỗ hay vấp, khi nào chọn cách nào.

## Số và code

Số đo, câu báo lỗi, kết quả in ra phải từ một lần chạy thật với bản ghi trong [docs/learn-versions.md](../../../docs/learn-versions.md). Không chạy được thì nói theo tài liệu nào.

## Bài tập

Một hoặc hai bài, dựa trên việc người đi làm gặp: đọc một đoạn code có lỗi rồi viết test chứng minh, chọn giữa hai cách và nói lúc nào mình đổi ý, đọc log hoặc số đo của một sự cố. Bài chỉ bắt gõ lại thứ vừa đọc thì bỏ.

## Trước khi mở PR

1. `npm run check:posts`.
2. Sửa sơ đồ Mermaid thì `node apps/web/scripts/build-diagrams.mjs` và commit hình. Bìa do CI vẽ.
3. Đổi tiêu đề thì sửa cả chữ link ở bài khác có trích tiêu đề cũ.
4. Mở bài cạnh hai bài gần nhất. Cùng một dáng thì viết lại.
