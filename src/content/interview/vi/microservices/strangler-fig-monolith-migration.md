---
status: hidden
title: "Tách một monolith đang chạy production sang microservices, bạn làm từng bước thế nào?"
level: senior
access: pro
order: 140
subtopic: boundaries
tier: extended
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
  wrong:
    - "Dữ liệu là phần khó quay lui nhất. Tách DB khi service mới chưa chạy traffic thật là bước đầu rủi ro nhất."
    - "Hai lệnh ghi không chung transaction: một bên lỗi là hai DB lệch nhau mà không ai biết. CDC đọc từ log nên không sót."
    - "Dùng chung DB mãi thì service mới vẫn dính schema của monolith, không deploy và scale độc lập được."
---

## Trả lời ngắn

**Strangler fig**: đặt **gateway** trước monolith, tách **từng phần** thành service, chuyển traffic dần và **luôn quay lui được**. **Dữ liệu tách sau cùng** vì khó quay lui nhất.

```mermaid
flowchart TD
  U["Client"] --> G["Gateway, routing theo route"]
  G -->|"route còn lại"| M["Monolith"]
  G -->|"traffic chuyển dần"| S["Service mới"]
  M -->|"CDC đồng bộ dữ liệu"| S
```

**3 ý phải nói:**

1. Modular monolith trước.
2. Tách từng phần, traffic chuyển dần.
3. Dữ liệu tách sau cùng.

## 1. Các bước tách thế nào?

Giống cây sung bóp nghẹt: rễ mới mọc dần quanh cây cũ, tới khi cây cũ không còn cần nữa.

1. **Có lý do đo được** (đội chờ nhau deploy, cần scale riêng); không có thì dừng ở modular monolith.
2. **Chia module trong monolith**: cấm truy cập bảng chéo (ArchUnit, Spring Modulith).
3. **Gateway phía trước** để chuyển được từng route.
4. **Tách phần ngoại vi trước** (thông báo, báo cáo), phần lõi sau.
5. **Chuyển traffic dần** (1% → 10% → 100%), theo dõi lỗi và latency.

## 2. Dữ liệu chuyển theo thứ tự nào?

1. Service mới đọc **bản sao đồng bộ qua CDC** (Debezium) từ bảng cũ.
2. **Shadow read**: gọi cả hai, trả kết quả cũ, ghi log chỗ khác nhau.
3. **Chuyển đọc**, rồi **chuyển ghi** sang service mới.
4. **Xoá** bảng và code cũ.

Không **dual write** trong code (ghi cả hai DB): một bên lỗi là hai bên lệch nhau.

## Câu hỏi nối tiếp

- **Phần không tách được theo route?** **Branch by abstraction**: đặt interface trong monolith, đổi dần implementation sang gọi service mới.
- **Biết đã tách xong thế nào?** Monolith không còn code và bảng của phần đó; service deploy độc lập.
- **Bẫy:** "Viết lại từ đầu nhanh hơn." Hệ thống cũ vẫn đổi trong lúc viết lại, và ngày chuyển đổi là rủi ro khổng lồ.
