---
title: "Thiết kế microservice theo những nguyên tắc nào?"
level: junior
access: free
order: 120
subtopic: boundaries
tags: [microservices, cohesion, coupling, design-principles]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, monolith-vs-microservices-tradeoffs, ddd-bounded-context-integration]
---

## Trả lời ngắn

Ba nguyên tắc nền: mỗi service lo **một năng lực nghiệp vụ** (single responsibility), **gắn kết cao** bên trong (high cohesion) và **phụ thuộc lỏng** ra ngoài (loose coupling). Từ đó suy ra các luật cụ thể: **mỗi service sở hữu dữ liệu riêng**, chỉ nói chuyện qua **API hoặc event**, **deploy độc lập**, và **thiết kế sẵn cho lỗi**.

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

## Tóm tắt

- Một service = một năng lực nghiệp vụ.
- Cohesion cao bên trong, coupling lỏng ra ngoài.
- Dữ liệu riêng, giao tiếp qua API/event, hợp đồng có version.
- Deploy độc lập, thiết kế cho lỗi, quan sát được.

## Câu hỏi nối tiếp

- **Hai service luôn đổi cùng nhau thì sao?** Gộp lại; ranh giới đang đặt sai.
- **Dùng chung thư viện được không?** Thư viện kỹ thuật (logging, client HTTP) thì được; thư viện chứa entity nghiệp vụ thì không.
- **Bẫy:** "Service càng nhỏ càng đúng tinh thần microservices." Kích thước không phải mục tiêu; mục tiêu là đổi và deploy độc lập.

::::deep[Smart endpoints, dumb pipes]
Logic nghiệp vụ nằm trong service, còn kênh truyền (HTTP, Kafka) chỉ chuyển dữ liệu. Ngược lại là kiểu ESB cũ: broker hay gateway chứa luật định tuyến theo nghiệp vụ, biến đổi message, điều phối quy trình. Nó nhanh lúc đầu nhưng biến thành chỗ mọi đội phải xếp hàng sửa. Đặt orchestration nghiệp vụ trong gateway hay trong cấu hình broker là dấu hiệu đang đi lại con đường đó.
::::
