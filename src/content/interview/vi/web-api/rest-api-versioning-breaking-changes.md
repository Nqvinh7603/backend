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

Ưu tiên thay đổi tương thích ngược để không phải tăng version. Buộc phải phá thì mở `/v2`, chạy song song v1, báo ngày tắt và chờ tới khi gần như không ai gọi v1.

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

## 1. Đổi `total` thành `amount` làm hỏng app bản cũ

Pull request đổi tên field trong DTO, sửa test theo, CI xanh. Deploy xong, app mobile chưa cập nhật vẫn đọc `total` và hiện tổng tiền trống. Log server vẫn toàn `200`.

| Không phá | Phá |
|---|---|
| Thêm field response | Xoá hoặc đổi tên field |
| Thêm field request tuỳ chọn | Field tuỳ chọn thành bắt buộc |
| Thêm endpoint | Đổi kiểu dữ liệu, đổi status code |

Thêm giá trị enum thì tuỳ client: `switch` không có nhánh mặc định sẽ lỗi.

## 2. Version trong path hay header `Accept`

Nên chọn path `/v1/...`. Nhìn log là biết client dùng bản nào, gateway route dễ, dán vào trình duyệt là thử được. Đặt trong `Accept` thì URL gọn hơn nhưng khó thử tay.

Spring Framework 7 có sẵn phần này: cấu hình nơi đọc version một lần, rồi khai `@GetMapping(version = "1.1")`.

## 3. Các bước tắt v1

1. Làm v2 cạnh v1, chung tầng service, chỉ khác DTO.
2. v1 trả thêm header `Deprecation` và `Sunset` ghi ngày tắt.
3. Đo traffic theo version và theo client, liên hệ trực tiếp client lớn.
4. Tắt v1 khi traffic gần về 0, thường sau 6 tới 12 tháng.

Contract test trong CI giữ cho không ai vô tình phá v1.

## Câu hỏi nối tiếp

- **Tolerant reader là gì?** Client bỏ qua field lạ, như Jackson mặc định trong Spring Boot.
- **API nội bộ giữa các service thì sao?** Thêm field mới, chuyển hết consumer sang, rồi xoá field cũ. Thường không cần version.
- **Bẫy:** Thay đổi nào cũng tăng version thì chẳng mấy chốc phải vá cùng một lỗi ở v1, v2 và v3.
