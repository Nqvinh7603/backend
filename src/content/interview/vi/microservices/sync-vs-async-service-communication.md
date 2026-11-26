---
title: "Khi nào service gọi nhau đồng bộ, khi nào bất đồng bộ qua message?"
level: mid
access: free
order: 30
tags: [microservices, messaging, cqrs]
posts: [microservices-ranh-gioi-service, tich-hop-api-ben-thu-ba]
related: [kafka-dual-write-outbox, circuit-breaker-bulkhead-cascading-failure, webhook-handler-security-ordering]
---

## Trả lời ngắn

Đồng bộ (REST/gRPC) khi bên gọi cần kết quả ngay để trả lời người dùng và thao tác ngắn. Bất đồng bộ (Kafka, RabbitMQ, webhook) khi việc có thể làm sau, mất lâu, hoặc nhiều bên cần biết cùng một sự kiện. Bất đồng bộ giảm coupling về thời gian: service nhận chết thì message vẫn chờ, nhưng đổi lại là eventual consistency và phải xử lý trùng, lệch thứ tự.

## Giải thích sâu

| | Đồng bộ | Bất đồng bộ |
|---|---|---|
| Coupling | Hai bên phải cùng sống | Chỉ cần broker sống |
| Độ trễ | Cộng dồn theo chuỗi gọi | Trả lời nhanh, xử lý sau |
| Lỗi | Lan ngược lên bên gọi | Retry trong consumer, DLQ |
| Nhất quán | Đọc được kết quả ngay | Eventual, cần idempotency |
| Debug | Dễ theo một request | Cần tracing qua message |

Availability của chuỗi đồng bộ là tích: 4 service mỗi cái 99,9% → khoảng 99,6%.

### Màn hình cần dữ liệu từ 4 service

Thay vì gọi 4 service đồng bộ mỗi request, dựng **read model (CQRS)**: một service nghe event của 4 service, lưu bảng đã gộp sẵn cho màn hình, trả trong một query. Đổi lại dữ liệu trễ vài giây và phải chống event trùng/lệch thứ tự bằng version. Phần nào cần dữ liệu tức thời (tồn kho, giá) thì gọi đồng bộ riêng với timeout và fallback.

### Tác vụ dài phía bên thứ ba

Ví dụ eKYC trả kết quả sau 5–60 giây: không giữ request người dùng 60 giây (giữ thread, timeout ở load balancer). Tạo yêu cầu qua queue + worker với idempotency key, nhận kết quả qua webhook, có job hỏi trạng thái cho yêu cầu treo; frontend thấy "đang xác minh" và polling/SSE vào backend của mình.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Ghi DB rồi publish event, crash ở giữa thì sao?" → transactional outbox.
- Phân biệt command (gửi tới một bên, mong kết quả) và event (thông báo sự việc đã xảy ra, ai quan tâm thì nghe).
- Ý Senior: async không xoá coupling về schema; cần schema registry hoặc versioning cho event.
- **Hiểu lầm thường gặp:** chuyển sang message là hết lỗi. Lỗi chỉ dời sang consumer: retry, DLQ, message độc vẫn phải thiết kế.
