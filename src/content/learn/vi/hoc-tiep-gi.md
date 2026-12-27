---
title: Học tiếp gì
goal: Biết thứ tự học tiếp, vấn đề nào dẫn tới công nghệ nào, và cách giữ những gì đã học.
minutes: 20
skip: Viết thử, Bên trong máy
---

Tin tuyển dụng backend có thể ghi Redis, Kafka, microservices và nhiều cái tên nữa. Học theo danh sách tên thì không bao giờ hết. Học theo **vấn đề** thì có thứ tự, và bạn nhớ được vì sao mỗi thứ ra đời.

## Nói dễ hiểu

Mỗi công nghệ sinh ra để chữa một chỗ đau. Chưa đau mà uống thuốc thì bạn không biết nó có tác dụng gì, mà vẫn phải lo thêm một thứ đang chạy.

Trước khi học một cái tên, hãy hỏi: nó chữa việc gì, và làm sao tự thấy việc đó xảy ra?

### Năm chủ đề, theo thứ tự

**1. Nhiều việc chạy cùng lúc (concurrency).** API của bạn đã phục vụ nhiều request cùng lúc rồi, nên chủ đề này đứng đầu.

- Chỗ đau: hai request cùng đọc ngân sách còn 100.000, cùng cho chi 80.000.
- Tự thấy: thêm luật "không chi quá ngân sách", gửi 20 request cùng lúc, xem tổng có vượt không.
- Đọc: [Thread trong Java](https://steelreed.com/posts/thread-va-concurrency-co-ban/), rồi [Race condition](https://steelreed.com/posts/race-condition-volatile-deadlock/).

**2. Nhìn thấy hệ thống đang ra sao (observability).** Đo được rồi mới nói tới làm nhanh.

- Chỗ đau: có người nói "hôm qua chậm lắm", mà bạn không có gì để xem lại.
- Tự thấy: thử trả lời "hôm qua API có bao nhiêu lỗi 500, lúc mấy giờ".
- Đọc: [Chọn bộ công cụ giám sát](https://steelreed.com/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/).

**3. Cache và Redis.** Redis giữ dữ liệu trong RAM, đọc rất nhanh, nhiều server dùng chung được.

- Chỗ đau: cùng một báo cáo tháng được tính lại hàng nghìn lần, dù dữ liệu không đổi.
- Cái giá: bản lưu tạm có thể cũ. Thêm index mà đã đủ nhanh thì chưa cần cache.
- Đọc: [Cache-aside](https://steelreed.com/posts/cache-aside-va-invalidation/).

**4. Hàng đợi tin nhắn (message queue), rồi Kafka.** Gửi việc vào một chỗ, chương trình khác lấy ra làm sau.

- Chỗ đau: đăng ký xong phải gửi email, mà máy chủ email mất 10 giây hoặc đang hỏng.
- Cái giá: một việc có thể được giao hai lần, nên làm lần hai phải không gây hại.
- Đọc: [Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

**5. Thiết kế hệ thống (system design).** Ghép bốn thứ trên cho một bài toán lớn: chọn gì, bỏ gì, chịu thiệt ở đâu.

- Chỗ đau: một server không gánh nổi, hoặc nó hỏng là cả dịch vụ dừng.
- Đọc: [Quy trình bốn bước](https://steelreed.com/posts/phong-van-system-design-quy-trinh-va-yeu-cau/).

Câu hỏi cho từng chủ đề nằm ở [lộ trình ôn phỏng vấn](https://steelreed.com/roadmap/interview/).

### Giữ những gì đã học

Đọc xong mà không gặp lại thì sẽ quên dần. Cách chữa là **ôn ngắt quãng** (spaced review): tự hỏi lại sau 1 ngày, 2 ngày, 4 ngày, rồi thưa dần. Mỗi lần phải tự nhớ ra trước khi xem đáp án. Trang [Ôn lại](https://steelreed.com/interview/review/) xếp lịch này giúp bạn.

### Đọc code do AI viết

AI viết code nhanh hơn bạn đọc, nên đọc và kiểm tra là việc của bạn. Với mỗi đoạn, hỏi ba câu:

1. Hai người gọi cùng lúc thì sao?
2. Bị gọi lại lần thứ hai thì sao?
3. Lỗi giữa chừng thì còn lại gì?

Bài [3 câu tự hỏi khi review code AI viết](https://steelreed.com/posts/ba-cau-tu-hoi-khi-review-code-ai/) có ví dụ cho từng câu.

## Chỗ hay sai

**Học năm thứ một lúc.** Mỗi lần chỉ thêm một thứ vào Sổ chi tiêu, hiểu rồi mới sang thứ khác.

**Thêm công nghệ cho đẹp CV.** Kafka trong một ứng dụng một người dùng sẽ dẫn tới câu "vì sao". Lúc đó hãy nói thật: "Em thêm vào để học, dự án cỡ này chưa cần".

## Tự làm

1. Chọn **một** chủ đề ở trên.
2. Làm cho chỗ đau xảy ra thật trong Sổ chi tiêu, và ghi lại con số hoặc log.
3. Đọc bài, sửa, đo lại cùng một cách.
4. Viết vào README ba dòng: vấn đề, cách chữa, cái giá.
5. Đặt lịch ôn mười phút mỗi ngày trong hai tuần.

Bạn đã xong khi kể được chủ đề đó theo bốn bước của câu "vì sao", với con số của chính bạn.

## Tự kiểm tra

::::deep[Trang báo cáo mất 3 giây. Vì sao chưa nên thêm Redis ngay?]
Chưa biết 3 giây đó nằm ở đâu. Thiếu index hay N+1 thì sửa tận gốc rẻ hơn.
::::

::::deep[Vì sao gửi email ngay trong lúc đăng ký lại rủi ro?]
Bạn không điều khiển được máy chủ email. Nó chậm thì đăng ký chậm, nó hỏng thì đăng ký có thể hỏng theo.
::::

::::deep[Vì sao tự nhớ ra rồi mới xem đáp án lại tốt hơn đọc lại đáp án?]
Đọc lại chỉ cho cảm giác quen. Tự nhớ ra mới cho biết bạn nhớ thật hay không.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn đang học gì, và vì sao học thứ đó?]{level=junior}
**Nói một thứ, và vấn đề đã dẫn bạn tới nó.**

Ví dụ: "Em đang học về concurrency. Em gửi 20 request cùng lúc vào Sổ chi tiêu thì tổng vượt ngân sách, dù code đã kiểm tra. Nên em tìm hiểu cách khoá dòng trong PostgreSQL."
:::
