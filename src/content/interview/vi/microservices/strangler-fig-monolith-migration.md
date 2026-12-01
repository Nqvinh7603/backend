---
title: "Tách một monolith đang chạy production sang microservices, bạn làm từng bước thế nào?"
level: senior
access: pro
order: 140
subtopic: boundaries
tags: [microservices, migration, strangler-fig]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, microservice-boundaries-database-per-service, kafka-dual-write-outbox]
quiz:
  question: "Đang tách module thanh toán khỏi monolith theo strangler fig. Dữ liệu nên chuyển vào lúc nào và thế nào?"
  options:
    - "Tách DB ngay bước đầu, trước khi chuyển bất kỳ traffic nào"
    - "Dual write trong code: ghi cả DB cũ lẫn mới ngay từ đầu"
    - "Sau cùng: CDC, shadow read, chuyển đọc rồi mới chuyển ghi"
    - "Dùng chung DB cũ vĩnh viễn để khỏi phải đồng bộ gì"
  answer: 2
  why: "Dữ liệu là phần khó quay lui nhất nên tách sau cùng, từng bước có kiểm chứng: CDC, shadow read, chuyển đọc, rồi chuyển ghi. Dual write trong code dễ lệch khi một bên ghi lỗi."
---

## Trả lời ngắn

**Modular monolith trước** để ranh giới rõ trong code, rồi **strangler fig**: đặt **gateway** phía trước, tách **từng phần** thành service, chuyển traffic dần và **luôn có đường quay lui**. **Dữ liệu tách sau cùng**: CDC, shadow read, chuyển đọc rồi mới chuyển ghi.

```mermaid
flowchart TD
  U["Client"] --> G["Gateway, routing theo route"]
  G -->|"route còn lại"| M["Monolith"]
  G -->|"traffic chuyển dần"| S["Service mới"]
  M -->|"CDC đồng bộ dữ liệu"| S
```

**3 ý phải nói:**

1. **Modular monolith trước**; chỉ tách khi có **lý do đo được** (deploy chờ đội khác, cần scale riêng).
2. **Strangler fig**: gateway phía trước, tách **từng phần**, **ngoại vi trước**, chuyển traffic dần (1% → 10% → 100%), mỗi bước **rollback được**.
3. **Dữ liệu tách sau cùng**: **CDC → shadow read → chuyển đọc → chuyển ghi → xoá cũ**; không dual write trong code.

## 1. Các bước tách thế nào?

1. **Đo và chọn lý do**: phần nào deploy chậm vì phụ thuộc đội khác, phần nào cần scale riêng. Không có lý do đo được thì **dừng ở modular monolith**.
2. **Modular hoá trong monolith**: package theo bounded context, cấm truy cập bảng chéo (ArchUnit, Spring Modulith), giao tiếp qua interface hoặc event nội bộ.
3. **Gateway/routing phía trước** để chuyển được từng route.
4. **Tách phần ngoại vi trước** (thông báo, báo cáo) để luyện pipeline, observability, on-call; phần lõi sau.
5. **Chuyển traffic dần** bằng feature flag hoặc phần trăm route (1% → 10% → 100%), theo dõi error rate, latency.

## 2. Dữ liệu chuyển theo thứ tự nào?

1. Service mới đọc **bản sao đồng bộ qua CDC** (Debezium) từ bảng cũ.
2. **Shadow read**: gọi cả hai, trả kết quả cũ, log khác biệt.
3. **Chuyển đọc** sang service mới.
4. **Chuyển ghi**; monolith đọc qua API hoặc event.
5. **Xoá** bảng/code cũ khi traffic về 0 một thời gian.

## 3. Rủi ro chính là gì?

- **Dual write** trong giai đoạn chuyển: dùng outbox hoặc CDC, không ghi hai nơi trong code.
- **Transaction cũ giờ xuyên service**: cần saga, hoặc giữ phần đó lại chung.
- **Tách quá nhiều cùng lúc** → distributed monolith.

## Câu hỏi nối tiếp

- **Biết đã tách xong một phần thế nào?** Monolith không còn code và bảng của phần đó; service deploy độc lập không cần phối hợp.
- **Phần không tách được theo route?** **Branch by abstraction**: đặt interface trong monolith, đổi implementation dần sang gọi service mới.
- **Bẫy:** "Viết lại từ đầu (big bang rewrite) nhanh hơn." Hệ thống cũ vẫn thay đổi trong lúc viết lại, và ngày chuyển đổi là một rủi ro khổng lồ.

::::deep[Ghi tiêu chí thành công trước khi chuyển traffic]
Trước mỗi nấc 1% → 10% → 100%, ghi rõ ngưỡng: error rate không cao hơn bản cũ quá 0,1 điểm, p99 không tăng quá 20%, tỉ lệ khác biệt trong shadow read dưới 0,01%. Vượt ngưỡng thì quay lui về bản cũ bằng flag, không sửa nóng trên traffic thật. Có số từ trước thì quyết định đi tiếp hay dừng không còn là cảm tính.
::::
