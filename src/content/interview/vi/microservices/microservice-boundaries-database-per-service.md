---
title: "Bạn xác định ranh giới microservice thế nào, và vì sao mỗi service nên có database riêng?"
level: mid
access: free
order: 20
tags: [microservices, ddd, bounded-context, database]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, strangler-fig-monolith-migration, sync-vs-async-service-communication]
---

## Trả lời ngắn

Ranh giới đi từ **nghiệp vụ**, không từ bảng hay tầng kỹ thuật: tìm subdomain (**event storming**), định nghĩa **bounded context**, mỗi context ban đầu là một service **do một đội sở hữu**. Mỗi service **sở hữu dữ liệu của mình**, vì database dùng chung biến schema thành **hợp đồng ngầm**, làm mất khả năng deploy độc lập.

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

## Tóm tắt

- Ranh giới theo nghiệp vụ: event storming → bounded context.
- Một đội sở hữu trọn một service.
- Database per service: không ai đọc ghi thẳng bảng của người khác.
- Dữ liệu chéo qua API hoặc bản sao từ event.

## Câu hỏi nối tiếp

- **Báo cáo cần join nhiều service?** Read model/CQRS, hoặc data warehouse nạp qua CDC.
- **Ranh giới liên quan tới đội thế nào?** Phản ánh cấu trúc đội (luật Conway); context quá lớn thì tách tiếp theo tải hoặc theo đội.
- **Bẫy:** "Service càng nhỏ càng tốt." Quá nhỏ thì thành distributed monolith với hàng chục lời gọi mạng mỗi request.

::::deep[Kiểm chứng ranh giới tự động khi còn là modular monolith]
Trước khi tách thành service, giữ ranh giới bằng máy: **ArchUnit** viết test "package `order` không được import `payment.internal`", hoặc **Spring Modulith** khai báo module và kiểm tra truy cập chéo, kèm test cho từng module. Khi ranh giới đã đứng vững vài tháng mà không bị vi phạm, tách module thành service ít rủi ro hơn nhiều.
::::
