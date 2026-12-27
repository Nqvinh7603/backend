---
title: CV và dự án
goal: Viết một trang CV mà dòng nào bạn cũng giải thích được, kèm một repo mở ra là hiểu.
minutes: 25
skip: Bên trong máy
---

Bạn đã có một API chạy trên server thật. Người tuyển dụng chưa biết điều đó. Họ chỉ có một trang giấy và một đường link, nên hai thứ này phải tự nói thay bạn.

## Nói dễ hiểu

**CV** là một trang trả lời một câu: có nên mời người này tới nói chuyện không. Nó không cần kể hết về bạn.

Mỗi dòng CV là một lời mời hỏi. Viết "JWT" là bạn mời người ta hỏi về JWT. Vì vậy chỉ có một luật cần nhớ: **viết điều bạn làm thật và giải thích được trong hai phút**.

Chưa đi làm thì dự án là bằng chứng chính, nên đặt nó lên cao:

1. Tên, vị trí muốn làm, email, số điện thoại, link GitHub.
2. Dự án.
3. Kỹ năng: chỉ những thứ đã dùng trong dự án.
4. Học vấn, rồi việc bạn từng làm, kể cả việc không liên quan tới code.

## Viết thử

Đây là ví dụ cho phần dự án. Tên, link và mọi con số phải thay bằng của bạn.

```text
Sổ chi tiêu: API ghi khoản chi và xem tổng theo nhóm mỗi tháng
Dự án cá nhân, 10/2026 tới 12/2026
Chạy thật: https://...      Code: https://github.com/...

- Tự làm từ thiết kế bảng tới đưa lên server: Java 25, Spring Boot 4.2, PostgreSQL.
- Đăng nhập bằng JWT. Mỗi người chỉ thấy khoản chi của mình, có test gọi thử bằng tài khoản khác.
- 16 test, 9 trong số đó chạy với PostgreSQL thật. GitHub Actions chạy lại hết ở mỗi pull request.
- Trang danh sách khoản chi: giảm từ 5 câu SQL xuống 2 sau khi sửa lỗi N+1.
- Sao lưu database mỗi đêm, đã thử khôi phục sang một database trống.
```

Đoạn này cho biết nó là gì, xem ở đâu, bạn làm phần nào, đo được gì. Con số lấy từ chính dự án. Maven in số test ở dòng `Tests run`. Số câu SQL thì đếm trong log. Không mở ra cho người khác xem được thì đừng viết con số đó.

| Dòng yếu | Vì sao yếu | Dòng tốt hơn |
| --- | --- | --- |
| Thành thạo Java, Spring, Docker, Kafka | Không có bằng chứng, và Kafka thì chưa dùng | Để Java, Spring Boot, Docker ở ngay dự án đã dùng chúng. Bỏ Kafka |
| Java 90%, SQL 80% | Không ai biết 100% là gì | Bỏ hẳn các thanh kỹ năng |
| Hệ thống bảo mật cao | Không kiểm tra được | Mỗi người chỉ thấy khoản chi của mình, có test |
| Tham gia phát triển ứng dụng | Không rõ bạn làm gì | Tự làm từ thiết kế bảng tới đưa lên server |

### Phút đầu tiên ở repo

Trang repo trên GitHub hiện từ trên xuống: tên và mô tả ngắn, danh sách file kèm commit mới nhất và dấu CI, rồi tới README. Người đọc vội chỉ xem chừng đó.

README vì thế nên có, theo đúng thứ tự:

1. Một câu nói nó làm gì, và link đang chạy.
2. Các lệnh để chạy trên máy khác: `docker compose up -d --wait` bật database, đặt `JWT_SECRET`, rồi `./mvnw spring-boot:run`.
3. Vài lệnh `curl` kèm kết quả: đăng nhập, thêm khoản chi, xem tổng tháng.
4. Vài quyết định và lý do, như "tiền lưu bằng số nguyên đồng".
5. Những gì chưa làm.

## Chỗ hay sai

**Mật khẩu nằm trong repo.** Xoá file ở commit mới thì commit cũ vẫn giữ nó. Coi như mật khẩu đã lộ: đổi mật khẩu trước, rồi mới dọn repo.

**Link chết.** Server hết hạn đúng tuần bạn nộp hồ sơ. Trước khi gửi, hãy mở mọi link trong cửa sổ ẩn danh, vì ở đó bạn chưa đăng nhập, giống người đọc.

**Code bạn không giải thích được.** Có đoạn do AI viết mà bạn chưa hiểu thì học cho hiểu hoặc bỏ nó đi.

**Nói quá.** Người hỏi chỉ cần hỏi sâu thêm một câu là lộ, và sau đó họ nghi luôn cả những dòng thật.

## Tự làm

1. Viết phần dự án theo mẫu trên, dài nhiều nhất sáu dòng.
2. Chạy lại test, đếm lại từng con số.
3. Viết README theo năm mục. Clone repo vào một thư mục mới rồi làm đúng theo README. Trước đó, gõ `docker compose down` ở thư mục cũ để trả lại cổng 5432.
4. Xuất CV ra PDF, đúng một trang.
5. Đưa CV cho một người không biết code đọc trong một phút, rồi hỏi: "Dự án này làm gì?"

Bạn đã xong khi người đó trả lời đúng, bản clone chạy được, và bạn nói được hai phút về từng dòng.

## Tự kiểm tra

::::deep[Tin tuyển dụng ghi Kafka, bạn mới đọc một bài về nó. Có ghi Kafka vào mục kỹ năng không?]
Không, vì mục đó dành cho thứ bạn đã dùng. Được hỏi thì nói thật: đã đọc, biết nó giải quyết việc gì, chưa dùng trong dự án.
::::

::::deep[Vì sao README cần cả link đang chạy lẫn các lệnh để tự chạy?]
Link cho người xem nhanh, các lệnh cho người muốn đọc và chạy thử code. Server có tắt đúng hôm đó thì vẫn còn cách thứ hai.
::::

::::deep[Vì sao "16 test" vẫn chưa nói lên nhiều, nếu đứng một mình?]
Test có thể nhiều mà không kiểm điều quan trọng. Nói thêm test bảo vệ điều gì, như "người này không đọc được khoản chi của người kia", thì con số mới có nghĩa.
::::

## Khi phỏng vấn hỏi

:::interview[CV ghi có test chạy với PostgreSQL thật. Bạn kể cụ thể hơn được không?]{level=junior}
**Khi chạy test, Testcontainers bật một PostgreSQL thật trong Docker, Flyway tạo bảng, rồi test ghi và đọc dữ liệu qua đó.**

Em làm vậy vì database giả lập có thể nhận câu SQL mà PostgreSQL từ chối. Đổi lại, nhóm test này chạy chậm hơn, nên luật tính toán em vẫn để ở unit test. Dòng nào trên CV cũng nên có sẵn một câu trả lời cỡ này.
:::
