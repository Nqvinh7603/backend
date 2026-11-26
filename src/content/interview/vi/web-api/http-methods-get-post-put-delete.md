---
title: "Các HTTP method GET, POST, PUT, PATCH, DELETE dùng khi nào?"
level: junior
access: free
order: 30
tags: [http, rest, methods]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, put-vs-patch-rest-api, http-status-codes-rest-api]
---

## Trả lời ngắn

GET đọc tài nguyên, POST tạo mới hoặc kích hoạt xử lý, PUT thay thế toàn bộ, PATCH sửa một phần, DELETE xoá. Chọn method theo ngữ nghĩa vì cache, proxy, retry và browser đều dựa vào nó: tìm kiếm dùng GET với query param để cache và bookmark được; thao tác có side effect như tạo job export phải là POST.

## Giải thích sâu

| Method | Ngữ nghĩa | Safe | Idempotent | Body |
|---|---|---|---|---|
| GET | Đọc | Có | Có | Không nên |
| POST | Tạo / hành động | Không | Không | Có |
| PUT | Thay thế toàn bộ | Không | Có | Có |
| PATCH | Sửa một phần | Không | Không bắt buộc | Có |
| DELETE | Xoá | Không | Có | Hiếm |

### Tìm kiếm: GET hay POST?
`GET /hotels?city=hanoi&checkIn=2026-12-01&page=0` cache được ở CDN/browser, chia sẻ link, retry an toàn, log rõ ràng. Chỉ chuyển sang `POST /hotels/search` khi bộ lọc quá phức tạp hoặc vượt giới hạn độ dài URL (thường ~8 KB ở proxy) — chấp nhận mất cache.

### GET có body được không?
RFC 9110 nói body của GET không có ngữ nghĩa; nhiều proxy, CDN, client library bỏ hoặc từ chối nó. Đừng thiết kế API dựa vào body của GET.

### Vì sao không dùng GET để tạo job?
GET bị coi là safe: crawler, prefetch của browser, link preview, retry tự động của proxy đều có thể gọi lại nó. `GET /reports/export` sẽ tạo job trùng mỗi lần ai đó mở link. Dùng `POST /exports` trả `202 Accepted`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc HEAD và OPTIONS: HEAD lấy header (kiểm tồn tại, kích thước), OPTIONS dùng cho CORS preflight.
- Hỏi tiếp: GET chứa dữ liệu nhạy cảm trong query được không? Không nên — query xuất hiện trong access log, history, header `Referer`.
- Senior: phương thức `QUERY` đang được IETF chuẩn hoá cho "GET có body", nhưng hỗ trợ còn hạn chế.
- **Hiểu lầm thường gặp:** POST an toàn hơn GET vì "giấu" tham số. Cả hai đều cần HTTPS; khác biệt là ngữ nghĩa, không phải bảo mật.
