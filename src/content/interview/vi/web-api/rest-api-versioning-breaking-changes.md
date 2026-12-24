---
status: hidden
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
  wrong:
    - "Client cũ bỏ qua field nó không biết, nên thêm field tuỳ chọn không làm gì hỏng."
    - "Client cũ không gọi endpoint mới, các endpoint đang dùng vẫn y nguyên."
    - "Client không gửi `sort` vẫn nhận đúng thứ tự cũ, nên hành vi với nó không đổi."
---

## Trả lời ngắn

Cố **hiếm khi tăng version**: chỉ thay đổi **tương thích ngược**. Buộc phải phá thì làm **`/v2`**, chạy **song song v1** tới khi gần như không ai dùng.

```mermaid
flowchart TD
  C{"thay đổi breaking?"} -->|"không"| A["thêm thẳng vào v1"]
  C -->|"có"| V2["v2 chạy cạnh v1"]
  V2 --> D["v1 trả Deprecation, Sunset"]
  D --> M["đo traffic theo version"]
  M -->|"gần như hết người dùng"| O["tắt v1"]
```




**3 ý phải nói:**

1. Thêm thì không phá; xoá, đổi tên là phá.
2. Version trong path.
3. Báo `Deprecation`, đo traffic.

## 1. Thay đổi nào là breaking?

Giống đổi giờ mở cửa hàng: thêm giờ mở thì không ai phàn nàn, rút giờ thì khách quen bị hụt.

| Không phá | Phá |
|---|---|
| Thêm field response | Xoá hoặc đổi tên field |
| Thêm field request tuỳ chọn | Field tuỳ chọn thành bắt buộc |
| Thêm endpoint | Đổi kiểu dữ liệu, đổi status code |

**Thêm giá trị enum** là vùng xám: client dùng `switch` cứng sẽ vỡ.

## 2. Đặt version ở đâu?

- **Path `/v1/...`**: rõ ràng, dễ route ở gateway, phổ biến nhất.
- **Header `Accept`**: URL sạch nhưng khó thử bằng trình duyệt.
- Spring Framework 7 hỗ trợ sẵn: `@GetMapping(version = "1.1")`.

## 3. Quy trình một breaking change?

1. Làm v2 chạy **cạnh v1**, chung tầng service, chỉ khác DTO.
2. v1 trả header `Deprecation` và `Sunset: <ngày>`.
3. **Đo traffic theo version và client**, báo trực tiếp client lớn.
4. **Contract test** trong CI chặn phá vô tình; tắt v1 sau 6–12 tháng.

## Câu hỏi nối tiếp

- **Tolerant reader là gì?** Client bỏ qua field lạ (mặc định của Jackson trong Spring Boot).
- **API nội bộ giữa các service?** Thêm mới, chuyển consumer, rồi xoá cũ, thay vì version.
- **Bẫy:** "Tăng version cho mọi thay đổi." Mỗi version là thêm chi phí bảo trì.
