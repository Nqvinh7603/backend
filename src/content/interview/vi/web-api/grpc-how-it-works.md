---
title: "gRPC hoạt động thế nào, có những kiểu gọi nào và khi nào nên dùng?"
level: mid
access: pro
order: 350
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

gRPC cho code gọi hàm của service khác gần như gọi hàm trong cùng chương trình. Dữ liệu đóng gói bằng Protobuf, gửi qua HTTP/2.

```mermaid
flowchart TD
  P[".proto hợp đồng"] -->|"sinh code"| ST["stub phía client"]
  P -->|"sinh code"| SV["service phía server"]
  A["code gọi hàm"] --> ST
  ST -->|"Protobuf qua HTTP/2"| SV
  SV -->|"reply Protobuf"| ST
```

**3 ý phải nói:**

1. `.proto` là hợp đồng, code sinh từ đó.
2. Bốn kiểu gọi, có streaming.
3. Hợp gọi nội bộ; luôn đặt deadline.

## 1. Từ file `.proto` tới lời gọi `charge`

File này khai báo một service thanh toán có một hàm:

```protobuf
service PaymentService {
  rpc Charge (ChargeRequest) returns (ChargeReply);
}
message ChargeRequest { int64 order_id = 1; int64 amount_minor = 2; }
```

Lúc build, công cụ sinh ra class `ChargeRequest` và một stub cho client. Code Java gọi `stub.withDeadlineAfter(800, MILLISECONDS).charge(req)`. Stub đổi `req` thành bytes, gửi đi rồi đổi bytes nhận về thành `ChargeReply`. Quá 800 ms thì client nhận lỗi `DEADLINE_EXCEEDED`.

## 2. Bốn kiểu gọi: unary và ba kiểu streaming

- Unary: một request, một response, như lấy thông tin user.
- Server streaming: một request, nhiều message trả về, như theo dõi giá.
- Client streaming: client gửi nhiều message, server trả một kết quả, như upload file theo từng phần.
- Bidirectional streaming: hai bên cùng gửi, như chat.

Phần lớn API chỉ cần unary. Gom cả file lớn vào một lời gọi unary thì tốn bộ nhớ và dễ vượt giới hạn kích thước message.

## 3. Nên dùng gRPC giữa các service nội bộ

Hai đầu cùng một công ty thì chia sẻ `.proto` dễ, sai kiểu dữ liệu là lỗi ngay lúc build. API công khai nên chọn REST/JSON, vì đối tác thử được bằng `curl`. Trình duyệt phải qua gRPC-Web hoặc gateway.

Chạy nhiều pod thì cần load balancer L7. Kết nối HTTP/2 sống lâu mà L4 chỉ chia theo kết nối, nên tải dồn vào một pod.

## Câu hỏi nối tiếp

- **Không đặt deadline thì sao?** Mặc định client chờ vô hạn.
- **Lỗi nghiệp vụ trả thế nào?** Bằng status code của gRPC như `INVALID_ARGUMENT`, `NOT_FOUND`.
- **Bẫy:** Khai báo số tiền là `double` trong `.proto`. Cộng dồn sẽ lệch, nên dùng số nguyên theo đơn vị nhỏ nhất như `amount_minor` ở trên.
