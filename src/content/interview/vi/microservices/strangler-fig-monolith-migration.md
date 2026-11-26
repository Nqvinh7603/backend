---
title: "Tách một monolith đang chạy production sang microservices, bạn làm từng bước thế nào?"
level: senior
access: pro
order: 230
tags: [microservices, migration, strangler-fig]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, microservice-boundaries-database-per-service, kafka-dual-write-outbox]
---

## Trả lời ngắn

Modular monolith trước để ranh giới rõ trong code, rồi strangler fig: đặt gateway phía trước, tách từng phần thành service, chạy song song bản cũ và mới, chuyển traffic dần và luôn có đường quay lui. Dữ liệu tách sau cùng và cẩn thận nhất: đồng bộ bằng CDC, shadow read để so kết quả, chuyển đọc rồi mới chuyển ghi.

## Giải thích sâu

### Các bước

1. **Đo và chọn lý do**: phần nào deploy chậm vì phụ thuộc đội khác, phần nào cần scale riêng. Không có lý do đo được thì dừng ở modular monolith.
2. **Modular hoá trong monolith**: tách package theo bounded context, cấm truy cập bảng chéo (ArchUnit, Spring Modulith), giao tiếp qua interface hoặc event nội bộ.
3. **Gateway/routing phía trước** để có thể chuyển từng route.
4. **Tách service đầu tiên là phần ngoại vi** (thông báo, báo cáo) để luyện pipeline, observability, on-call; sau đó mới tới phần lõi nhiều module phụ thuộc.
5. **Dữ liệu**:
   - Service mới đọc bản sao đồng bộ qua CDC (Debezium) từ bảng cũ.
   - Shadow read: gọi cả hai, trả kết quả cũ, log khác biệt.
   - Chuyển đọc sang service mới; sau đó chuyển ghi, monolith đọc qua API hoặc event.
   - Xoá bảng/code cũ khi traffic về 0 trong một thời gian.
6. **Chuyển traffic dần** bằng feature flag hoặc phần trăm route (1% → 10% → 100%), theo dõi error rate, latency.

### Rủi ro chính

- Dual write trong giai đoạn chuyển: dùng outbox hoặc CDC thay vì ghi hai nơi trong code.
- Transaction cũ giờ xuyên service: cần saga hoặc giữ phần đó lại chung.
- Tách quá nhiều cùng lúc thành distributed monolith.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Làm sao biết đã tách xong một phần?" → monolith không còn code và bảng của phần đó, service deploy độc lập không cần phối hợp.
- Ý Senior: mỗi bước phải rollback được; ghi tiêu chí thành công (error rate, p99) trước khi chuyển traffic.
- Nhắc branch by abstraction cho phần không tách được theo route.
- **Hiểu lầm thường gặp:** viết lại từ đầu (big bang rewrite) nhanh hơn. Hệ thống cũ vẫn thay đổi trong lúc viết lại, và ngày chuyển đổi là một rủi ro khổng lồ.
