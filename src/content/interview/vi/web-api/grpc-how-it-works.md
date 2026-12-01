---
title: "gRPC hoạt động thế nào, có những kiểu gọi nào và khi nào nên dùng?"
level: mid
access: free
order: 330
subtopic: protocols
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
---

## Trả lời ngắn

**gRPC** cho bên gọi gọi **hàm trên stub** như hàm local; framework **serialize bằng Protobuf** và gửi qua **HTTP/2**. Hợp đồng là file **`.proto`**, từ đó sinh code client và server cho nhiều ngôn ngữ.

```mermaid
flowchart TD
  P[".proto hợp đồng"] -->|"sinh code"| ST["stub phía client"]
  P -->|"sinh code"| SV["service phía server"]
  A["code gọi hàm"] --> ST
  ST -->|"Protobuf qua HTTP/2"| SV
  SV -->|"reply Protobuf"| ST
```

**3 ý phải nói:**

1. **`.proto`** là hợp đồng, **sinh code** đa ngôn ngữ; payload nhị phân nhỏ, kiểu chặt.
2. **4 kiểu gọi**: unary, server streaming, client streaming, bidirectional.
3. Hợp **giao tiếp nội bộ**; browser và API công khai thì REST dễ hơn. Luôn đặt **deadline**, cần **LB L7**.

## 1. Một lời gọi đi qua những bước nào?

```protobuf
service PaymentService {
  rpc Charge (ChargeRequest) returns (ChargeReply);
}
message ChargeRequest { int64 order_id = 1; int64 amount_minor = 2; }
message ChargeReply  { string payment_id = 1; string status = 2; }
```

1. `protoc` sinh stub và lớp message.
2. Client gọi `stub.withDeadlineAfter(800, MILLISECONDS).charge(req)`.
3. Request thành **frame HTTP/2** trên một kết nối dùng chung, path là `/PaymentService/Charge`.
4. Server deserialize, chạy hàm bạn viết, trả reply kèm **status code của gRPC** (`OK`, `DEADLINE_EXCEEDED`, `UNAVAILABLE`…).

## 2. Bốn kiểu gọi?

| Kiểu | Hình dạng | Ví dụ |
|---|---|---|
| Unary | 1 request → 1 response | Lấy thông tin user |
| Server streaming | 1 request → nhiều response | Đẩy giá, đẩy trạng thái đơn |
| Client streaming | nhiều request → 1 response | Upload file theo chunk, gửi lô metric |
| Bidirectional | hai chiều cùng lúc | Chat, theo dõi vị trí trực tiếp |

## 3. Khi nào nên, khi nào không?

**Nên**: service gọi nhau tần suất cao, cần hợp đồng có kiểu chặt, nhiều ngôn ngữ, cần streaming.

**Không nên**:
- **Browser** gọi trực tiếp: cần gRPC-Web hoặc transcoding qua gateway.
- **API công khai** cho bên thứ ba: REST/JSON dễ tích hợp, dễ thử bằng `curl`.
- Đội chưa có công cụ debug nhị phân (`grpcurl`, reflection).

## 4. Vận hành cần nhớ gì?

- **Luôn đặt deadline**: mặc định gRPC **chờ vô hạn**.
- **Load balancing**: kết nối HTTP/2 sống lâu, LB L4 dồn hết request vào một pod; dùng LB L7, service mesh, hoặc LB phía client.
- **Retry**: chỉ với status tạm thời (`UNAVAILABLE`), cấu hình qua service config.

## Câu hỏi nối tiếp

- **Lỗi nghiệp vụ trả thế nào?** Status code gRPC phù hợp (`INVALID_ARGUMENT`, `NOT_FOUND`) kèm chi tiết qua `google.rpc.Status`, không nhét vào reply với `status = "ERROR"`.
- **Deadline truyền qua nhiều service ra sao?** gRPC mang deadline trong header; service giữa nên dùng phần còn lại thay vì đặt mới.
- **Bẫy:** "Tiền dùng `double` trong proto cho tiện." Dùng số nguyên đơn vị nhỏ nhất (`amount_minor`) hoặc kiểu decimal; `double` làm sai số tiền.

::::deep[Health check, reflection và gọi thử từ terminal]
gRPC có chuẩn **health checking protocol** (`grpc.health.v1.Health`); Kubernetes hỗ trợ probe `grpc:` trực tiếp, không cần endpoint HTTP riêng. Bật **server reflection** ở môi trường dev để `grpcurl -plaintext localhost:9090 list` liệt kê service và gọi thử mà không cần file `.proto`; tắt ở production nếu không muốn lộ hợp đồng.
::::
