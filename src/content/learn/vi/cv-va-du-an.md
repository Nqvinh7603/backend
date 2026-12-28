---
title: CV và dự án
goal: Viết một trang CV mà dòng nào bạn cũng giải thích được, kèm một repo mở ra là hiểu.
minutes: 25
---

Người tuyển dụng mở CV của bạn giữa một chồng CV khác. API của bạn đang chạy trên server thật, có test, có đăng nhập, nhưng họ chưa biết gì về những thứ đó. Họ chỉ có một trang giấy và một đường link.

## Viết gì thì bị hỏi nấy

CV trả lời một câu duy nhất: có nên mời người này tới nói chuyện không. Tới buổi nói chuyện, họ cầm chính trang giấy đó mà hỏi. Bạn ghi "JWT" tức là mời người ta hỏi về JWT. Vì vậy chỉ ghi điều bạn làm thật và giải thích được trong hai phút.

Chưa đi làm thì dự án là bằng chứng chính, nên cho nó đứng cao. Cả trang xếp như sau:

1. Tên, vị trí muốn làm, email, số điện thoại, link GitHub.
2. Dự án.
3. Kỹ năng: chỉ những thứ đã dùng trong dự án.
4. Học vấn, rồi việc từng làm, kể cả việc không liên quan tới code.

Phần dự án có thể trông thế này. Tên, link và mọi con số phải thay bằng của bạn:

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

Đọc xong biết ngay nó là gì, xem ở đâu, bạn làm phần nào, đo được gì. Các con số đều mở ra cho người khác xem được: số test nằm ở dòng `Tests run` Maven in ra, số câu SQL đếm trong log. Con số nào không chỉ ra được thì đừng viết.

Thử so với "Thành thạo Java, Spring, Docker, Kafka". Câu này không kèm bằng chứng, và nếu bạn chưa dùng Kafka thì một câu hỏi thêm là lộ, rồi người ta nghi luôn cả những dòng thật. "Java 90%" cũng nên bỏ, vì không ai biết 100% là gì. Còn "Hệ thống bảo mật cao" thì đổi thành điều kiểm tra được: mỗi người chỉ thấy khoản chi của mình, có test.

## Phút đầu tiên ở repo

Bấm vào link GitHub, người đọc thấy tên và mô tả ngắn, danh sách file kèm commit mới nhất và dấu CI, rồi tới README. Người vội chỉ xem chừng đó. README nên trả lời theo thứ tự họ sẽ hỏi:

1. Nó làm gì, và link đang chạy.
2. Các lệnh để chạy trên máy khác: `docker compose up -d --wait` bật database, đặt `JWT_SECRET`, rồi `./mvnw spring-boot:run`.
3. Vài lệnh `curl` kèm kết quả: đăng nhập, thêm khoản chi, xem tổng tháng.
4. Vài quyết định và lý do, như "tiền lưu bằng số nguyên đồng".
5. Những gì chưa làm.

## Soát lại trước khi gửi

Mở từng link trong cửa sổ ẩn danh. Ở đó bạn chưa đăng nhập, giống người đọc. Server hay hết hạn đúng tuần bạn nộp hồ sơ.

Tìm xem repo có mật khẩu không. Xoá file ở commit mới thì commit cũ vẫn giữ nó, nên nếu có thì đổi mật khẩu trước rồi mới dọn.

Cuối cùng, lướt lại code. Đoạn nào do AI viết mà bạn chưa giải thích được thì học cho hiểu, hoặc bỏ đi.

## Tự làm

1. Viết phần dự án theo mẫu trên, dài nhiều nhất sáu dòng.
2. Chạy lại test, đếm lại từng con số.
3. Viết README theo năm mục. Clone repo vào một thư mục mới rồi làm đúng theo README. Trước đó, gõ `docker compose down` ở thư mục cũ để trả lại cổng 5432.
4. Xuất CV ra PDF, đúng một trang.
5. Đưa CV cho một người không biết code đọc trong một phút, rồi hỏi: "Dự án này làm gì?"

Người đó trả lời đúng và bản clone chạy được là ổn.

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
