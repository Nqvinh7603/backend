---
title: "Bạn versioning API thế nào và quản lý breaking change ra sao?"
level: senior
access: pro
order: 280
subtopic: rest-design
tags: [versioning, api-design, compatibility]
posts: [thiet-ke-rest-api-spring-boot]
related: [spring-api-error-response-design, rest-vs-grpc-vs-graphql, jpa-entity-vs-dto-api-response]
quiz:
  question: "Thay đổi nào dưới đây là breaking change với client đang dùng API?"
  options:
    - "Thêm field tuỳ chọn `note` vào response"
    - "Thêm endpoint mới `GET /orders/{id}/history`"
    - "Đổi tên field `total` thành `amount` trong response"
    - "Thêm query param tuỳ chọn `sort`, mặc định giữ thứ tự cũ"
  answer: 2
  why: "Đổi tên hay xoá field làm client đang đọc `total` hỏng. Thêm field, endpoint, hay tham số tuỳ chọn có mặc định cũ là tương thích ngược, vì client bỏ qua thứ nó không biết."
---

## Trả lời ngắn

Mục tiêu là **hiếm khi phải tăng version**: tiến hoá **tương thích ngược** (thêm field tuỳ chọn, thêm endpoint, client bỏ qua field lạ). Buộc phải breaking thì tăng **major version trong path** (`/v2/orders`), chạy **song song** và chỉ tắt bản cũ khi gần như không còn ai dùng.

```mermaid
flowchart TD
  C{"thay đổi breaking?"} -->|"không"| A["thêm thẳng vào v1"]
  C -->|"có"| V2["v2 chạy cạnh v1"]
  V2 --> D["v1 trả Deprecation, Sunset"]
  D --> M["đo traffic theo version"]
  M -->|"gần như hết người dùng"| O["tắt v1"]
```

**3 ý phải nói:**

1. Thêm field, thêm endpoint là **non-breaking**; xoá/đổi tên field, siết validation, đổi status code là **breaking**.
2. Version **trong path** phổ biến nhất vì dễ route, cache, debug; **v1 và v2 chạy song song**, chung service layer.
3. Báo **`Deprecation`/`Sunset`**, đo **traffic theo version và client**, **contract test** trong CI chặn breaking vô tình.

## 1. Thay đổi nào là breaking?

| Non-breaking | Breaking |
|---|---|
| Thêm field response | Xoá/đổi tên field |
| Thêm field request tuỳ chọn | Field tuỳ chọn thành bắt buộc |
| Thêm endpoint, thêm mã lỗi mới | Đổi kiểu dữ liệu, đổi nghĩa |
| Nới validation | Siết validation, đổi status code |

**Thêm giá trị enum** là vùng xám: client switch cứng sẽ vỡ. Quy ước từ đầu rằng client phải xử lý giá trị lạ.

## 2. Đặt version ở đâu?

| Cách | Ưu | Nhược |
|---|---|---|
| Path `/v1/...` | Rõ, dễ route ở gateway, thân thiện CDN | URL đổi theo version |
| Header `Accept: application/vnd.example.v2+json` | URL sạch | Khó test bằng trình duyệt, cache cần `Vary` |
| Theo ngày (kiểu Stripe) | Mỗi tài khoản ghim version, server chuyển đổi qua chuỗi transformer | Tốn công vận hành |

## 3. Quy trình một breaking change?

1. Thiết kế v2, chạy **cạnh v1**: chung service layer, chỉ khác DTO/mapping ở biên.
2. Thông báo; v1 trả `Deprecation: true` và `Sunset: <date>`.
3. **Metric theo version và client id**; liên hệ trực tiếp client lớn.
4. **Contract test** (OpenAPI diff, Pact) trong CI chặn breaking change vô tình.
5. Tắt v1 sau thời hạn (thường **6–12 tháng** với API public).

## Câu hỏi nối tiếp

- **Mobile app cũ không cập nhật được?** Lý do phải giữ version cũ lâu và dùng BFF để thích ứng phía server.
- **Tolerant reader là gì?** Client chỉ đọc field cần và bỏ qua field lạ (Jackson `FAIL_ON_UNKNOWN_PROPERTIES=false`, mặc định trong Spring Boot).
- **API nội bộ giữa các service?** Ưu tiên expand/contract (thêm mới, chuyển consumer, rồi xoá cũ) thay vì version.
- **Bẫy:** "Tăng version cho mọi thay đổi." Mỗi version là chi phí bảo trì; chỉ dành cho breaking change thật.

::::deep[Versioning có sẵn trong Spring Framework 7]
Spring Framework 7 (Spring Boot 4) hỗ trợ versioning ngay trong annotation mapping (`@GetMapping(version = "1.1")`, hoặc `"1.2+"` cho 1.2 trở lên), lấy version từ path, header, query param hoặc tham số media type, cấu hình qua `WebMvcConfigurer.configureApiVersioning(ApiVersionConfigurer)` hoặc property `spring.mvc.apiversion.*` của Boot. `StandardApiVersionDeprecationHandler` có thể thêm header `Deprecation`, `Sunset`, `Link` cho version cũ. Cách tổ chức vẫn như trên: version chỉ khác ở biên, service dùng chung.
::::
