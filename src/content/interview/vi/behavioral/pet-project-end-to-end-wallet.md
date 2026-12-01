---
title: "Kể về một pet project bạn thiết kế end-to-end: chọn đề tài, kiến trúc và vì sao không làm microservices ngay?"
level: mid
access: pro
order: 210
subtopic: project-stories
tags: [pet-project, architecture, monolith]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, booking-system-data-model, trade-off-analysis-like-senior]
quiz:
  question: "Với pet project ví điện tử, người phỏng vấn hỏi vì sao không làm microservices ngay. Câu trả lời mạnh là gì?"
  options:
    - "Vì microservices đã lỗi thời, công ty lớn cũng bỏ rồi"
    - "Monolith trước, tách khi có lý do; tách là mất transaction chung"
    - "Vì em chưa biết Kubernetes nên để sau mới học"
    - "Vì microservices luôn chậm hơn monolith ở mọi mức tải"
  answer: 1
  why: "Câu trả lời mạnh nêu lý do và cái giá khi tách: lời gọi mạng có thể lỗi, mất transaction chung, phải dùng saga. Lý do kiểu \"lỗi thời\" hay \"chưa biết\" không cho thấy trade-off."
---

## Trả lời ngắn

Chọn nghiệp vụ **nhỏ nhưng không cho phép sai**, như **ví điện tử**: nó buộc dùng đúng transaction, lock, idempotency, outbox, và sổ cái **tự kiểm tra được**. Bắt đầu bằng **modular monolith** một DB, chỉ tách service khi có lý do.

```mermaid
flowchart TD
  V["Vấn đề: ví điện tử"] --> Y["Yêu cầu có số"]
  Y --> K["Modular monolith, một DB"]
  K --> Q["Quyết định khó: lock, outbox"]
  Q --> T["Kiểm chứng: 100 lệnh song song"]
  T --> L["Bài học khi tách service"]
```

**3 ý phải nói:**

1. Ví điện tử **nhỏ nhưng không được sai**: buộc dùng transaction, lock, idempotency, outbox; **tổng bút toán khớp số dư**.
2. **Monolith trước**, tách khi có lý do; kể **cái giá khi tách**: lời gọi mạng có thể lỗi, mất transaction chung, saga.
3. Công nghệ nào cũng **có lý do chọn**; chứng minh bằng **test race** (tổng tiền không đổi) và **load test** có p95.

## 1. Lộ trình làm theo phase?

| Phase | Nội dung | Học được |
|---|---|---|
| 1 | `wallet-service` monolith, Postgres, chuyển tiền trong một transaction | Lock, isolation, idempotency |
| 2 | Redis cache, outbox, Kafka cho sự kiện | Consistency giữa DB và message |
| 3 | Tách `payment-service`, `notification-service` | Saga, message trùng/muộn, tracing |

## 2. Vì sao không microservices từ đầu?

- Chưa hiểu nghiệp vụ thì **ranh giới vạch sai rất đắt** để sửa.
- Tách sớm = đổi lời gọi hàm lấy **lời gọi mạng có thể lỗi**, mất transaction chung, thêm deploy và monitoring.
- Phase 3 cho thấy rõ cái giá đó, và **chính điều đó đáng kể** trong phỏng vấn.

## 3. Chọn công nghệ có lý do

- **Spring MVC + virtual thread** cho service nghiệp vụ: JPA/JDBC là blocking, trọng tâm là transaction.
- **WebFlux** chỉ ở gateway và endpoint SSE, nơi giữ nhiều kết nối chờ I/O.

## 4. Kiểm chứng thế nào?

- Integration test với **Testcontainers**: bắn **100 lệnh chuyển song song**, khẳng định **tổng tiền không đổi**.
- Load test có p95; dashboard metric.

## 5. Có dùng AI thì nói sao?

- Nói rõ phần **tự viết**: domain logic, ranh giới transaction, SQL, test chứng minh race.
- Phần **để agent sinh**: build, Docker Compose, UI; và bạn đã review/kiểm chứng thế nào.

## Câu hỏi nối tiếp

- **Nếu làm lại bạn đổi gì?** Có câu trả lời thật, thể hiện tự đánh giá.
- **Giới hạn hiện tại?** Nói được (single region, chưa đối soát tự động) và cách mở rộng.
- **Bẫy:** "Pet project càng nhiều công nghệ càng ấn tượng." Ít công nghệ nhưng giải thích được vì sao mới ghi điểm.

::::deep[Chuẩn bị 2–3 quyết định khó để bị đào sâu]
Người phỏng vấn đào vào quyết định, không vào danh sách công nghệ. Chuẩn bị mỗi quyết định theo khung: bối cảnh, phương án đã cân nhắc, số liệu (ví dụ "optimistic lock retry 3% ở 200 TPS nên đổi sang `FOR UPDATE`"), cái giá đã chấp nhận, và dấu hiệu khiến bạn xem lại. Ví dụ tốt: pessimistic vs optimistic lock, outbox vs gửi Kafka trong transaction, khi nào tách notification ra service riêng.
::::
