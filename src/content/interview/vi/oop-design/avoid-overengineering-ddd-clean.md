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

CRUD đơn giản hay sản phẩm thử nghiệm chưa cần đủ DDD hay clean architecture, vì mỗi lớp đều tốn công bảo trì. Vẫn nên chia module theo nghiệp vụ từ đầu.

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

## 1. Form CRUD có ba mapper là dấu hiệu over-engineering

Giả sử cần thêm field `note` vào một form chỉ có thêm, sửa, xoá đơn hàng. Phía sau form là `OrderService`, `OrderServiceImpl`, `OrderPort` và ba mapper, nên field phải khai lại qua từng lớp dù không có quy tắc nghiệp vụ nào.

Interface viết phòng khi đổi DB, microservice cho team bốn người cũng vậy.

## 2. DDD chiến lược và DDD chiến thuật có chi phí khác nhau

Phần chiến lược gồm ranh giới nghiệp vụ và ngôn ngữ chung với người làm nghiệp vụ. Nó ít tốn code nên gần như luôn đáng làm.

Phần chiến thuật gồm aggregate, value object, domain event. Chỉ dùng ở core domain có quy tắc phức tạp, ví dụ duyệt khoản vay. Quản lý user, gửi mail thì viết CRUD hoặc dùng dịch vụ có sẵn.

## 3. Ranh giới module làm ngay, microservice để sau

Vài việc lúc đầu rất rẻ nhưng để lâu thì khó sửa:

- chia package theo nghiệp vụ, module này không đọc bảng của module kia;
- tách DTO khỏi entity;
- đặt port trước hệ ngoài như thanh toán, mail.

Microservice, CQRS, event sourcing, sharding thì đắt và thêm sau được. Module nào cần scale riêng thì tách ra sau.

## Câu hỏi nối tiếp

- **YAGNI là bỏ qua chất lượng?** Không: test và ranh giới module vẫn cần.
- **Quyết định nào phải nghĩ kỹ?** Thứ khó đảo ngược: schema dữ liệu, API công khai.
- **Bẫy:** Làm kiến trúc linh hoạt cho mọi thay đổi thì tốn công cho cả những thứ không bao giờ tới. Chỉ chuẩn bị cho thay đổi dễ xảy ra.
