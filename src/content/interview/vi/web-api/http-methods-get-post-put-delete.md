---
title: "Các HTTP method GET, POST, PUT, PATCH, DELETE dùng khi nào?"
level: junior
access: free
order: 210
subtopic: rest-design
tags: [http, rest, methods]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, put-vs-patch-rest-api, http-status-codes-rest-api]
quiz:
  question: "Nút Xuất báo cáo gọi `GET /reports/export` để tạo một job export mới. Vấn đề là gì?"
  options:
    - "GET không mang được tham số nên không truyền được bộ lọc"
    - "Không sao, GET và POST chỉ khác nhau về cú pháp"
    - "GET luôn bị CORS chặn nên không gọi được từ browser"
    - "GET phải không có side effect: prefetch, crawler hay retry có thể tạo job thừa"
  answer: 3
  why: "Hạ tầng coi GET là an toàn nên tự prefetch, cache, retry, và mỗi lần như vậy lại tạo job. Tham số vẫn đi được qua query string; việc có side effect thì dùng POST."
  wrong:
    - "GET mang tham số qua query string được, ví dụ `?from=...&status=...`, nên bộ lọc không phải vấn đề."
    - "Khác cả ngữ nghĩa: GET được coi là an toàn nên browser, proxy và crawler tự cache, prefetch, retry."
    - "CORS không chặn GET: cùng origin thì không áp dụng, khác origin thì GET đơn giản vẫn được gửi đi."
---

## Trả lời ngắn

**GET** đọc, **POST** tạo hoặc chạy việc, **PUT** thay toàn bộ, **PATCH** sửa một phần, **DELETE** xoá. Chọn **theo ý nghĩa**, vì cache và retry dựa vào nó.

```mermaid
flowchart TD
  Q{"thao tác làm gì?"} -->|"đọc, tìm kiếm"| G["GET + query param"]
  Q -->|"tạo, chạy job"| P["POST"]
  Q -->|"thay toàn bộ"| U["PUT"]
  Q -->|"sửa vài field"| PA["PATCH"]
  Q -->|"xoá"| D["DELETE"]
```




**3 ý phải nói:**

1. GET, PUT, DELETE idempotent.
2. Tìm kiếm dùng GET.
3. Có tác dụng phụ thì không dùng GET.

## 1. Mỗi method có tính chất gì?

Giống động từ trong câu: "xem", "thêm", "thay", "sửa", "xoá"; dùng sai động từ thì người nghe hiểu sai.

| Method | Ý nghĩa | Safe | Idempotent |
|---|---|---|---|
| GET | Đọc | Có | Có |
| POST | Tạo / hành động | Không | Không |
| PUT | Thay toàn bộ | Không | Có |
| PATCH | Sửa một phần | Không | Không bắt buộc |
| DELETE | Xoá | Không | Có |

**Safe**: không đổi dữ liệu. **Idempotent**: gọi nhiều lần kết quả như một lần.

## 2. Tìm kiếm dùng GET hay POST?

```http
GET /hotels?city=hanoi&checkIn=2026-12-01&page=0
```

GET cache được, chia sẻ link được, retry an toàn. Chỉ dùng `POST /hotels/search` khi bộ lọc quá phức tạp hoặc URL quá dài.

## 3. Vì sao không dùng GET để tạo job?

Hạ tầng coi GET là an toàn nên **crawler, prefetch của trình duyệt, retry của proxy** có thể gọi lại bất cứ lúc nào. `GET /reports/export` sẽ tạo job thừa. Dùng `POST /exports`.

## Câu hỏi nối tiếp

- **GET có body được không?** Không nên; nhiều proxy bỏ hoặc từ chối body của GET.
- **HEAD và OPTIONS để làm gì?** HEAD lấy header; OPTIONS dùng cho CORS preflight.
- **Bẫy:** "POST an toàn hơn GET vì giấu tham số." Cả hai đều cần HTTPS; khác nhau ở ý nghĩa.
