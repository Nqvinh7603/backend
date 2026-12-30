# Giọng viết

Áp dụng cho mọi thứ có chữ: bài học, bài viết, khoá học, câu hỏi, bài đăng. Khi trái với một khuôn cũ trong `content-style.md` hay các README, theo file này.

Lý do có file này: ngày 28/12/2026 người đọc nói bài của mình "hành văn AI quá", "sắp xếp không liền mạch". Soát lại thì thấy nguyên nhân là khuôn: 74 trên 89 bài học có đúng bảy đề mục giống hệt nhau, bài nào cũng mở mục bằng chữ in đậm.

## Thứ tự

Bài đi theo việc người đọc làm tiếp theo. Mở bằng một chuyện cụ thể xảy ra với một người cụ thể, có số. Từ đó nảy ra câu hỏi, làm thử, vấp, rồi mới cần tới khái niệm. Khái niệm nào chưa cần ở bước này thì chưa nói.

Phép thử: xoá hết đề mục đi, đọc các đoạn liền nhau. Đoạn sau phải trả lời điều đoạn trước vừa gợi ra. Đảo hai đoạn mà bài vẫn đọc được thì chúng đang đứng rời nhau.

## Đề mục

Đặt theo nội dung của chính bài đó và có tên kỹ thuật trong đề mục: "Quên WHERE trong câu UPDATE", "Khoá dòng với SELECT FOR UPDATE". Không dùng một bộ đề mục chung cho mọi bài ("Vấn đề", "Ý chính", "Nói dễ hiểu", "Bên trong máy"). Riêng bài học, ba mục cuối "Tự làm", "Tự kiểm tra", "Khi phỏng vấn hỏi" giữ tên vì đó là chỗ của trang, không phải lời kể.

## Dáng một mục

Chủ dự án, 30/12/2026: "chữ nhiều quá, khó cô đọng kiến thức". Từ ngày đó mọi mục `##` của bài học, bài viết và chương khoá học đi theo thứ tự này:

1. **Câu ý chính.** Một đoạn riêng, chỉ gồm một cụm in đậm, tối đa 30 chữ, có động từ và nói được điều rút ra. Đọc riêng các câu này từ trên xuống là nắm được cả bài. Trang hiện nó to hơn chữ thường (`.key-line`).
2. **Code, kết quả chạy hoặc sơ đồ** của mục.
3. **Bảng, các bước đánh số, hoặc gạch đầu dòng.** So sánh, số liệu, "trường hợp nào thì sao" thì vào bảng. Việc làm theo thứ tự thì đánh số.
4. **Tối đa hai đoạn ngắn**, mỗi đoạn dưới 45 chữ, cho phần vì sao và điều dễ hiểu lầm.

Mục không có gì để so sánh hay làm theo thứ tự thì chỉ cần câu ý chính, code và một đoạn. Đừng bịa ra bảng cho đủ dáng. Mở bài và các mục cuối (Tự làm, Tự kiểm tra, Khi phỏng vấn hỏi, Bài tập, Từ vựng) không có câu ý chính.

Bỏ câu lặp lại điều bảng hay code đã nói. Giữ mọi cảnh báo và điều kiện làm câu còn đúng.

## Tên gọi phải rõ ngay

Chủ dự án, 28/12/2026, về các tên chặng "Đo rồi mới làm cho nhanh", "Chạy production mà vẫn ngủ được", "Việc nào chờ được thì để hàng đợi làm": "câu từ kì cục vậy".

- Tên chặng, tên trang, tên mục, nút, ghi chú trong danh sách: gọi đúng tên kỹ thuật người học sẽ gặp trong tin tuyển dụng và khi tìm Google ("Cache với Redis", "Message queue: Kafka và RabbitMQ", "Vận hành production"). Đọc một mình cái tên phải biết học gì.
- Không ví von, không nói lái, không nói bóng gió: "chỗ đau", "uống thuốc", "cháy nhà", "một món", "gặp chuyện", "lãnh đủ", "tự khai nó khoẻ hay yếu".
- Câu mô tả trả lời "học xong làm được gì" hoặc "bài này dạy gì", bằng động từ bình thường: hiểu, viết, sửa, cấu hình, so sánh.
- Tự nhiên là câu đủ chủ vị, từ quen dùng trong nghề. Tự nhiên không có nghĩa là văn nói suồng sã.

## Câu chữ

- Viết như đang ngồi cạnh giảng cho một người bạn mới học. Đọc to lên thấy ngượng thì sửa.
- Ngoài câu ý chính đầu mục, không mở đoạn bằng một cụm in đậm rồi giải thích. Đưa ý đó vào câu.
- In đậm hiếm khi cần. Từ mới thì giải thích ngay trong câu, kèm tên tiếng Anh một lần.
- So sánh hai cách thì dùng bảng, và nói rõ mình chọn cách nào.
- Gạch đầu dòng chỉ cho danh sách thật: các bước, các file, các lệnh.
- Tránh: "không phải X mà là Y", ba vế song song, câu kết kiểu khẩu hiệu, "Ý chính:", "Ghi nhớ:", gạch ngang dài, câu hỏi tu từ ở đề mục.
- Kết quả, số liệu, câu báo lỗi trong bài phải lấy từ lần chạy thật.
- Nói được cả chỗ chưa hay của cách mình chọn.

## Trước khi giao

Đọc riêng tên bài và các câu in đậm đầu mục. Nếu chưa hiểu bài nói gì, hoặc câu nào ghép vào bài khác cũng đúng, thì viết lại câu đó.

## Bản tiếng Anh

Viết lại bằng tiếng Anh tự nhiên theo bản tiếng Việt, cùng số mục và cùng các khối code, không dịch từng chữ.
