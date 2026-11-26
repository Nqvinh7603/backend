---
title: "Khi nào chọn gRPC hoặc GraphQL thay vì REST?"
level: senior
access: pro
order: 200
tags: [grpc, graphql, rest, protobuf]
posts: [giao-tiep-dong-bo-rest-grpc-http2, thiet-ke-rest-api-spring-boot, thiet-ke-rest-api-nang-cao]
related: [http2-http3-vs-http1, l4-vs-l7-load-balancer, rest-api-versioning-breaking-changes]
---

## Trả lời ngắn

REST + JSON là mặc định cho API public và browser: đơn giản, dễ debug, tận dụng HTTP caching. gRPC (Protobuf trên HTTP/2) hợp cho giao tiếp nội bộ giữa service: payload nhỏ, nhanh, hợp đồng có kiểu chặt, sinh code đa ngôn ngữ, streaming. GraphQL hợp khi nhiều loại client (mobile, web) cần hình dạng dữ liệu khác nhau từ nhiều nguồn — client tự chọn field, một round trip thay vì nhiều.

## Giải thích sâu

### JSON và Protobuf
JSON là text tự mô tả, đọc được, schema tuỳ chọn. Protobuf nhị phân, dựa trên tag số trong file `.proto` — thường nhỏ hơn 3–10 lần và parse nhanh hơn, nhưng không đọc trực tiếp được và cần schema.

### Tiến hoá Protobuf không vỡ client cũ
```protobuf
message Order {
  int64 id = 1;
  string status = 2;
  reserved 3;            // field đã xoá: không tái sử dụng số
  string currency = 4;   // field mới: số tag mới, client cũ bỏ qua
}
```
Quy tắc: chỉ thêm field với tag mới, không đổi số tag hay kiểu, xoá thì `reserved` cả số lẫn tên. Kiểm bằng `buf breaking` trong CI.

### So sánh
| | REST | gRPC | GraphQL |
|---|---|---|---|
| Hợp với | Public API, browser | Service-to-service | Nhiều client, UI phức tạp |
| Hợp đồng | OpenAPI (tuỳ chọn) | `.proto` bắt buộc | Schema bắt buộc |
| Caching | HTTP cache tự nhiên | Không | Khó (thường POST) |
| Streaming | SSE/WebSocket riêng | Có sẵn hai chiều | Subscriptions |
| Rủi ro | Over/under-fetching | Cần LB L7, khó gọi từ browser | N+1 resolver, query đắt |

### Màn hình mobile phải gọi 5 API
Lựa chọn: **BFF** (Backend for Frontend) gom 5 lời gọi nội bộ song song thành một endpoint tối ưu cho màn hình; hoặc **GraphQL** nếu nhiều màn hình/nhiều client cùng gặp vấn đề. BFF đơn giản hơn, giữ được HTTP cache; GraphQL linh hoạt hơn nhưng cần DataLoader chống N+1 và giới hạn độ sâu/chi phí query.

## Mẹo trả lời / Câu hỏi nối tiếp

- Kiến trúc phổ biến: REST/GraphQL ở biên, gRPC bên trong, gateway chuyển đổi (gRPC-JSON transcoding).
- Senior: chọn dựa trên đội ngũ và hệ sinh thái (tooling, observability, kỹ năng debug) chứ không chỉ benchmark.
- gRPC cần deadline cho mọi lời gọi; không đặt thì mặc định chờ vô hạn.
- **Hiểu lầm thường gặp:** gRPC luôn nhanh hơn REST nên nên thay hết. Với payload nhỏ và độ trễ do DB chi phối, khác biệt không đáng kể so với chi phí vận hành tăng thêm.
