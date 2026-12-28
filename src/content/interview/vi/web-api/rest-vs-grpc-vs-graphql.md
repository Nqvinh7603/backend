---
status: hidden
title: "Khi nào chọn gRPC hoặc GraphQL thay vì REST?"
level: senior
access: pro
order: 370
subtopic: protocols
tier: extended
tags: [grpc, graphql, rest, protobuf]
posts: [giao-tiep-dong-bo-rest-grpc-http2, thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http2-http3-vs-http1, l4-vs-l7-load-balancer, rest-api-versioning-breaking-changes]
quiz:
  question: "Team chọn GraphQL cho app mobile và web. Rủi ro hiệu năng phía server hay gặp nhất là gì?"
  options:
    - "N+1 truy vấn trong resolver; chống bằng DataLoader và giới hạn chi phí query"
    - "Mỗi field cần một round trip HTTP riêng từ client tới server"
    - "Payload nhị phân Protobuf làm browser khó parse"
    - "Server luôn trả mọi field, kể cả field client không chọn"
  answer: 0
  why: "Resolver lồng nhau dễ gọi DB một lần cho mỗi phần tử (N+1), nên cần gom lô bằng DataLoader. GraphQL cho client chọn field trong một round trip, nên hai lựa chọn kia nói ngược."
  wrong:
    - "Ngược lại: một query GraphQL lấy nhiều field và nhiều tài nguyên trong một round trip."
    - "Protobuf nhị phân là của gRPC. GraphQL thường trả JSON qua HTTP, browser đọc bình thường."
    - "GraphQL chỉ trả đúng field client chọn. Trả thừa field là vấn đề của REST mà GraphQL sinh ra để giải."
---

## Trả lời ngắn

Mặc định chọn REST, nhất là cho API công khai. Dùng gRPC khi service nội bộ gọi nhau nhiều, GraphQL khi nhiều loại client cần dữ liệu khác nhau.

```mermaid
flowchart TD
  Q{"ai gọi API?"} -->|"browser, đối tác"| R["REST + JSON"]
  Q -->|"service nội bộ"| G["gRPC"]
  Q -->|"nhiều client, UI phức tạp"| GQ["GraphQL"]
  R -->|"mobile cần 5 API"| B["BFF gom lại"]
```

**3 ý phải nói:**

1. REST đơn giản, có HTTP cache.
2. gRPC nhỏ, nhanh, kiểu chặt.
3. GraphQL phải chống N+1.

## 1. REST cho đối tác, gRPC giữa các service nội bộ

Đối tác cần tra một đơn hàng thì `GET /orders/42` là đủ. Họ thử được bằng `curl`, và response cache được nhờ header `Cache-Control`. OpenAPI là tuỳ chọn nên tài liệu dễ lệch với code.

Khi `order-service` gọi `inventory-service`, công ty nắm cả hai đầu nên gRPC có lợi hơn. File `.proto` bắt buộc phải có và sinh code cho hai bên, dữ liệu nhị phân thường nhỏ hơn JSON. Đổi lại, gRPC không có HTTP cache, khó đọc khi debug, và cần load balancer L7 vì kết nối HTTP/2 sống lâu.

## 2. Field Protobuf mới phải dùng số mới

```protobuf
message Order {
  int64 id = 1;
  reserved 3;            // field đã xoá: không dùng lại số
  string currency = 4;   // field mới: số mới, client cũ bỏ qua
}
```

Dữ liệu gửi đi chỉ mang số của field, không mang tên. Nếu dùng lại số 3 cho field khác, client cũ có thể đọc giá trị mới theo nghĩa cũ, nên số đã xoá phải khai `reserved`.

## 3. BFF hoặc GraphQL khi màn hình mobile gọi 5 API

Nếu chỉ một vài màn hình bị vậy, viết một BFF (Backend for Frontend): một endpoint gọi 5 API kia rồi trả đúng dữ liệu màn hình cần. Cách này đơn giản, giữ được HTTP cache.

GraphQL đáng dùng khi nhiều màn hình trên nhiều client cùng cần chọn field riêng. Server phải dùng DataLoader để tránh N+1, và giới hạn chi phí query.

## Câu hỏi nối tiếp

- **Kiến trúc hay gặp?** REST hoặc GraphQL ở ngoài, gRPC bên trong.
- **Ngoài benchmark còn xét gì?** Kỹ năng của đội, công cụ sẵn có và khả năng debug.
- **Bẫy:** Đổi hết REST sang gRPC để giảm độ trễ thường không đáng công. Nếu phần lớn thời gian nằm ở DB, người dùng khó thấy khác.
