---
title: CV và dự án
goal: Viết một trang CV mà dòng nào bạn cũng giải thích được, kèm một repo mở ra là hiểu.
minutes: 25
---

Người tuyển dụng đọc CV của bạn cùng lúc với nhiều CV khác. API của bạn đang chạy thật, có test, có đăng nhập, nhưng họ chưa biết. Họ chỉ có một trang CV và link tới repo, nơi chứa code của dự án trên GitHub.

## Cách viết CV và phần dự án khi chưa đi làm

**Chỉ ghi vào CV điều bạn làm thật và giải thích được trong hai phút, vì họ sẽ hỏi từ chính CV đó.**

Chưa đi làm thì dự án là bằng chứng chính, nên đặt nó gần đầu trang:

1. Tên, vị trí muốn làm, email, số điện thoại, link GitHub.
2. Dự án.
3. Kỹ năng: chỉ những thứ đã dùng trong dự án.
4. Học vấn, rồi việc từng làm, kể cả việc không liên quan tới code.

Phần dự án mẫu. Tên, link và mọi con số phải thay bằng của bạn:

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

Lỗi N+1 là chạy thêm một câu SQL cho từng dòng của danh sách. Đừng viết con số bạn không chứng minh được: số test nằm ở dòng `Tests run` của Maven, số câu SQL đếm trong log.

| Đừng viết | Vì sao |
| --- | --- |
| "Thành thạo Java, Spring, Docker, Kafka" | Không có bằng chứng. Lộ ra chưa dùng Kafka thì họ nghi ngờ cả dòng đúng |
| "Java 90%" | Không ai biết 100% là gì |
| "Hệ thống bảo mật cao" | Hãy ghi điều kiểm tra được: mỗi người chỉ thấy khoản chi của mình, có test |

## Cách viết README cho dự án trên GitHub

**README trả lời lần lượt những câu người đọc sẽ hỏi, bắt đầu từ dự án làm gì.**

README là file giới thiệu dự án. Người ít thời gian chỉ xem tới đó.

1. Nó làm gì, và link đang chạy.
2. Các lệnh để chạy trên máy khác: `docker compose up -d --wait` bật database, đặt `JWT_SECRET`, rồi `./mvnw spring-boot:run`.
3. Vài lệnh `curl` kèm kết quả: đăng nhập, thêm khoản chi, xem tổng tháng.
4. Vài quyết định và lý do, như "tiền lưu bằng số nguyên đồng".
5. Những gì chưa làm.

## Cách kiểm tra link, mật khẩu và code trước khi gửi CV

**Trước khi gửi CV, xem lại mọi thứ như một người lạ: link, mật khẩu trong repo, rồi code.**

1. Mở từng link trong cửa sổ ẩn danh, nơi bạn chưa đăng nhập nên thấy đúng những gì người đọc thấy.
2. Kiểm tra hạn thuê server, để link vẫn chạy khi họ mở.
3. Tìm mật khẩu trong repo. Có thì đổi mật khẩu trước rồi mới xoá, vì commit cũ vẫn giữ nó.
4. Đọc lại code. Đoạn AI viết mà bạn chưa giải thích được thì học cho hiểu, hoặc bỏ đi.

## Tự làm

1. Viết phần dự án theo mẫu trên, dài nhiều nhất sáu dòng.
2. Chạy lại test, đếm lại từng con số.
3. Viết README theo năm mục. Clone repo (tải về máy) vào một thư mục mới rồi làm đúng theo README. Trước đó, gõ `docker compose down` ở thư mục cũ để database cũ không còn chiếm cổng 5432.
4. Xuất CV ra PDF, đúng một trang.
5. Đưa CV cho một người không biết code đọc trong một phút, rồi hỏi: "Dự án này làm gì?"

Bạn làm xong khi người đó trả lời đúng và bản clone chạy được.

## Tự kiểm tra

::::deep[Tin tuyển dụng ghi Kafka, bạn mới đọc một bài về nó. Có ghi Kafka vào mục kỹ năng không?]
Không, vì mục đó dành cho thứ bạn đã dùng. Được hỏi thì nói thật: đã đọc, biết nó giải quyết việc gì, chưa dùng trong dự án.
::::

::::deep[Vì sao README cần cả link đang chạy lẫn các lệnh để tự chạy?]
Link cho người xem nhanh, các lệnh cho người muốn đọc và chạy thử code. Nếu hôm đó server bị tắt, người đọc vẫn tự chạy được dự án.
::::

::::deep[Vì sao "16 test" vẫn chưa nói lên nhiều, nếu đứng một mình?]
Test có thể nhiều mà không kiểm điều quan trọng. Hãy ghi thêm test kiểm tra điều gì, như "người này không đọc được khoản chi của người kia", thì con số mới có nghĩa.
::::

## Khi phỏng vấn hỏi

:::interview[CV ghi có test chạy với PostgreSQL thật. Bạn kể cụ thể hơn được không?]{level=junior}
**Khi chạy test, Testcontainers bật một PostgreSQL thật trong Docker, Flyway tạo bảng, rồi test ghi và đọc dữ liệu qua đó.**

Em làm vậy vì database giả lập có thể nhận câu SQL mà PostgreSQL từ chối. Đổi lại, nhóm test này chạy chậm hơn, nên luật tính toán em vẫn để ở unit test. Với mỗi dòng trên CV, bạn nên chuẩn bị sẵn câu trả lời dài như vậy.
:::
