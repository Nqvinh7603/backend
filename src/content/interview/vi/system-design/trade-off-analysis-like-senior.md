---
title: "Trade-off là gì và bạn phân tích trade-off như một senior thế nào?"
level: mid
access: pro
order: 120
tags: [trade-off, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [defend-design-trade-offs-in-interview, resolve-kafka-vs-rabbitmq-disagreement, problem-definition-5-whys-root-cause]
---

## Trả lời ngắn

Trade-off là khi cải thiện một thuộc tính làm xấu đi thuộc tính khác, ví dụ cache giảm latency nhưng tăng rủi ro dữ liệu cũ. Senior không chỉ chọn một điểm cân bằng: họ nêu rõ tiêu chí theo ngữ cảnh, so các phương án bằng số liệu, chọn phương án "đủ tốt" và đơn giản nhất, ghi lại lý do, và khi có thể thì tìm cách thiết kế để xoá bỏ mâu thuẫn thay vì thoả hiệp.

## Giải thích sâu

Hai loại trade-off:

- **Dimensional**: trên cùng một phương án, kéo một núm làm núm khác thay đổi: batch size lớn tăng throughput, tăng latency; TTL dài tăng hit rate, tăng độ cũ.
- **Alternative**: chọn giữa các phương án rời rạc: Kafka hay RabbitMQ, SQL hay NoSQL, monolith hay microservices. So bằng bảng tiêu chí có trọng số.

Một quy trình gọn: xác định mục tiêu và ràng buộc → liệt kê 2–3 phương án → so theo tiêu chí (correctness, latency, chi phí vận hành, độ quen của team, khả năng đảo ngược) → chọn và ghi ADR → định nghĩa tín hiệu để xem lại quyết định.

Giải mâu thuẫn thay vì thoả hiệp: muốn vừa ghi nhanh vừa đọc nhanh thì tách đường ghi và đường đọc (CQRS, outbox + read model). Muốn logic dễ test mà vẫn có I/O thì dùng functional core, imperative shell: lõi nghiệp vụ thuần không I/O, vỏ ngoài lo database và mạng. TRIZ gọi hướng này là tiến tới "ideality": lợi ích tối đa, chi phí và tác hại tối thiểu.

"Boring technology": nhiều team chọn công nghệ quen thuộc (Postgres, Redis, Kafka) vì rủi ro đã biết, có tài liệu, có người vận hành; mỗi công nghệ mới tốn một "innovation token" nên chỉ dùng ở nơi tạo lợi thế thật.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn nói "trong ngữ cảnh này": không có lựa chọn đúng tuyệt đối.
- Ý ghi điểm Senior: nêu chi phí đảo ngược quyết định và điều kiện khiến bạn đổi ý.
- Nối tiếp: "Kể một trade-off bạn đã giải được" — chuẩn bị một ví dụ thật có số trước/sau.
- **Hiểu lầm thường gặp:** liệt kê ưu nhược điểm là phân tích trade-off. Phải gắn với yêu cầu cụ thể và kết luận chọn gì, hy sinh gì.
