---
title: "Bạn versioning API thế nào và quản lý breaking change ra sao?"
level: senior
access: pro
order: 190
tags: [versioning, api-design, compatibility]
posts: [thiet-ke-rest-api-spring-boot]
related: [rest-error-response-format, rest-vs-grpc-vs-graphql, rest-dto-vs-jpa-entity]
---

## Trả lời ngắn

Mục tiêu là hiếm khi phải tăng version: tiến hoá theo hướng tương thích ngược (chỉ thêm field tuỳ chọn, thêm endpoint, client bỏ qua field lạ). Khi buộc phải breaking, tăng major version — phổ biến nhất là trong path (`/v2/orders`) vì dễ route, cache và debug — chạy song song hai version, báo `Deprecation`/`Sunset` header, đo traffic version cũ và chỉ tắt khi gần như không còn ai dùng.

## Giải thích sâu

### Breaking và non-breaking
| Non-breaking | Breaking |
|---|---|
| Thêm field response | Xoá/đổi tên field |
| Thêm field request tuỳ chọn | Field tuỳ chọn thành bắt buộc |
| Thêm endpoint, thêm giá trị lỗi mới | Đổi kiểu dữ liệu, đổi nghĩa |
| Nới validation | Siết validation, đổi status code |
Thêm giá trị enum là vùng xám: client switch cứng sẽ vỡ — quy ước từ đầu là client phải xử lý giá trị lạ.

### Các cách đặt version
- **Path** `/v1/...`: rõ ràng, dễ route ở gateway, thân thiện CDN. Phổ biến nhất.
- **Header** `Accept: application/vnd.example.v2+json` hoặc `API-Version`: URL sạch, nhưng khó test bằng trình duyệt, cache cần `Vary`.
- **Theo ngày** (Stripe): mỗi tài khoản ghim version theo ngày, server chuyển đổi request/response qua chuỗi transformer. Mạnh nhưng tốn công vận hành.

### Quy trình breaking change
1. Thiết kế v2, triển khai cạnh v1 — chia sẻ service layer, chỉ khác DTO/mapping ở biên.
2. Thông báo, trả `Deprecation: true` và `Sunset: <date>` trên v1.
3. Theo dõi metric theo version và theo client id; liên hệ trực tiếp client lớn.
4. Contract test (OpenAPI diff, Pact) trong CI để chặn breaking change vô tình.
5. Tắt v1 sau thời hạn (thường 6–12 tháng với API public).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: mobile app cũ không update được thì sao? Đây là lý do phải giữ version cũ lâu và dùng BFF để thích ứng phía server.
- Senior: tolerant reader — client chỉ đọc field cần và bỏ qua field lạ (Jackson `FAIL_ON_UNKNOWN_PROPERTIES=false`, mặc định trong Spring Boot).
- API nội bộ giữa các service: ưu tiên expand/contract (thêm mới, migrate consumer, rồi xoá cũ) thay vì version.
- **Hiểu lầm thường gặp:** tăng version cho mọi thay đổi. Mỗi version là chi phí bảo trì; version chỉ dành cho breaking change thật.
