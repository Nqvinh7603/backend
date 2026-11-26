---
title: "Monolith và microservices khác nhau thế nào, khi nào nên tách?"
level: junior
access: free
order: 10
tags: [microservices, monolith, architecture]
posts: [microservices-ranh-gioi-service]
related: [microservice-boundaries-database-per-service, strangler-fig-monolith-migration, sync-vs-async-service-communication]
---

## Trả lời ngắn

Monolith là một ứng dụng deploy một khối, gọi nhau bằng method call và dùng chung một transaction. Microservices chia hệ thống thành các service nhỏ deploy độc lập, mỗi service sở hữu dữ liệu riêng và gọi nhau qua mạng. Tách khi nhiều đội cần deploy độc lập hoặc các phần có nhu cầu scale khác nhau, không phải vì "hiện đại hơn".

## Giải thích sâu

| Tiêu chí | Monolith | Microservices |
|---|---|---|
| Deploy | Một artifact | Mỗi service một pipeline |
| Gọi nhau | Method call, nano giây | HTTP/gRPC/message, mili giây, có thể lỗi |
| Transaction | ACID trong một DB | Saga, outbox, eventual consistency |
| Scale | Scale cả khối | Scale riêng phần nóng |
| Vận hành | Đơn giản | Cần discovery, tracing, CI/CD, on-call cho từng service |

Microservices đổi độ phức tạp trong code lấy độ phức tạp phân tán: mạng chậm và lỗi, dữ liệu trễ, debug qua nhiều service. Lợi ích thật là **tự chủ của đội** (đổi và deploy không cần chờ ai) và **cô lập lỗi/scale**.

Lựa chọn hợp lý cho đa số dự án mới: **modular monolith** với ranh giới module rõ ràng (package riêng, không truy cập bảng của nhau), sau đó tách module thành service khi có lý do đo được.

### Distributed monolith

Trạng thái tệ nhất: tách thành nhiều service nhưng vẫn ràng buộc chặt. Dấu hiệu: một tính năng phải deploy nhiều service cùng lúc theo thứ tự, service đọc bảng của nhau, chuỗi gọi đồng bộ dài, thư viện chung chứa entity. Cách sửa: gộp các service luôn đổi cùng nhau, chuyển giao tiếp sang event, mỗi service sở hữu dữ liệu, thêm contract test.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu lý do tổ chức (Conway's law, số đội) trước lý do kỹ thuật; đó là điểm ghi điểm ở cấp Senior.
- Hỏi tiếp hay gặp: "Dấu hiệu distributed monolith là gì?", "Bạn tách monolith đang chạy thế nào?".
- Nhắc chi phí vận hành cụ thể: tracing, centralized logging, service mesh hoặc gateway, mỗi service một on-call.
- **Hiểu lầm thường gặp:** microservices tự động giúp hệ thống nhanh hơn. Thực tế mỗi hop mạng thêm độ trễ và điểm lỗi.
