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
---

## Trả lời ngắn

**GET** đọc, **POST** tạo mới hoặc kích hoạt xử lý, **PUT** thay toàn bộ, **PATCH** sửa một phần, **DELETE** xoá. Chọn method **theo ngữ nghĩa**, vì cache, proxy, retry và browser đều dựa vào nó.

```mermaid
flowchart TD
  Q{"thao tác làm gì?"} -->|"đọc, tìm kiếm"| G["GET + query param"]
  Q -->|"tạo, chạy job"| P["POST"]
  Q -->|"thay toàn bộ"| U["PUT"]
  Q -->|"sửa vài field"| PA["PATCH"]
  Q -->|"xoá"| D["DELETE"]
```

**3 ý phải nói:**

1. **GET, PUT, DELETE idempotent**; POST thì không.
2. Tìm kiếm dùng **GET + query param** để cache, bookmark được; chỉ sang POST khi bộ lọc quá phức tạp hoặc URL quá dài.
3. Có **side effect** (như tạo job export) thì **không bao giờ dùng GET**.

## 1. Mỗi method có tính chất gì?

| Method | Ngữ nghĩa | Safe | Idempotent | Body |
|---|---|---|---|---|
| GET | Đọc | Có | Có | Không nên |
| POST | Tạo / hành động | Không | Không | Có |
| PUT | Thay thế toàn bộ | Không | Có | Có |
| PATCH | Sửa một phần | Không | Không bắt buộc | Có |
| DELETE | Xoá | Không | Có | Hiếm |

**Safe** = không đổi trạng thái server; **idempotent** = gọi nhiều lần cùng kết quả như một lần.

## 2. Tìm kiếm dùng GET hay POST?

```http
GET /hotels?city=hanoi&checkIn=2026-12-01&page=0
```

GET cache được ở CDN/browser, chia sẻ link, retry an toàn, log rõ ràng. Chỉ chuyển sang `POST /hotels/search` khi bộ lọc quá phức tạp hoặc vượt giới hạn độ dài URL (thường **~8 KB** ở proxy), chấp nhận mất cache.

## 3. GET có body được không?

RFC 9110 nói body của GET **không có ngữ nghĩa**; nhiều proxy, CDN, client library bỏ hoặc từ chối nó. Đừng thiết kế API dựa vào body của GET.

## 4. Vì sao không dùng GET để tạo job?

GET bị coi là safe: **crawler, prefetch của browser, link preview, retry tự động của proxy** đều có thể gọi lại. `GET /reports/export` sẽ tạo job trùng mỗi lần ai đó mở link. Dùng `POST /exports` trả `202 Accepted`.

## Câu hỏi nối tiếp

- **HEAD và OPTIONS để làm gì?** HEAD lấy header (kiểm tồn tại, kích thước); OPTIONS dùng cho CORS preflight.
- **Để dữ liệu nhạy cảm trong query GET?** Không nên: query hiện trong access log, history, header `Referer`.
- **Có "GET có body" chuẩn không?** Có: method `QUERY` (RFC 10008, 6/2026), safe và idempotent nhưng mang body. Mới chuẩn hoá nên kiểm tra proxy, CDN, framework có hỗ trợ trước khi dùng.
- **Bẫy:** "POST an toàn hơn GET vì giấu tham số." Cả hai đều cần HTTPS; khác biệt là ngữ nghĩa, không phải bảo mật.
