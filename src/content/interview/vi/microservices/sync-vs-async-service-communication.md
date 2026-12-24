---
title: "Khi nào service gọi nhau đồng bộ, khi nào bất đồng bộ qua message?"
level: mid
access: pro
order: 210
subtopic: communication
tags: [microservices, messaging, cqrs]
posts: [microservices-ranh-gioi-service, tich-hop-api-ben-thu-ba]
related: [kafka-dual-write-outbox, circuit-breaker-bulkhead-cascading-failure, webhook-handler-security-ordering, queue-vs-pubsub-push-pull]
quiz:
  question: "Luồng đặt hàng gọi đồng bộ nối tiếp 4 service, mỗi service availability 99,9%. Availability của cả luồng khoảng bao nhiêu?"
  options:
    - "99,9%, vì luồng chỉ yếu bằng service yếu nhất"
    - "99,99%, vì bốn service dự phòng cho nhau"
    - "Khoảng 96%, vì mỗi service trừ đi 1%"
    - "Khoảng 99,6%, vì availability nối tiếp nhân với nhau"
  answer: 3
  why: "Chuỗi đồng bộ chỉ chạy khi mọi service cùng sống: 0,999⁴ ≈ 99,6%, thấp hơn từng service. Đó là lý do việc làm sau được nên chuyển sang bất đồng bộ."
  wrong:
    - "Luồng hỏng khi bất kỳ service nào hỏng, nên xác suất lỗi cộng dồn. Kết quả thấp hơn cả service yếu nhất."
    - "Dự phòng cho nhau là khi các bản sao chạy song song. Gọi nối tiếp thì cả bốn phải cùng sống."
    - "Mỗi service chỉ mất 0,1% chứ không phải 1%. Bốn service mất khoảng 0,4%, còn 99,6%."
---

## Trả lời ngắn

**Đồng bộ** (REST, gRPC) khi bên gọi **cần kết quả ngay**. **Bất đồng bộ** (Kafka, RabbitMQ) khi việc **làm sau được**, mất lâu, hoặc **nhiều bên cần biết**. Đổi lại, dữ liệu **trễ**.

```mermaid
flowchart TD
  Q["Bên gọi cần kết quả ngay?"] -->|"có, thao tác ngắn"| S["Đồng bộ: REST, gRPC"]
  Q -->|"làm sau được"| A["Bất đồng bộ: Kafka, RabbitMQ"]
  Q -->|"nhiều bên cần biết"| A
  Q -->|"việc dài, bên thứ ba"| W["Queue + webhook, đang xử lý"]
```

**3 ý phải nói:**

1. Chuỗi đồng bộ nhân availability.
2. Async đổi lấy dữ liệu trễ.
3. Việc dài: queue + webhook.

## 1. Hai cách so với nhau thế nào?

Gọi điện thì phải chờ người kia nhấc máy; nhắn tin thì gửi xong đi làm việc khác, người kia đọc sau.

| | Đồng bộ | Bất đồng bộ |
|---|---|---|
| Phụ thuộc | hai bên phải cùng sống | chỉ cần broker sống |
| Độ trễ | cộng dồn theo chuỗi gọi | trả lời nhanh, xử lý sau |
| Nhất quán | thấy kết quả ngay | đến sau, cần idempotency |

Availability của chuỗi đồng bộ là **tích**: 4 service 99,9% nối tiếp còn 0,999⁴ ≈ **99,6%**.

## 2. Màn hình cần dữ liệu từ 4 service?

- Dựng **read model**: một service nghe event của cả 4, lưu bảng gộp sẵn, trả trong một query.
- Phần cần tức thời (tồn kho, giá) thì gọi đồng bộ riêng, có timeout và fallback.

## 3. Việc dài ở bên thứ ba (eKYC 5–60 giây)?

- Không giữ request người dùng 60 giây: tốn thread, bị load balancer cắt.
- Gửi yêu cầu qua **queue + worker**, nhận kết quả qua **webhook**.
- Màn hình hiện "đang xác minh", hỏi lại backend định kỳ.

## Câu hỏi nối tiếp

- **Ghi DB rồi publish event, crash ở giữa?** Dùng **transactional outbox**.
- **Async có hết phụ thuộc schema?** Không: event vẫn cần version, schema registry.
- **Bẫy:** "Chuyển sang message là hết lỗi." Lỗi chỉ dời sang consumer: retry, DLQ, message hỏng vẫn phải thiết kế.
