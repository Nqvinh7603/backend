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

URL là danh từ số nhiều (`/orders/123/items`), còn hành động do HTTP method nói. Stateless nghĩa là request mang đủ thông tin để instance nào cũng xử lý được.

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
2. Không để lộ tên service trong URL.
3. Session trong heap là vi phạm stateless.

## 1. URL chỉ tài nguyên, HTTP method chỉ hành động

`/getOrdersByUser?id=42` nhét động từ vào đường dẫn, nên thêm một thao tác là phải thêm một URL. Viết theo tài nguyên thì thành `GET /users/42/orders?status=PAID`: đường dẫn chỉ ra đơn hàng của user 42, `GET` nói là đọc.

Thao tác ngoài CRUD thì tạo một tài nguyên con, ví dụ huỷ đơn: `POST /orders/123/cancellation`. URL viết chữ thường, nối từ bằng gạch nối, không có đuôi `.json`.

## 2. Tên service trong URL trói client vào cách chia microservice

Client đang gọi `/order-service/api/orders`. Khi team tách `order-service` làm đôi, URL đó phải đổi và mọi client sửa theo.

Client nên gọi `/orders/123`, còn gateway giữ luật `/orders/**` → `order-service`. Tách hay gộp service thì chỉ sửa luật ở gateway.

## 3. Session trong `HashMap` mất khi request sang instance khác

User đăng nhập ở instance A và session nằm trong heap của A. Request kế tiếp được load balancer đưa sang B, B không có session đó nên trả `401`.

Muốn stateless thì client gửi JWT kèm mỗi request, hoặc lưu session ở Redis dùng chung. Khi đó thêm máy hay restart lúc deploy đều không làm user bị đăng xuất.

## Câu hỏi nối tiếp

- **Thêm nhiều phần tử trong một request thì sao?** Ghi rõ trong tài liệu: lỗi một phần tử là huỷ hết (all-or-nothing), hay vẫn lưu phần hợp lệ.
- **REST có bắt buộc HATEOAS không?** Theo định nghĩa gốc thì có, nhưng hầu hết API thực tế dừng ở tài nguyên, method và status.
- **Bẫy:** Đừng hiểu stateless là app không được lưu gì. App ghi vào database vẫn stateless, vì mọi instance đều đọc được dữ liệu đó.
