---
title: Học tiếp gì
goal: Biết thứ tự học tiếp, vấn đề nào dẫn tới công nghệ nào, và cách giữ những gì đã học.
minutes: 20
---

Redis, Kafka, Kubernetes, microservices. Mở tin tuyển dụng nào cũng thấy thêm vài cái tên, học theo danh sách đó thì không bao giờ hết.

Có một cách chọn khác: học thứ nào chữa được chỗ đau bạn đã tự thấy. Chưa đau mà uống thuốc thì không biết thuốc có tác dụng gì, lại phải trông thêm một thứ đang chạy.

## Gửi 20 request cùng lúc

Bắt đầu ngay với Sổ chi tiêu. Thêm luật "không chi quá ngân sách": code đọc xem còn bao nhiêu, đủ thì cho ghi. Rồi viết một đoạn gửi 20 request cùng lúc và cộng lại xem.

Rất có thể tổng vượt ngân sách. Hai request cùng đọc thấy còn 100.000, cùng cho chi 80.000. API của bạn đã phục vụ nhiều người cùng lúc từ ngày lên mạng, nên chuyện này (concurrency, nhiều việc chạy cùng lúc) đáng học đầu tiên. Đọc [Thread trong Java](https://steelreed.com/posts/thread-va-concurrency-co-ban/), rồi [Race condition](https://steelreed.com/posts/race-condition-volatile-deadlock/).

## Bốn chỗ đau tiếp theo

Có người nhắn "hôm qua chậm lắm". Đường dẫn nào chậm, lúc mấy giờ? Log của bạn không ghi mỗi request mất bao lâu nên không trả lời được. Học cách nhìn thấy hệ thống đang ra sao (observability) trước khi nghĩ tới làm nhanh: [Chọn bộ công cụ giám sát](https://steelreed.com/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/).

Đo được rồi, bạn có thể thấy cùng một báo cáo tháng bị tính lại hàng nghìn lần dù dữ liệu không đổi. Đó là lúc cần cache, thường là Redis, nơi giữ dữ liệu trong RAM cho nhiều server dùng chung. Đổi lại, bản lưu tạm có thể cũ. Thêm index mà đã đủ nhanh thì khoan dùng tới nó. Đọc [Cache-aside](https://steelreed.com/posts/cache-aside-va-invalidation/).

Rồi tới email. Đăng ký xong phải gửi thư, mà máy chủ email mất 10 giây hoặc đang hỏng. Hàng đợi tin nhắn (message queue) cho bạn bỏ việc đó vào một chỗ để chương trình khác làm sau. Một việc có khi được giao hai lần, nên làm lần hai phải không gây hại. Đọc [Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

Cuối cùng là khi một server không gánh nổi, hoặc nó hỏng là cả dịch vụ dừng. Lúc này phải ghép mọi thứ ở trên lại, chọn gì và chịu thiệt ở đâu, gọi là thiết kế hệ thống (system design). Đọc [Quy trình bốn bước](https://steelreed.com/posts/phong-van-system-design-quy-trinh-va-yeu-cau/).

Chặng 7 tới 12 của [lộ trình](https://steelreed.com/roadmap/#nhieu-nguoi-cung-luc) đi đúng thứ tự này, mỗi chặng có bài đọc và bài tập.

Mỗi lần chỉ thêm một thứ vào Sổ chi tiêu. Nhét Kafka vào một ứng dụng một người dùng cho đẹp CV thì thế nào cũng bị hỏi "vì sao". Lỡ có rồi thì nói thật: "Em thêm vào để học, dự án cỡ này chưa cần".

## Để khỏi quên những gì đã học

Đọc xong mà không gặp lại thì vài tuần sau quên gần hết. Cách chữa là tự hỏi lại sau 1 ngày, 2 ngày, 4 ngày, rồi thưa dần, mỗi lần phải tự nhớ ra trước khi xem đáp án. Người ta gọi là ôn ngắt quãng (spaced review). Trang [Ôn lại](https://steelreed.com/interview/review/) xếp lịch giúp bạn, còn câu hỏi cho năm chủ đề trên nằm ở [lộ trình ôn phỏng vấn](https://steelreed.com/roadmap/interview/).

Một cách ôn nữa là đọc code AI viết cho bạn. Ngoài những gì đã học ở bài [Làm việc với AI agent](https://steelreed.com/learn/lam-viec-voi-ai/), với mỗi đoạn hỏi thêm ba câu:

1. Hai người gọi cùng lúc thì sao?
2. Bị gọi lại lần thứ hai thì sao?
3. Lỗi giữa chừng thì còn lại gì?

Bài [3 câu tự hỏi khi review code AI viết](https://steelreed.com/posts/ba-cau-tu-hoi-khi-review-code-ai/) có ví dụ cho từng câu.

## Tự làm

1. Chọn một chỗ đau ở trên, chỉ một.
2. Làm cho nó xảy ra thật trong Sổ chi tiêu, và ghi lại con số hoặc log.
3. Đọc bài, sửa, đo lại cùng một cách.
4. Viết vào README ba dòng: vấn đề, cách chữa, cái giá.
5. Đặt lịch ôn mười phút mỗi ngày trong hai tuần.

Sau đó thử kể lại theo bốn bước của câu "vì sao", với con số của chính bạn.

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
