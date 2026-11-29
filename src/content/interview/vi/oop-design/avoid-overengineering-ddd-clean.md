---
title: "Khi nào không nên áp dụng DDD hay clean architecture? Giữ kiến trúc đơn giản mà không tự đóng cửa tương lai thế nào?"
level: senior
access: pro
order: 650
subtopic: architecture
tags: [architecture, ddd, trade-off]
posts: [ddd-va-cau-truc-package, kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [domain-model-vs-jpa-entity, functional-vs-non-functional-requirements, architecture-tradeoffs-with-business]
---

## Trả lời ngắn

**Không áp dụng đầy đủ** khi nghiệp vụ đơn giản (CRUD, admin tool, báo cáo), sản phẩm còn đang tìm product-market fit, team nhỏ chưa quen, hoặc code sống ngắn (prototype, script migration). DDD chiến thuật và clean architecture **có chi phí**: nhiều lớp, mapping, interface. Giữ đơn giản mà vẫn mở: **module hoá theo nghiệp vụ từ đầu**, giữ **ranh giới và chiều phụ thuộc đúng ở chỗ quan trọng**, **trì hoãn quyết định dễ thêm sau**.

## 1. DDD chiến lược khác chiến thuật thế nào?

| Tiêu chí | Chiến lược | Chiến thuật |
|---|---|---|
| Gồm | bounded context, ubiquitous language (ngôn ngữ chung), context map | aggregate, domain event, repository, value object |
| Chi phí | thấp: nói chuyện với domain expert, vẽ ranh giới | cao: nhiều lớp, mapping |
| Áp dụng | gần như luôn có ích | chỉ ở **core domain** có quy tắc phức tạp |

Supporting/generic subdomain (quản lý user, gửi mail): dùng CRUD hoặc mua sẵn.

## 2. Dấu hiệu over-engineering?

- `OrderService` + `OrderServiceImpl` + `OrderUseCase` + `OrderPort` + 3 mapper **cho một form CRUD**.
- Abstraction cho thứ chưa bao giờ đổi ("lỡ sau này đổi DB").
- Microservices cho team 4 người.

## 3. Đơn giản mà không tự đóng cửa thế nào?

| Làm ngay (rẻ, khó sửa sau) | Trì hoãn (đắt, dễ thêm sau) |
|---|---|
| Package-by-feature, module rõ ràng | Tách microservice |
| Không chia sẻ bảng giữa module | Event sourcing, CQRS đầy đủ |
| ID không lộ thứ tự (UUID/ULID) nếu cần | Cache phân tán, sharding |
| Port cho hệ ngoài (payment, mail) | Interface cho service nội bộ |
| API versioning, DTO tách entity | Message broker cho mọi thứ |

## 4. Quyết định nào cần cân nhắc kỹ?

- **Cửa một chiều** (khó đảo ngược): schema dữ liệu, hợp đồng API công khai, ranh giới dữ liệu. Nghĩ kỹ.
- **Cửa hai chiều**: làm nhanh rồi sửa.
- **Modular monolith** là mặc định tốt: tách service sau khi ranh giới đã được kiểm chứng.

## Tóm tắt

- DDD chiến lược gần như luôn đáng; chiến thuật chỉ ở core domain.
- CRUD đơn giản không cần năm lớp.
- Làm ngay thứ rẻ mà khó sửa sau; trì hoãn thứ đắt mà dễ thêm sau.
- Modular monolith trước, microservice sau.

## Câu hỏi nối tiếp

- **YAGNI có nghĩa là bỏ qua chất lượng?** Không: test và ranh giới module vẫn cần.
- **Trả lời sao cho có độ chín?** "Tôi không dùng X ở đây vì Y", kèm ví dụ đã đơn giản hoá một hệ thống thiết kế quá tay và số liệu cải thiện (lead time, số file chạm mỗi PR).
- **Bẫy:** "Kiến trúc tốt là linh hoạt cho mọi thay đổi." Linh hoạt ở mọi chiều là đắt; chọn chiều thay đổi có khả năng xảy ra.
