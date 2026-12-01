---
title: "Bạn xác định ranh giới microservice thế nào, vì sao mỗi service nên có database riêng, và cách đó sinh ra vấn đề gì?"
level: mid
access: free
order: 130
subtopic: boundaries
tags: [microservices, ddd, bounded-context, database]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, strangler-fig-monolith-migration, sync-vs-async-service-communication]
quiz:
  question: "Service báo cáo cần dữ liệu đơn hàng nên đọc thẳng bảng `orders` của service đặt hàng. Vấn đề chính là gì?"
  options:
    - "Schema thành hợp đồng ngầm: đổi cột là vỡ bên kia, mất deploy độc lập"
    - "Không sao nếu chỉ đọc, chỉ ghi chéo mới phá ranh giới service"
    - "Chỉ chậm hơn gọi API, ngoài ra không có rủi ro thiết kế nào"
    - "Chỉ sai khi hai service viết bằng hai ngôn ngữ khác nhau"
  answer: 0
  why: "Đọc chéo cũng biến schema thành hợp đồng ngầm, nên đội đặt hàng không đổi bảng được mà không hỏi ai. Dữ liệu chéo phải đi qua API hoặc bản sao dựng từ event."
---

## Trả lời ngắn

Ranh giới đi từ **nghiệp vụ**, không từ bảng hay tầng kỹ thuật: **event storming** tìm **bounded context**, mỗi context là một service **do một đội sở hữu**. Mỗi service **sở hữu dữ liệu của mình**, vì DB dùng chung biến schema thành **hợp đồng ngầm** và mất deploy độc lập.

```mermaid
flowchart TD
  E["Event storming với nghiệp vụ"] --> B["Bounded context"]
  B --> S["Một service, một đội"]
  S --> D["DB riêng của service"]
  D -->|"service khác cần dữ liệu"| A["API hoặc bản sao từ event"]
```

**3 ý phải nói:**

1. Ranh giới theo **nghiệp vụ**: **event storming → bounded context**; không tách theo bảng hay theo tầng kỹ thuật.
2. **Database per service**: không ai đọc ghi thẳng bảng của người khác; dữ liệu chéo qua **API hoặc bản sao từ event**.
3. Cái giá: **saga** thay transaction xuyên service, **read model** thay join, chấp nhận **nhất quán cuối cùng**.

## 1. Tìm ranh giới thế nào?

1. **Event storming** với người hiểu nghiệp vụ: liệt kê domain event (`OrderPlaced`, `PaymentCaptured`), gom theo nhóm ngôn ngữ chung.
2. Mỗi nhóm là một **bounded context** (ngữ cảnh giới hạn): trong đó một từ như "Product" có **đúng một nghĩa**.
3. Vẽ **context map**: ai upstream, ai downstream, chỗ nào cần anti-corruption layer (lớp chống "nhiễm" mô hình của bên kia).

## 2. Ranh giới tốt có dấu hiệu gì?

- Một thay đổi nghiệp vụ thường **chỉ chạm một service**.
- **Ít transaction xuyên service**; luồng nào cũng cần saga dài thì ranh giới có thể sai.
- **Một đội sở hữu trọn** service: code, dữ liệu, on-call.
- Tránh tách theo bảng (`user-service`, `address-service`) hay theo tầng (`validation-service`): sinh chuỗi gọi dày đặc.

## 3. Vì sao không dùng chung database?

| Khi dùng chung bảng | Hệ quả |
|---|---|
| Đổi một cột | Phải phối hợp mọi bên → mất deploy độc lập |
| Một service chạy query nặng | Mọi service chậm theo |
| Ai cũng ghi được | Không ai thực sự sở hữu invariant |

## 4. Service khác lấy dữ liệu thế nào?

- Qua **API**, hoặc giữ **bản sao cục bộ** cập nhật từ event (chấp nhận trễ vài giây).
- "Riêng" có thể chỉ là **schema hoặc user riêng** trên cùng cluster, miễn không ai truy cập trực tiếp dữ liệu của người khác.

## 5. Database riêng sinh ra vấn đề gì?

| Vấn đề | Cách xử lý thường dùng |
|---|---|
| Không còn transaction xuyên service | **Saga** + compensation; gửi event qua **outbox** |
| Không join được giữa hai DB | API composition, **read model** dựng từ event (CQRS) |
| Dữ liệu trùng, lệch tạm thời | Chấp nhận nhất quán cuối cùng, có một bên là nguồn chuẩn |
| Không có foreign key xuyên service | Kiểm ở tầng ứng dụng, xử lý event "đã xoá" |
| Báo cáo toàn hệ thống | CDC đẩy về data warehouse |

## Câu hỏi nối tiếp

- **Báo cáo cần join nhiều service?** Read model/CQRS, hoặc data warehouse nạp qua CDC.
- **Ranh giới liên quan tới đội thế nào?** Phản ánh cấu trúc đội (luật Conway); context quá lớn thì tách tiếp theo tải hoặc theo đội.
- **Bẫy:** "Service càng nhỏ càng tốt." Quá nhỏ thì thành distributed monolith với hàng chục lời gọi mạng mỗi request.

::::deep[Kiểm chứng ranh giới tự động khi còn là modular monolith]
Trước khi tách thành service, giữ ranh giới bằng máy: **ArchUnit** viết test "package `order` không được import `payment.internal`", hoặc **Spring Modulith** khai báo module và kiểm tra truy cập chéo, kèm test cho từng module. Khi ranh giới đã đứng vững vài tháng mà không bị vi phạm, tách module thành service ít rủi ro hơn nhiều.
::::

::::deep[Ví dụ: đặt hàng khi đơn và tồn kho ở hai database]
Monolith chỉ cần một transaction: tạo đơn + trừ kho. Khi tách:

1. `order-service` ghi đơn trạng thái `PENDING` **và** bản ghi outbox `OrderPlaced` trong **cùng một transaction** của DB order.
2. Relay (Debezium hoặc job đọc bảng outbox) đẩy event lên Kafka.
3. `inventory-service` giữ hàng, ghi kết quả kèm outbox `StockReserved` hoặc `StockRejected`; xử lý idempotent theo `orderId`.
4. `order-service` nhận event, chuyển đơn sang `CONFIRMED` hoặc `CANCELLED`.

Người dùng thấy đơn "đang xử lý" vài trăm mili giây: đó là cái giá nhìn thấy được của database per service, và cần được thống nhất với product từ đầu.
::::
