---
title: "Khi nào không nên áp dụng DDD hay clean architecture? Giữ kiến trúc đơn giản mà không tự đóng cửa tương lai thế nào?"
level: senior
access: pro
order: 350
tags: [architecture, ddd, trade-off]
posts: [ddd-va-cau-truc-package, kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [domain-model-vs-jpa-entity, architectural-drivers-nfr, architecture-tradeoffs-with-business]
---

## Trả lời ngắn

Không áp dụng đầy đủ khi nghiệp vụ đơn giản (CRUD, admin tool, báo cáo), sản phẩm còn đang tìm product-market fit, team nhỏ chưa quen, hoặc vòng đời code ngắn (prototype, script migration). DDD chiến thuật và clean architecture có chi phí: nhiều lớp, mapping, interface. Cách giữ đơn giản mà vẫn mở: module hoá theo nghiệp vụ từ đầu, giữ ranh giới rõ và chiều phụ thuộc đúng ở những chỗ quan trọng, trì hoãn quyết định khó đảo ngược.

## Giải thích sâu

### DDD chiến lược vs chiến thuật
- **Chiến lược** (bounded context, ubiquitous language, context map) gần như luôn có ích, chi phí thấp: chỉ là nói chuyện với domain expert và vẽ ranh giới.
- **Chiến thuật** (aggregate, domain event, repository, value object đầy đủ) chỉ đáng ở **core domain** — phần tạo lợi thế cạnh tranh, có quy tắc phức tạp. Supporting/generic subdomain (quản lý user, gửi mail) dùng CRUD hoặc mua sẵn.

### Dấu hiệu over-engineering
- `OrderService` + `OrderServiceImpl` + `OrderUseCase` + `OrderPort` + 3 mapper cho một form CRUD.
- Abstraction cho thứ chưa bao giờ đổi ("lỡ sau này đổi DB").
- Microservices cho team 4 người.

### Đơn giản mà không đóng cửa
| Làm ngay (rẻ, khó sửa sau) | Trì hoãn (đắt, dễ thêm sau) |
|---|---|
| Package-by-feature, module rõ ràng | Tách microservice |
| Không chia sẻ bảng giữa module | Event sourcing, CQRS đầy đủ |
| ID không lộ thứ tự (UUID/ULID) nếu cần | Cache phân tán, sharding |
| Port cho hệ ngoài (payment, mail) | Interface cho service nội bộ |
| API versioning, DTO tách entity | Message broker cho mọi thứ |

Nguyên tắc: phân biệt quyết định "cửa một chiều" (khó đảo ngược: schema dữ liệu, hợp đồng API công khai, ranh giới dữ liệu) cần cân nhắc kỹ, và "cửa hai chiều" làm nhanh rồi sửa. Modular monolith là mặc định tốt: tách ra sau khi ranh giới đã được kiểm chứng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói "tôi không dùng X ở đây vì Y" thể hiện độ chín hơn liệt kê pattern.
- YAGNI không có nghĩa là bỏ qua chất lượng: test, ranh giới module vẫn cần.
- Senior: đưa ví dụ đã đơn giản hoá một hệ thống bị thiết kế quá tay và số liệu cải thiện (lead time, số file chạm mỗi PR).
- **Hiểu lầm thường gặp:** "Kiến trúc tốt là kiến trúc linh hoạt cho mọi thay đổi". Linh hoạt ở mọi chiều là đắt; chọn chiều thay đổi có khả năng xảy ra.
