---
title: "Thiết kế URL tài nguyên REST thế nào cho tốt, và stateless trong REST nghĩa là gì?"
level: mid
access: free
order: 260
subtopic: rest-design
tags: [rest, api-design, stateless]
posts: [thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http-methods-get-post-put-delete, offset-vs-keyset-pagination, rest-api-versioning-breaking-changes]
---

## Trả lời ngắn

URL là **danh từ số nhiều** mô tả tài nguyên (`/orders/123/items`), **hành động thể hiện bằng HTTP method**, lồng tối đa 1–2 cấp. URL công khai phản ánh mô hình nghiệp vụ, **không lộ cấu trúc nội bộ** như tên service. **Stateless** nghĩa là mỗi request mang đủ thông tin (token, tham số) để xử lý mà **không cần session trong bộ nhớ instance**; có database vẫn là stateless, vì trạng thái nằm ở storage chung.

## 1. Quy ước URL?

- `GET /users/42/orders?status=PAID` thay vì `/getOrdersByUser?id=42`.
- **Hành động không khớp CRUD**: mô hình hoá thành tài nguyên con hoặc động từ con: `POST /orders/123/cancellation` hoặc `POST /orders/123:cancel`.
- Kebab-case, chữ thường, không đuôi `.json`, id ổn định (UUID/ULID tránh lộ số lượng).

## 2. Sao không đặt tên service vào URL?

`/order-service/api/orders` gắn client với **cách bạn chia microservice**. Tách hay gộp service là URL phải đổi. Gateway route theo tài nguyên (`/orders/**` → order-service), bên trong tự do tái cấu trúc.

## 3. Endpoint thêm nhiều phần tử thiết kế sao?

`POST /carts/7/items:batch` hoặc `POST /carts/7/items` nhận mảng. Quyết định quan trọng:

| Kiểu | Hành vi | Response |
|---|---|---|
| All-or-nothing | Một transaction, lỗi là huỷ hết | `422` cho cả lô |
| Partial success | Từng phần tử độc lập | `207`/`200` kèm kết quả từng phần tử |

Giới hạn kích thước lô (ví dụ 100) và hỗ trợ idempotency key.

## 4. Stateless giúp scale thế nào?

Không có sticky session nên LB gửi request tới **bất kỳ instance nào**: scale ngang và rolling deploy dễ. JWT hoặc session lưu ở Redis đều giữ app stateless. Cái vi phạm là **session/giỏ hàng nằm trong heap** của một instance.

## Tóm tắt

- Danh từ số nhiều, hành động là HTTP method.
- Lồng 1–2 cấp; không lộ tên service.
- Batch: chọn rõ all-or-nothing hay partial success.
- Stateless: không giữ trạng thái phiên trong bộ nhớ instance.

## Câu hỏi nối tiếp

- **REST có bắt buộc HATEOAS?** Đó là cấp cao nhất của Richardson Maturity Model; hầu hết API thực tế dừng ở cấp 2 (tài nguyên + method + status).
- **Giữ nhất quán giữa các team?** API style guide và lint OpenAPI (Spectral) có giá trị hơn tranh luận từng endpoint.
- **Lồng sâu `/a/1/b/2/c/3`?** Khó dùng; nếu `c` có id toàn cục thì truy cập thẳng `/c/3`.
- **Bẫy:** "Stateless nghĩa là app không lưu gì." Nó chỉ cấm trạng thái phiên trong bộ nhớ của một instance cụ thể.
