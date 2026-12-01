---
title: "Khi nào chọn gRPC hoặc GraphQL thay vì REST?"
level: senior
access: pro
order: 340
subtopic: protocols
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
---

## Trả lời ngắn

**REST + JSON** là mặc định cho API public và browser; **gRPC** hợp **giao tiếp nội bộ giữa service**; **GraphQL** hợp khi **nhiều loại client** cần hình dạng dữ liệu khác nhau từ nhiều nguồn.

```mermaid
flowchart TD
  Q{"ai gọi API?"} -->|"browser, đối tác"| R["REST + JSON"]
  Q -->|"service nội bộ"| G["gRPC"]
  Q -->|"nhiều client, UI phức tạp"| GQ["GraphQL"]
  R -->|"mobile cần 5 API"| B["BFF gom lại"]
```

**3 ý phải nói:**

1. **REST**: đơn giản, dễ debug, tận dụng **HTTP caching**.
2. **gRPC**: Protobuf trên HTTP/2, payload nhỏ, **kiểu chặt**, streaming; tiến hoá chỉ **thêm tag mới**, `reserved` khi xoá.
3. **GraphQL**: client tự chọn field, một round trip; phải chống **N+1** (DataLoader) và giới hạn chi phí query.

## 1. Ba lựa chọn so với nhau thế nào?

| Tiêu chí | REST | gRPC | GraphQL |
|---|---|---|---|
| Hợp với | Public API, browser | Service-to-service | Nhiều client, UI phức tạp |
| Hợp đồng | OpenAPI (tuỳ chọn) | `.proto` bắt buộc | Schema bắt buộc |
| Caching | HTTP cache tự nhiên | Không | Khó (thường POST) |
| Streaming | SSE/WebSocket riêng | Có sẵn hai chiều | Subscriptions |
| Rủi ro | Over/under-fetching | Cần LB L7, khó gọi từ browser | N+1 resolver, query đắt |

## 2. JSON khác Protobuf ra sao?

- **JSON**: text tự mô tả, đọc được, schema tuỳ chọn.
- **Protobuf**: nhị phân, dựa trên **tag số** trong file `.proto`; thường **nhỏ hơn 3–10 lần**, parse nhanh hơn, nhưng không đọc trực tiếp được và cần schema.

## 3. Tiến hoá Protobuf không vỡ client cũ thế nào?

```protobuf
message Order {
  int64 id = 1;
  string status = 2;
  reserved 3;            // field đã xoá: không tái sử dụng số
  string currency = 4;   // field mới: tag mới, client cũ bỏ qua
}
```

Chỉ thêm field với tag mới, **không đổi số tag hay kiểu**, xoá thì `reserved` cả số lẫn tên. Kiểm bằng `buf breaking` trong CI.

## 4. Màn hình mobile phải gọi 5 API thì sao?

- **BFF** (Backend for Frontend): gom 5 lời gọi nội bộ song song thành một endpoint cho màn hình. Đơn giản, giữ được HTTP cache.
- **GraphQL**: khi nhiều màn hình, nhiều client cùng gặp vấn đề. Linh hoạt hơn nhưng cần **DataLoader** chống N+1 và giới hạn độ sâu/chi phí query.

## Câu hỏi nối tiếp

- **Kiến trúc hay gặp?** REST/GraphQL ở biên, gRPC bên trong, gateway chuyển đổi (gRPC-JSON transcoding).
- **gRPC cần lưu ý gì?** Đặt **deadline** cho mọi lời gọi; không đặt thì mặc định chờ vô hạn.
- **Chọn dựa trên gì?** Đội ngũ và hệ sinh thái (tooling, observability, kỹ năng debug), không chỉ benchmark.
- **Bẫy:** "gRPC luôn nhanh hơn REST nên thay hết." Với payload nhỏ và độ trễ do DB chi phối, khác biệt không đáng kể so với chi phí vận hành tăng thêm.

::::deep[Vì sao gRPC thường nhanh hơn, và con số "nhanh gấp 5–10 lần" nên hiểu thế nào]
Bốn nguồn chênh lệch:

- **Payload nhị phân**: Protobuf gửi tag số thay cho tên field, không phải parse text; `{"order_id":12345,"amount":100.5}` khoảng 33 byte JSON còn chừng 10 byte Protobuf.
- **HTTP/2 multiplexing**: nhiều lời gọi song song trên một kết nối. HTTP/1.1 có keep-alive nên vẫn dùng lại kết nối, nhưng mỗi kết nối chỉ chạy **một request tại một thời điểm**, nên client phải mở pool nhiều kết nối.
- **Nén header (HPACK)**: header lặp lại không gửi lại nguyên văn.
- **Stub sinh sẵn**: không có lớp map JSON động.

Con số 5–10 lần đến từ benchmark serialize thuần. Trong một request thật mà DB chiếm 20 ms, phần tiết kiệm vài trăm micro giây hầu như không thấy. gRPC đáng giá nhất khi gọi **rất nhiều lần, payload lớn**, hoặc cần streaming.
::::
