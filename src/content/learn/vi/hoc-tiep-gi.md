---
title: Học tiếp gì
goal: Biết thứ tự học tiếp, vấn đề nào dẫn tới công nghệ nào, và cách giữ những gì đã học.
minutes: 20
---

Nhiều tin tuyển dụng Java backend ghi Redis, Kafka, Kubernetes, microservices. Học hết cùng lúc thì rất dễ nản.

Bạn nên học theo vấn đề: dự án gặp vấn đề gì thì học công nghệ giải quyết nó. Cách này dễ hiểu hơn, và có ví dụ thật để nói khi phỏng vấn.

## Học concurrency trước: thử gửi 20 request cùng lúc

Bắt đầu ngay với Sổ chi tiêu. Thêm quy định "không chi quá ngân sách": code đọc số tiền còn lại, nếu đủ thì cho ghi khoản chi. Sau đó viết một đoạn code gửi 20 request cùng lúc và cộng tổng các khoản đã ghi.

Rất có thể tổng vượt ngân sách. Hai request cùng đọc thấy còn 100.000, rồi cùng cho chi 80.000. Lỗi này gọi là race condition: kết quả sai vì nhiều request chạy xen vào nhau. API nào cũng nhận nhiều request cùng lúc, nên hãy học concurrency (xử lý nhiều việc cùng lúc) đầu tiên. Đọc [Thread trong Java](https://steelreed.com/posts/thread-va-concurrency-co-ban/), rồi [Race condition](https://steelreed.com/posts/race-condition-volatile-deadlock/).

## Học tiếp observability, cache, message queue, system design

Có người dùng nhắn "hôm qua chậm lắm", nhưng log của bạn không ghi mỗi request mất bao lâu nên không biết đường dẫn nào chậm. Trước khi tìm cách tăng tốc, hãy học observability, tức là thu thập log và số đo để biết hệ thống đang chạy thế nào. Đọc [Chọn bộ công cụ giám sát](https://steelreed.com/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/).

Đo được rồi, bạn có thể thấy một báo cáo tháng bị tính lại hàng nghìn lần dù dữ liệu không đổi. Lúc đó nên dùng cache, tức là lưu tạm kết quả để dùng lại, thường bằng Redis, nơi giữ dữ liệu trong RAM cho nhiều server dùng chung. Nhược điểm là bản lưu tạm có thể đã cũ. Nếu thêm index đã đủ nhanh thì chưa cần cache. Đọc [Cache-aside](https://steelreed.com/posts/cache-aside-va-invalidation/).

Vấn đề tiếp theo là gửi email khi có người đăng ký, mà máy chủ email có thể mất 10 giây hoặc đang hỏng. Với hàng đợi tin nhắn (message queue), bạn đưa việc gửi thư vào hàng đợi để chương trình khác xử lý sau. Một tin nhắn có thể được giao hai lần, nên code phải tránh gửi thư trùng. Đọc [Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

Vấn đề cuối là một server không xử lý hết request, hoặc nó hỏng thì cả dịch vụ dừng. Lúc này phải kết hợp các công nghệ trên và cân nhắc nhược điểm của chúng, gọi là thiết kế hệ thống (system design). Đọc [Quy trình bốn bước](https://steelreed.com/posts/phong-van-system-design-quy-trinh-va-yeu-cau/).

Chặng 8 tới 13 của [lộ trình](https://steelreed.com/roadmap/#nhieu-nguoi-cung-luc) đi đúng thứ tự này, mỗi chặng có bài đọc và bài tập.

Mỗi lần chỉ thêm một công nghệ vào Sổ chi tiêu. Thêm Kafka vào ứng dụng một người dùng thì dễ bị hỏi vì sao. Đã thêm rồi thì nói thật: "Em thêm vào để học, dự án cỡ này chưa cần".

## Ôn ngắt quãng và đọc code AI viết để nhớ lâu

Đọc một lần mà không ôn thì vài tuần sau bạn quên phần lớn. Hãy tự hỏi lại sau 1 ngày, 2 ngày, 4 ngày, rồi giãn dần, mỗi lần cố tự nhớ trước khi xem đáp án. Cách này gọi là ôn ngắt quãng (spaced review). Trang [Ôn lại](https://steelreed.com/interview/review/) xếp lịch giúp bạn, còn câu hỏi cho năm chủ đề trên nằm ở [lộ trình ôn phỏng vấn](https://steelreed.com/roadmap/interview/).

Một cách ôn nữa là đọc code AI viết cho bạn. Ngoài những gì đã học ở bài [Làm việc với AI agent](https://steelreed.com/learn/lam-viec-voi-ai/), với mỗi đoạn hỏi thêm ba câu:

1. Hai người gọi cùng lúc thì kết quả có đúng không?
2. Cùng một request gửi lại lần hai thì có gây lỗi không?
3. Nếu lỗi giữa chừng thì dữ liệu nào đã được ghi?

Bài [3 câu tự hỏi khi review code AI viết](https://steelreed.com/posts/ba-cau-tu-hoi-khi-review-code-ai/) có ví dụ cho từng câu.

## Tự làm

1. Chọn một vấn đề ở trên, chỉ một.
2. Làm cho nó xảy ra thật trong Sổ chi tiêu, và ghi lại số đo hoặc log.
3. Đọc bài, sửa, đo lại cùng một cách.
4. Viết vào README ba dòng: vấn đề, cách giải quyết, nhược điểm.
5. Đặt lịch ôn mười phút mỗi ngày trong hai tuần.

Sau đó dùng số đo của bạn để trình bày theo bốn bước: cần gì, có những cách nào, vì sao chọn cách này, mất gì.

## Tự kiểm tra

::::deep[Trang báo cáo mất 3 giây. Vì sao chưa nên thêm Redis ngay?]
Chưa biết 3 giây đó mất ở bước nào. Nếu do thiếu index hay lỗi N+1 (chạy thêm một câu SQL cho từng dòng) thì sửa đúng nguyên nhân đơn giản hơn.
::::

::::deep[Vì sao gửi email ngay trong lúc đăng ký lại rủi ro?]
Bạn không kiểm soát được máy chủ email. Nó chậm thì đăng ký chậm theo, nó hỏng thì đăng ký có thể báo lỗi.
::::

::::deep[Vì sao tự nhớ ra rồi mới xem đáp án lại tốt hơn đọc lại đáp án?]
Đọc lại chỉ làm bạn thấy quen. Cố tự nhớ thì biết mình nhớ được phần nào và nhớ lâu hơn.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn đang học gì, và vì sao học thứ đó?]{level=junior}
**Nêu một chủ đề bạn đang học, và vấn đề khiến bạn cần học nó.**

Ví dụ: "Em đang học về concurrency. Em gửi 20 request cùng lúc vào Sổ chi tiêu thì tổng vượt ngân sách, dù code đã kiểm tra. Nên em tìm hiểu cách khoá dòng trong PostgreSQL."
:::
