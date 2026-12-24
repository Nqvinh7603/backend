---
title: "Khi nào không nên áp dụng DDD hay clean architecture? Giữ kiến trúc đơn giản mà không tự đóng cửa tương lai thế nào?"
level: senior
access: pro_only
order: 840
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
  wrong:
    - "Microservice thêm chi phí deploy và vận hành rất lớn, trong khi chưa biết phần nào cần scale."
    - "CRUD gần như không có quy tắc để aggregate hay domain event bảo vệ, nên chỉ thêm lớp và code."
    - "Interface một implementation và mapping lặp ở mọi tầng là chi phí thật, đổi lấy một lần thay hiếm khi xảy ra."
---

## Trả lời ngắn

**Đừng áp đủ DDD hay clean architecture** cho CRUD đơn giản hay sản phẩm còn thử nghiệm: chúng tốn nhiều lớp. **Chỉ module hoá theo nghiệp vụ từ đầu**.

```mermaid
flowchart TD
  Q["Nghiệp vụ phức tạp,<br/>sống lâu?"] -->|"Không: CRUD, prototype"| S["Kiến trúc đơn giản"]
  Q -->|"Có: core domain"| D["DDD chiến thuật"]
  S --> M["Vẫn module hoá<br/>theo nghiệp vụ"]
  D --> M
```

**3 ý phải nói:**

1. DDD chiến thuật chỉ dùng ở core domain.
2. Làm ngay thứ rẻ mà khó sửa sau.
3. Modular monolith trước, microservice sau.

## 1. Over-engineering trông thế nào?

Giống xây móng nhà 20 tầng cho một ki-ốt bán nước: tốn mà không dùng tới.
- `OrderService` + `OrderServiceImpl` + `OrderPort` + 3 mapper **cho một form CRUD**.
- Thêm interface "lỡ sau này đổi DB" mà không bao giờ đổi.
- Microservice cho team 4 người.

## 2. DDD nào đáng làm?

| Phần | Gồm | Khi nào |
|---|---|---|
| Chiến lược | ranh giới nghiệp vụ, ngôn ngữ chung với nghiệp vụ | gần như luôn đáng, chi phí thấp |
| Chiến thuật | aggregate, domain event, value object | chỉ ở **core domain** quy tắc phức tạp |

Phần phụ như quản lý user, gửi mail: CRUD hoặc dùng sẵn.

## 3. Đơn giản mà không tự đóng cửa thế nào?

| Làm ngay (rẻ, khó sửa sau) | Để sau (đắt, dễ thêm sau) |
|---|---|
| Chia package theo nghiệp vụ | Tách microservice |
| Không dùng chung bảng giữa module | Event sourcing, CQRS |
| Port cho hệ ngoài (thanh toán, mail) | Interface cho mọi service nội bộ |
| DTO tách khỏi entity | Cache phân tán, sharding |

## Câu hỏi nối tiếp

- **YAGNI là bỏ qua chất lượng?** Không: test và ranh giới module vẫn cần.
- **Quyết định nào phải nghĩ kỹ?** Thứ khó đảo ngược: schema dữ liệu, API công khai.
- **Bẫy:** "Kiến trúc tốt là linh hoạt cho mọi thay đổi." Linh hoạt mọi chiều rất đắt; chỉ chuẩn bị cho thay đổi có khả năng xảy ra.
