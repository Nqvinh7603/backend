---
title: "Thiết kế URL tài nguyên REST thế nào cho tốt, và stateless trong REST nghĩa là gì?"
level: mid
access: free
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
---

## Trả lời ngắn

URL là **danh từ số nhiều** mô tả tài nguyên (`/orders/123/items`), **hành động là HTTP method**, lồng tối đa 1–2 cấp. **Stateless** nghĩa là mỗi request mang đủ thông tin để xử lý, **không cần session trong bộ nhớ instance**.

```mermaid
flowchart TD
  C["request + token"] --> LB["load balancer"]
  LB --> A["instance A"]
  LB --> B["instance B"]
  A --> S["DB, Redis dùng chung"]
  B --> S
```

**3 ý phải nói:**

1. Danh từ số nhiều, lồng 1–2 cấp; URL phản ánh nghiệp vụ, **không lộ tên service** nội bộ.
2. Endpoint thêm nhiều phần tử phải chọn rõ **all-or-nothing** (`422` cả lô) hay **partial success** (kết quả từng phần tử).
3. Có database vẫn **stateless** vì trạng thái ở **storage chung**; cái vi phạm là session nằm trong **heap** một instance.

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

## Câu hỏi nối tiếp

- **REST có bắt buộc HATEOAS?** Đó là cấp cao nhất của Richardson Maturity Model; hầu hết API thực tế dừng ở cấp 2 (tài nguyên + method + status).
- **Giữ nhất quán giữa các team?** API style guide và lint OpenAPI (Spectral) có giá trị hơn tranh luận từng endpoint.
- **Lồng sâu `/a/1/b/2/c/3`?** Khó dùng; nếu `c` có id toàn cục thì truy cập thẳng `/c/3`.
- **Bẫy:** "Stateless nghĩa là app không lưu gì." Nó chỉ cấm trạng thái phiên trong bộ nhớ của một instance cụ thể.
