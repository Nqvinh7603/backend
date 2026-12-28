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

Mỗi service lo trọn một năng lực nghiệp vụ, giữ dữ liệu riêng và deploy được một mình. Bên trong gắn kết chặt (cohesion cao), ra ngoài phụ thuộc ít (coupling lỏng).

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

## 1. Chia theo bảng tạo distributed monolith

Một đội chia mỗi bảng thành một service: `orders`, `order_items`, `coupons`, `prices`, `customers`. Tới lúc làm mã giảm giá, họ mở năm pull request và phải deploy cả năm cùng lúc. Đó vẫn là một khối, chỉ thêm mạng ở giữa, gọi là distributed monolith.

Gom theo nghiệp vụ thì đơn hàng, dòng hàng và cách tính giảm giá nằm chung service đặt hàng. Chỉ còn một pull request.

## 2. Kiểm tra ranh giới bằng cohesion và coupling

Hỏi trước: logic của đơn hàng có nằm cùng một chỗ không? Có thì cohesion cao. Nếu một tính năng nhỏ phải sửa ba service, logic đang bị xé ra.

Rồi hỏi tiếp: đổi service thanh toán có phải deploy lại service đặt hàng không? Không phải thì coupling lỏng. Chỗ hay làm nó chặt lại là đọc thẳng bảng của service khác.

## 3. Giữ cho các service deploy riêng được

- Cần dữ liệu của bên khác thì gọi API, hoặc giữ bản sao dựng từ event.
- Hợp đồng (OpenAPI, `.proto`, schema event) có version, thay đổi phải tương thích ngược.
- Lời gọi ra ngoài có timeout, retry có giới hạn và circuit breaker. Consumer phải chịu được message trùng.

## Câu hỏi nối tiếp

- **Hai service lúc nào cũng phải sửa cùng nhau thì sao?** Gộp lại, ranh giới đang sai chỗ.
- **Các service dùng chung thư viện được không?** Thư viện kỹ thuật như logging thì được. Đừng dùng chung entity nghiệp vụ, sửa một field là phải nâng cấp mọi nơi.
- **Bẫy:** Thêm circuit breaker để chữa phụ thuộc chặt thì lỗi bớt lan, nhưng một tính năng vẫn phải sửa năm service.
