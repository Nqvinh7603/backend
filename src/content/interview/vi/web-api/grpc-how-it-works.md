---
title: "gRPC hoạt động thế nào, có những kiểu gọi nào và khi nào nên dùng?"
level: mid
access: pro
order: 330
subtopic: protocols
tier: extended
tags: [grpc, protobuf, http2, streaming]
posts: [giao-tiep-dong-bo-rest-grpc-http2]
related: [rest-vs-grpc-vs-graphql, http2-http3-vs-http1, l4-vs-l7-load-balancer]
quiz:
  question: "Client cần gửi lên một luồng nhiều chunk dữ liệu rồi nhận về một kết quả tổng. Kiểu gọi gRPC nào hợp?"
  options:
    - "Server streaming"
    - "Client streaming"
    - "Unary, gửi tất cả chunk trong các tham số của một lần gọi"
    - "Không có kiểu nào, gRPC chỉ hỗ trợ request–response"
  answer: 1
  why: "Client streaming cho client gửi nhiều message rồi server trả một response. Server streaming là chiều ngược lại; gRPC có đủ 4 kiểu: unary, server, client và bidirectional streaming."
  wrong:
    - "Server streaming là chiều ngược lại: client gửi một request, server trả về một luồng nhiều message."
    - "Unary chỉ gửi một message, nên phải gom mọi chunk vào bộ nhớ và dễ vượt giới hạn kích thước message."
    - "gRPC có bốn kiểu gọi: unary, server streaming, client streaming và bidirectional streaming."
---

## Trả lời ngắn

**gRPC** cho gọi **hàm trên service khác như hàm local**, dữ liệu đóng gói bằng **Protobuf** qua **HTTP/2**. Hợp đồng là file **`.proto`**, từ đó sinh code.

```mermaid
flowchart TD
  P[".proto hợp đồng"] -->|"sinh code"| ST["stub phía client"]
  P -->|"sinh code"| SV["service phía server"]
  A["code gọi hàm"] --> ST
  ST -->|"Protobuf qua HTTP/2"| SV
  SV -->|"reply Protobuf"| ST
```




**3 ý phải nói:**

1. `.proto` là hợp đồng.
2. Bốn kiểu gọi, có streaming.
3. Hợp gọi nội bộ; luôn đặt deadline.

## 1. Một lời gọi trông thế nào?

Giống gọi điện theo danh bạ có sẵn: bạn chỉ bấm tên (gọi hàm), tổng đài lo phần nối máy.

```protobuf
service PaymentService {
  rpc Charge (ChargeRequest) returns (ChargeReply);
}
message ChargeRequest { int64 order_id = 1; int64 amount_minor = 2; }
```

Client gọi `stub.withDeadlineAfter(800, MILLISECONDS).charge(req)`.

## 2. Bốn kiểu gọi?

| Kiểu | Hình dạng | Ví dụ |
|---|---|---|
| Unary | 1 request → 1 response | Lấy thông tin user |
| Server streaming | 1 → nhiều | Đẩy giá liên tục |
| Client streaming | nhiều → 1 | Upload file theo từng phần |
| Bidirectional | Hai chiều cùng lúc | Chat |

## 3. Khi nào không nên dùng?

- **Trình duyệt** gọi trực tiếp: cần gRPC-Web hoặc gateway chuyển đổi.
- **API công khai** cho bên ngoài: REST/JSON dễ dùng, dễ thử bằng `curl`.
- **Load balancer L4**: connection HTTP/2 sống lâu nên tải dồn một pod; cần LB L7.

## Câu hỏi nối tiếp

- **Không đặt deadline thì sao?** Mặc định gRPC chờ vô hạn.
- **Lỗi nghiệp vụ trả thế nào?** Status code gRPC như `INVALID_ARGUMENT`, `NOT_FOUND`.
- **Bẫy:** "Tiền dùng `double` trong proto cho tiện." Dùng số nguyên đơn vị nhỏ nhất, `double` làm sai tiền.
