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
  wrong:
    - "Thước đo là deploy độc lập, không phải kích cỡ. Service nhỏ mà phải deploy 5 cái cùng lúc là đã chia sai."
    - "Pipeline chung chỉ che triệu chứng. 5 service vẫn phải đổi cùng nhau, tức vẫn là một khối."
    - "Circuit breaker chặn lỗi lan lúc chạy. Phụ thuộc ở đây nằm trong thiết kế: một tính năng trải trên 5 service."
---

## Trả lời ngắn

Mỗi service lo **một năng lực nghiệp vụ**, **gắn kết chặt** bên trong, **phụ thuộc lỏng** ra ngoài: **dữ liệu riêng**, **deploy độc lập**.

```mermaid
flowchart TD
  P["Một năng lực nghiệp vụ"] --> C["Cohesion cao bên trong"]
  P --> L["Coupling lỏng ra ngoài"]
  L --> D["DB riêng, API hoặc event"]
  L --> I["Deploy độc lập"]
  L --> F["Thiết kế sẵn cho lỗi"]
```

**3 ý phải nói:**

1. Không chia theo bảng.
2. Deploy cùng nhau là sai ranh giới.
3. Thiết kế cho lỗi từ ngày đầu.

## 1. "Một việc" là việc cỡ nào?

Giống quán ăn: bếp, thu ngân, giao hàng mỗi bên tự làm trọn phần mình.

- Một service là **một năng lực nghiệp vụ**, không phải một bảng hay một thao tác CRUD.
- Chia mỗi bảng một service thì một tính năng phải sửa và deploy 5 service cùng lúc: đó là **distributed monolith**.

## 2. Cohesion và coupling khác nhau thế nào?

| | Cohesion cao | Coupling lỏng |
|---|---|---|
| Nói về | bên trong một service | quan hệ giữa các service |
| Dấu hiệu tốt | logic đơn hàng nằm cùng chỗ | đổi Payment không phải deploy Order |
| Dấu hiệu xấu | một tính năng sửa ba service | đọc thẳng bảng của service khác |

## 3. Những luật cụ thể nào đi theo?

- **DB riêng**: cần dữ liệu thì gọi API hoặc giữ bản sao từ event.
- **Hợp đồng có version**: OpenAPI, `.proto`, schema event; thay đổi phải tương thích ngược.
- **Thiết kế cho lỗi**: timeout, retry có giới hạn, circuit breaker, consumer idempotent.

## Câu hỏi nối tiếp

- **Hai service luôn đổi cùng nhau thì sao?** Gộp lại; ranh giới đang sai.
- **Dùng chung thư viện được không?** Thư viện kỹ thuật thì được; thư viện chứa entity nghiệp vụ thì không.
- **Bẫy:** "Có circuit breaker là hết phụ thuộc chặt." Breaker chống lỗi lan, không sửa được ranh giới sai.
