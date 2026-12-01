---
title: "Khi nào service gọi nhau đồng bộ, khi nào bất đồng bộ qua message?"
level: mid
access: free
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
---

## Trả lời ngắn

**Đồng bộ** (REST/gRPC) khi bên gọi **cần kết quả ngay** và thao tác ngắn; **bất đồng bộ** (Kafka, RabbitMQ, webhook) khi việc **làm sau được**, mất lâu, hoặc **nhiều bên cần biết**. Async giảm **coupling về thời gian**, đổi lại là **eventual consistency** và phải xử lý trùng, lệch thứ tự.

```mermaid
flowchart TD
  Q["Bên gọi cần kết quả ngay?"] -->|"có, thao tác ngắn"| S["Đồng bộ: REST, gRPC"]
  Q -->|"làm sau được"| A["Bất đồng bộ: Kafka, RabbitMQ"]
  Q -->|"nhiều bên cần biết"| A
  Q -->|"việc dài, bên thứ ba"| W["Queue + webhook, đang xử lý"]
```

**3 ý phải nói:**

1. **Sync** khi cần kết quả ngay; **async** khi làm sau được, mất lâu, hoặc **nhiều bên cần biết** cùng một sự kiện.
2. Chuỗi sync **nhân availability** (4 service 99,9% → ~99,6%); async đổi lấy **eventual consistency**, phải chống trùng và lệch thứ tự.
3. Màn hình cần nhiều nguồn → **read model**; việc dài → **queue + webhook** và trạng thái "đang xử lý".

## 1. Hai cách so với nhau thế nào?

| | Đồng bộ | Bất đồng bộ |
|---|---|---|
| Coupling | Hai bên phải cùng sống | Chỉ cần broker sống |
| Độ trễ | Cộng dồn theo chuỗi gọi | Trả lời nhanh, xử lý sau |
| Lỗi | Lan ngược lên bên gọi | Retry trong consumer, DLQ |
| Nhất quán | Đọc được kết quả ngay | Eventual, cần idempotency |
| Debug | Dễ theo một request | Cần tracing qua message |

Availability chuỗi đồng bộ là **tích**: 4 service 99,9% → ~**99,6%**.

## 2. Màn hình cần dữ liệu từ 4 service?

- Dựng **read model (CQRS)**: một service nghe event của 4 service, lưu bảng **gộp sẵn** cho màn hình, trả trong một query.
- Đổi lại: dữ liệu trễ vài giây, phải chống event trùng/lệch thứ tự bằng **version**.
- Phần cần tức thời (tồn kho, giá) thì **gọi đồng bộ riêng** với timeout và fallback.

## 3. Tác vụ dài phía bên thứ ba (eKYC 5–60 giây)?

- **Không giữ request** người dùng 60 giây: giữ thread, bị load balancer cắt.
- Tạo yêu cầu qua **queue + worker** với idempotency key, nhận kết quả qua **webhook**.
- Job hỏi trạng thái cho yêu cầu treo.
- Frontend thấy "đang xác minh", **polling/SSE** vào backend của mình.

## 4. Command khác event thế nào?

**Command** là "hãy làm X" gửi tới một bên; **event** là "X đã xảy ra" cho ai quan tâm. Chi tiết và bẫy "command trá hình" ở câu [Queue và pub/sub, event và command](/interview/messaging-kafka/queue-vs-pubsub-push-pull/).

## Câu hỏi nối tiếp

- **Ghi DB rồi publish event, crash ở giữa?** **Transactional outbox**.
- **Async có xoá coupling về schema không?** Không: cần schema registry hoặc versioning cho event.
- **Queue và event streaming khác nhau ở đâu?** Queue (RabbitMQ, SQS): mỗi message **một consumer** xử lý rồi xoá. Event streaming (Kafka): một event **nhiều nhóm consumer** đọc độc lập, giữ lại để replay.
- **Bẫy:** "Chuyển sang message là hết lỗi." Lỗi chỉ dời sang consumer: retry, DLQ, message độc vẫn phải thiết kế.

::::deep[Message độc (poison message)]
Một message luôn làm consumer lỗi (dữ liệu hỏng, schema lạ) sẽ bị retry mãi và **chặn cả partition** phía sau nó nếu xử lý tuần tự. Giới hạn số lần retry, rồi chuyển message sang **DLQ** kèm lý do lỗi, alert, và có công cụ xem/sửa/đẩy lại từ DLQ. Phân biệt lỗi tạm thời (DB chậm: retry có backoff) với lỗi vĩnh viễn (parse lỗi: vào DLQ ngay).
::::

::::deep[Ví dụ đặt hàng: bước nào đồng bộ, bước nào bất đồng bộ]
| Bước | Cách | Vì sao |
|---|---|---|
| Kiểm tra user, tồn kho | Đồng bộ (REST/gRPC) có timeout | Phải biết kết quả trước khi tạo đơn |
| Trừ tiền | Đồng bộ, hoặc saga nếu cổng thanh toán chậm | Người dùng chờ kết quả "đã thanh toán" |
| Gửi email, tạo vận đơn, cộng điểm, analytics | Event `OrderPlaced` qua outbox | Làm sau được; thêm consumer mới không phải sửa Order |

Queue và broker đều giao **ít nhất một lần** (at-least-once), không phải "đúng một lần": consumer vẫn phải idempotent.
::::
