---
title: "Thiết kế microservice theo những nguyên tắc nào?"
level: junior
access: free
order: 120
subtopic: boundaries
tags: [microservices, cohesion, coupling, design-principles]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, monolith-vs-microservices-tradeoffs, ddd-bounded-context-integration]
quiz:
  question: "Đội tách mỗi bảng DB thành một service; giờ thêm một tính năng phải sửa và deploy cùng lúc 5 service. Đây là dấu hiệu gì?"
  options:
    - "Thiết kế tốt: service càng nhỏ càng đúng tinh thần microservices"
    - "Distributed monolith: chia theo bảng thay vì theo năng lực nghiệp vụ"
    - "Bình thường, chỉ cần một pipeline deploy cả 5 service cùng lúc"
    - "Thiếu circuit breaker nên 5 service mới phụ thuộc nhau như vậy"
  answer: 1
  why: "Một service nên lo một năng lực nghiệp vụ; chia theo bảng làm một tính năng trải qua nhiều service và mất deploy độc lập. Circuit breaker chống lỗi lan, không sửa được ranh giới sai."
---

## Trả lời ngắn

Mỗi service lo **một năng lực nghiệp vụ**, **gắn kết cao** bên trong (high cohesion) và **phụ thuộc lỏng** ra ngoài (loose coupling). Từ đó ra các luật cụ thể: **dữ liệu riêng**, nói chuyện qua **API hoặc event**, **deploy độc lập**, **thiết kế sẵn cho lỗi**.

```mermaid
flowchart TD
  P["Một năng lực nghiệp vụ"] --> C["Cohesion cao bên trong"]
  P --> L["Coupling lỏng ra ngoài"]
  L --> D["DB riêng, API hoặc event"]
  L --> I["Deploy độc lập"]
  L --> F["Thiết kế sẵn cho lỗi"]
```

**3 ý phải nói:**

1. Một service = **một năng lực nghiệp vụ** (đặt hàng, thanh toán), không phải một bảng; chia quá nhỏ sinh **distributed monolith**.
2. **Cohesion cao** bên trong, **coupling lỏng** ra ngoài: dữ liệu riêng, giao tiếp qua **API/event**, hợp đồng **có version**.
3. **Deploy độc lập**, **thiết kế cho lỗi** (timeout, circuit breaker, consumer idempotent) và **quan sát được** ngay từ ngày đầu.

## 1. "Một việc" là việc cỡ nào?

- Một **năng lực nghiệp vụ** (đặt hàng, thanh toán, vận chuyển), không phải một bảng hay một thao tác CRUD.
- Quá nhỏ ("service tính thuế", "service gửi email cho đơn") sinh ra chuỗi gọi dài và distributed monolith.

```java
// Sai: OrderService làm việc của ba service khác
void placeOrder(Order o) {
    validateUser(o);      // việc của User
    chargeCard(o);        // việc của Payment
    sendEmail(o);         // việc của Notification
    orders.save(o);
}
```

## 2. Cohesion và coupling khác nhau thế nào?

| | High cohesion | Loose coupling |
|---|---|---|
| Nói về | Bên trong một service | Quan hệ giữa các service |
| Dấu hiệu tốt | Logic của đơn hàng (tạo, huỷ, tính tổng) nằm cùng chỗ | Đổi Payment không phải deploy lại Order |
| Dấu hiệu xấu | Một tính năng phải sửa ba service | Đọc thẳng bảng của service khác |

## 3. Những luật cụ thể nào đi theo?

- **Database per service**: không ai khác đọc bảng của bạn; cần dữ liệu thì gọi API hoặc giữ bản sao từ event.
- **Hợp đồng rõ và có version**: OpenAPI, `.proto`, schema event; thay đổi phải tương thích ngược.
- **Deploy độc lập**: mỗi service một pipeline; cần deploy cùng nhau là có vấn đề.
- **Thiết kế cho lỗi**: timeout, retry có giới hạn, circuit breaker, consumer idempotent.
- **Quan sát được**: log có `traceId`, metric, health check ngay từ ngày đầu.
- **Đội sở hữu service**: một đội chịu trách nhiệm từ code tới vận hành.

## Câu hỏi nối tiếp

- **Hai service luôn đổi cùng nhau thì sao?** Gộp lại; ranh giới đang đặt sai.
- **Dùng chung thư viện được không?** Thư viện kỹ thuật (logging, client HTTP) thì được; thư viện chứa entity nghiệp vụ thì không.
- **Bẫy:** "Service càng nhỏ càng đúng tinh thần microservices." Kích thước không phải mục tiêu; mục tiêu là đổi và deploy độc lập.

::::deep[Smart endpoints, dumb pipes]
Logic nghiệp vụ nằm trong service, còn kênh truyền (HTTP, Kafka) chỉ chuyển dữ liệu. Ngược lại là kiểu ESB cũ: broker hay gateway chứa luật định tuyến theo nghiệp vụ, biến đổi message, điều phối quy trình. Nó nhanh lúc đầu nhưng biến thành chỗ mọi đội phải xếp hàng sửa. Đặt orchestration nghiệp vụ trong gateway hay trong cấu hình broker là dấu hiệu đang đi lại con đường đó.
::::
