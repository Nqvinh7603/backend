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

Ranh giới đi từ nghiệp vụ, không từ bảng hay tầng kỹ thuật: tìm subdomain (event storming), định nghĩa bounded context, mỗi context ban đầu là một service do một đội sở hữu. Mỗi service sở hữu dữ liệu của mình vì database dùng chung biến schema thành hợp đồng ngầm, làm mất khả năng deploy độc lập.

## Giải thích sâu

### Tìm ranh giới

1. Event storming với người hiểu nghiệp vụ: liệt kê domain event (`OrderPlaced`, `PaymentCaptured`), gom theo nhóm ngôn ngữ chung.
2. Mỗi nhóm là một bounded context: trong đó một từ (ví dụ "Product") có đúng một nghĩa.
3. Vẽ context map: ai upstream, ai downstream, quan hệ nào cần anti-corruption layer.

Kiểm tra ranh giới tốt:
- Một thay đổi nghiệp vụ thường chỉ chạm một service.
- Ít transaction xuyên service; nếu luồng nào cũng cần saga dài, ranh giới có thể sai.
- Một đội sở hữu trọn service (code, dữ liệu, on-call).

Tránh tách theo bảng (`user-service`, `address-service`) hay theo tầng (`validation-service`): sinh ra chuỗi gọi dày đặc.

### Database per service

Khi nhiều service đọc ghi chung bảng:
- Đổi một cột phải phối hợp mọi bên → mất deploy độc lập.
- Một service chạy query nặng làm chậm tất cả.
- Không ai thực sự sở hữu invariant của dữ liệu.

Service khác lấy dữ liệu qua API, hoặc giữ bản sao cục bộ cập nhật từ event (chấp nhận trễ vài giây). "Riêng" có thể chỉ là schema hoặc user riêng trên cùng cluster, miễn không ai truy cập trực tiếp dữ liệu của người khác.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Báo cáo cần join dữ liệu nhiều service thì sao?" → read model/CQRS hoặc data warehouse nạp qua CDC.
- Ý Senior: ranh giới phản ánh cấu trúc đội (Conway); context quá lớn thì tách tiếp theo tải hoặc theo đội.
- Nêu kiểm chứng tự động: ArchUnit hoặc module Spring Modulith để chặn truy cập chéo khi còn là modular monolith.
- **Hiểu lầm thường gặp:** service càng nhỏ càng tốt. Quá nhỏ thì thành distributed monolith với hàng chục lời gọi mạng mỗi request.
