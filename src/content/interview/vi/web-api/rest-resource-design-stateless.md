---
title: "Thiết kế URL tài nguyên REST thế nào cho tốt, và stateless trong REST nghĩa là gì?"
level: mid
access: pro
order: 260
subtopic: rest-design
tags: [rest, api-design, stateless]
posts: [thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, offset-vs-keyset-pagination, rest-api-versioning-breaking-changes]
quiz:
  question: "Service lưu session đăng nhập trong một `HashMap` ở heap, chạy 3 instance sau load balancer. Vấn đề là gì?"
  options:
    - "Không sao: REST stateless chỉ nghĩa là không dùng database"
    - "Vi phạm stateless: request rơi sang instance khác là mất session"
    - "Không sao, miễn URL là danh từ số nhiều đúng chuẩn REST"
    - "Chỉ tốn RAM, vì load balancer luôn gửi một user về cùng instance"
  answer: 1
  why: "Stateless nghĩa là mỗi request mang đủ thông tin và instance nào xử lý cũng được. Có database vẫn stateless vì trạng thái ở storage chung; cái vi phạm là session nằm trong heap một instance."
  wrong:
    - "Stateless không cấm database. Nó cấm giữ trạng thái của client trong bộ nhớ riêng của một instance."
    - "Đặt tên URL là chuyện khác. URL đẹp đến đâu thì session trong heap vẫn mất khi request sang instance khác."
    - "Chỉ khi bật sticky session, mà mặc định thì không. Bật rồi thì instance restart hay scale-in vẫn mất session."
---

## Trả lời ngắn

URL là **danh từ số nhiều** (`/orders/123/items`), **hành động là HTTP method**. **Stateless** là mỗi request đủ thông tin, **không có session trong bộ nhớ** một instance.

```mermaid
flowchart TD
  C["request + token"] --> LB["load balancer"]
  LB --> A["instance A"]
  LB --> B["instance B"]
  A --> S["DB, Redis dùng chung"]
  B --> S
```




**3 ý phải nói:**

1. Danh từ số nhiều, lồng 1–2 cấp.
2. Không lộ tên service.
3. Session trong heap là vi phạm.

## 1. Đặt URL thế nào?

Giống địa chỉ nhà: chỉ ra "ở đâu" (`/users/42/orders`), còn "làm gì" là động từ đi kèm (GET, POST).

- `GET /users/42/orders?status=PAID`, không phải `/getOrdersByUser?id=42`.
- Hành động ngoài CRUD: `POST /orders/123/cancellation`.
- Chữ thường, gạch nối, không đuôi `.json`.

## 2. Sao không đặt tên service vào URL?

`/order-service/api/orders` buộc client theo **cách bạn chia microservice**. Tách hay gộp service là URL phải đổi. Gateway route theo tài nguyên (`/orders/**` → order-service) để bên trong tự do thay đổi.

## 3. Stateless giúp scale thế nào?

Không có session dính một instance nên load balancer gửi request tới **instance nào cũng được**: thêm máy và deploy dễ. JWT hoặc session lưu ở Redis đều giữ app stateless. Vi phạm là **lưu session trong `HashMap`** của một instance.

## Câu hỏi nối tiếp

- **Thêm nhiều phần tử một lần?** Chọn rõ all-or-nothing (lỗi là huỷ hết) hay thành công từng phần.
- **REST có bắt buộc HATEOAS?** Không; hầu hết API dừng ở tài nguyên + method + status.
- **Bẫy:** "Stateless nghĩa là app không lưu gì." Có database vẫn stateless; chỉ cấm trạng thái trong bộ nhớ một instance.
