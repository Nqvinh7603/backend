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

GET đọc, POST tạo mới hoặc chạy một việc, PUT thay toàn bộ, PATCH sửa một phần, DELETE xoá. Chọn đúng nghĩa vì cache và cơ chế retry dựa vào method.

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

## 1. `GET /reports/export` tạo ra job thừa

Người dùng bấm Xuất báo cáo một lần, bảng job lại có hai dòng. Nút đó gọi `GET /reports/export`, mà trình duyệt, proxy và crawler đều coi GET là chỉ đọc. Chúng có thể tải trước đường link hoặc tự gửi lại khi mạng lỗi, và mỗi lần như vậy server tạo thêm một job. Đổi thành `POST /exports` thì các công cụ này không tự ý gọi nữa.

## 2. Safe và idempotent của từng method

Safe là gọi xong dữ liệu không đổi. Idempotent là gọi nhiều lần thì dữ liệu trên server vẫn như gọi một lần, nên timeout có thể gửi lại.

| Method | Ý nghĩa | Safe | Idempotent |
|---|---|---|---|
| GET | Đọc | Có | Có |
| POST | Tạo / hành động | Không | Không |
| PUT | Thay toàn bộ | Không | Có |
| PATCH | Sửa một phần | Không | Không bắt buộc |
| DELETE | Xoá | Không | Có |

## 3. Tìm kiếm bằng GET với query param

```http
GET /hotels?city=hanoi&checkIn=2026-12-01&page=0
```

Bộ lọc nằm trên URL nên người dùng gửi link cho nhau được, response cũng cache được. Khi bộ lọc lồng nhiều tầng hoặc URL quá dài thì chuyển sang `POST /hotels/search`, và chấp nhận mất hai lợi ích đó.

## Câu hỏi nối tiếp

- **GET có body được không?** Không nên, nhiều proxy bỏ hoặc từ chối body của GET.
- **HEAD và OPTIONS để làm gì?** HEAD chỉ lấy header. OPTIONS được trình duyệt dùng cho CORS preflight.
- **Bẫy:** Chọn POST vì nghĩ nó giấu được tham số. Không có HTTPS thì người nghe lén đọc được body của POST y như URL của GET.
