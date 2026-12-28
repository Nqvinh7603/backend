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
    - "Dùng chung DB mãi thì service mới vẫn phụ thuộc schema của monolith, không deploy và scale độc lập được."
---

## Trả lời ngắn

Theo strangler fig: đặt gateway trước monolith, tách từng phần thành service rồi chuyển traffic dần. Dữ liệu chuyển sau cùng vì khó quay lui nhất.

```mermaid
flowchart TD
  U["Client"] --> G["Gateway, routing theo route"]
  G -->|"route còn lại"| M["Monolith"]
  G -->|"traffic chuyển dần"| S["Service mới"]
  M -->|"CDC đồng bộ dữ liệu"| S
```

**3 ý phải nói:**

1. Chia module trong monolith trước.
2. Tách từng phần, tăng traffic dần.
3. Dữ liệu chuyển sau cùng, bước nào cũng đối chiếu.

## 1. Chia module, rồi đặt gateway trước monolith

Ngày gateway lên production, mọi route vẫn trỏ về monolith. Từ đó, mỗi route chuyển sang service mới được bằng cấu hình.

Trước đó cần có lý do đo được, như các đội phải chờ nhau deploy hoặc một phần cần scale riêng. Không có thì dừng ở modular monolith. Có thì chia module trong monolith, cấm module đọc bảng của nhau.

## 2. Tách phần ngoại vi, tăng traffic từ 1% lên 100%

Bắt đầu với thông báo hay báo cáo, vì lỗi ở đó ít ảnh hưởng đơn hàng. Gateway gửi 1% request sang service mới, rồi 10%, rồi 100%. Ở mỗi mức, so tỉ lệ lỗi và latency với monolith; xấu hơn thì trả traffic về.

## 3. Chuyển dữ liệu bằng CDC và shadow read

1. CDC (Debezium) đọc log của DB cũ và đồng bộ sang DB mới.
2. Shadow read: gọi cả hai bên, trả kết quả cũ, ghi log chỗ lệch.
3. Kết quả khớp thì chuyển đọc, rồi chuyển ghi.
4. Chạy ổn định thì xoá bảng và code cũ.

Đừng để code tự ghi vào cả hai DB (dual write), vì một bên lỗi là dữ liệu lệch nhau. Sau khi chuyển ghi, muốn quay lui thì phải đồng bộ ngược về DB cũ.

## Câu hỏi nối tiếp

- **Phần không tách được theo route?** Dùng branch by abstraction: đặt interface trong monolith, đổi dần implementation sang service mới.
- **Khi nào coi là tách xong?** Khi monolith không còn code và bảng của phần đó.
- **Bẫy:** Viết lại từ đầu thì hệ thống cũ vẫn đổi trong lúc bạn viết, và mọi lỗi dồn vào ngày chuyển đổi.
