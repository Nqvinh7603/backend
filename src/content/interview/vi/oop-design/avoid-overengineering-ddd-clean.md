---
title: "Khi nào không nên áp dụng DDD hay clean architecture? Giữ kiến trúc đơn giản mà không tự đóng cửa tương lai thế nào?"
level: senior
access: pro
order: 740
subtopic: ddd
tags: [architecture, ddd, trade-off]
posts: [ddd-va-cau-truc-package, kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [domain-model-vs-jpa-entity, functional-vs-non-functional-requirements, architecture-tradeoffs-with-business]
quiz:
  question: "Startup nhỏ, nghiệp vụ chủ yếu CRUD, chưa rõ product-market fit. Thứ nào đáng làm ngay từ đầu?"
  options:
    - "Tách microservice cho từng nghiệp vụ để sau này scale riêng"
    - "Áp đủ DDD chiến thuật: aggregate, domain event cho mọi module"
    - "Interface và mapping riêng cho mọi tầng để sau này dễ thay"
    - "Module hoá theo nghiệp vụ, giữ chiều phụ thuộc rõ trong một monolith"
  answer: 3
  why: "Ranh giới module và chiều phụ thuộc rẻ lúc đầu nhưng khó sửa sau, nên làm ngay. Microservice, DDD chiến thuật hay interface khắp nơi là chi phí lớn có thể thêm sau khi cần."
---

## Trả lời ngắn

**Không áp dụng đầy đủ** DDD hay clean architecture khi nghiệp vụ là **CRUD đơn giản**, sản phẩm còn tìm product-market fit, team nhỏ chưa quen hoặc code sống ngắn, vì chúng **có chi phí** (nhiều lớp, mapping, interface). Giữ đơn giản mà vẫn mở: **module hoá theo nghiệp vụ từ đầu**.

```mermaid
flowchart TD
  Q["Nghiệp vụ phức tạp,<br/>sống lâu?"] -->|"Không: CRUD, prototype"| S["Kiến trúc đơn giản"]
  Q -->|"Có: core domain"| D["DDD chiến thuật"]
  S --> M["Vẫn module hoá<br/>theo nghiệp vụ"]
  D --> M
```

**3 ý phải nói:**

1. **DDD chiến lược** (bounded context, ngôn ngữ chung) gần như luôn đáng; **chiến thuật** chỉ ở **core domain**.
2. **Làm ngay thứ rẻ mà khó sửa sau** (ranh giới module, chiều phụ thuộc); **trì hoãn thứ dễ thêm sau**.
3. **Modular monolith trước**, microservice sau; linh hoạt ở mọi chiều là đắt.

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

## Câu hỏi nối tiếp

- **YAGNI có nghĩa là bỏ qua chất lượng?** Không: test và ranh giới module vẫn cần.
- **Trả lời sao cho có độ chín?** "Tôi không dùng X ở đây vì Y", kèm ví dụ đã đơn giản hoá một hệ thống thiết kế quá tay và số liệu cải thiện (lead time, số file chạm mỗi PR).
- **Bẫy:** "Kiến trúc tốt là linh hoạt cho mọi thay đổi." Linh hoạt ở mọi chiều là đắt; chọn chiều thay đổi có khả năng xảy ra.
