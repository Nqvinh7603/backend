---
title: "Thiết kế URL tài nguyên REST thế nào cho tốt, và stateless trong REST nghĩa là gì?"
level: mid
access: free
order: 80
tags: [rest, api-design, stateless]
posts: [thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, rest-api-pagination-offset-vs-cursor, rest-api-versioning-breaking-changes]
---

## Trả lời ngắn

URL là danh từ số nhiều mô tả tài nguyên (`/orders/123/items`), hành động thể hiện bằng HTTP method, quan hệ lồng tối đa 1–2 cấp. URL công khai phản ánh mô hình nghiệp vụ, không lộ cấu trúc nội bộ như tên service. Stateless nghĩa là mỗi request mang đủ thông tin (token, tham số) để server xử lý mà không cần session lưu trong bộ nhớ instance — có database vẫn là stateless, vì trạng thái nằm ở storage chung chứ không nằm ở server xử lý.

## Giải thích sâu

### Quy ước URL
- `GET /users/42/orders?status=PAID` thay vì `/getOrdersByUser?id=42`.
- Hành động không khớp CRUD: mô hình hoá thành tài nguyên con hoặc sub-resource động từ — `POST /orders/123/cancellation` hoặc `POST /orders/123:cancel`.
- Kebab-case, chữ thường, không có đuôi `.json`, id ổn định (UUID/ULID tránh lộ số lượng).

### Không đặt tên service vào URL công khai
`/order-service/api/orders` gắn client với cách bạn chia microservice. Khi tách hoặc gộp service, URL phải đổi. Gateway nên route theo tài nguyên (`/orders/**` → order-service), bên trong tự do tái cấu trúc.

### Endpoint thêm nhiều phần tử
`POST /carts/7/items:batch` hoặc `POST /carts/7/items` nhận mảng. Quyết định quan trọng: **all-or-nothing** (một transaction, lỗi thì `422` toàn bộ) hay **partial success** (trả `207`/`200` với kết quả từng phần tử). Giới hạn kích thước batch (vd 100) và hỗ trợ idempotency key.

### Stateless và scale
Không có sticky session nên LB gửi request tới bất kỳ instance nào, scale ngang và rolling deploy dễ. Token (JWT) hoặc session lưu ở Redis đều giữ app stateless. Cái vi phạm là session/giỏ hàng nằm trong heap của một instance.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: REST có nhất thiết là HATEOAS không? Đó là cấp cao nhất của Richardson Maturity Model; hầu hết API thực tế dừng ở cấp 2 (tài nguyên + method + status).
- Senior: nhắc tính nhất quán giữa các team — một API style guide và lint OpenAPI (Spectral) có giá trị hơn tranh luận từng endpoint.
- Lồng quá sâu `/a/1/b/2/c/3` khó dùng; nếu `c` có id toàn cục thì truy cập trực tiếp `/c/3`.
- **Hiểu lầm thường gặp:** stateless nghĩa là app không lưu gì. Nó chỉ cấm trạng thái phiên trong bộ nhớ của một instance cụ thể.
