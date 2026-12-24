---
title: "Load balancer L4 và L7 khác nhau thế nào, và vì sao scale gRPC thêm pod mà pod mới không nhận request?"
level: mid
access: pro
order: 420
subtopic: failure-handling
tags: [load-balancer, networking, grpc, kubernetes]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, giao-tiep-dong-bo-rest-grpc-http2]
related: [http2-http3-vs-http1, rest-vs-grpc-vs-graphql, http-vs-https-tls-handshake]
quiz:
  question: "Scale service gRPC từ 3 lên 6 pod sau load balancer L4 (kube-proxy), nhưng pod mới gần như không nhận request. Vì sao?"
  options:
    - "L4 đọc header gRPC và cố ý dồn request về pod cũ đã có cache"
    - "gRPC dồn request lên connection HTTP/2 sống lâu; L4 chỉ cân bằng lúc mở connection"
    - "gRPC chạy trên UDP nên load balancer không chia tải được"
    - "HTTP/2 giới hạn mỗi client chỉ gọi tới tối đa 3 server"
  answer: 1
  why: "L4 cân bằng theo connection, không thấy từng request; client gRPC giữ vài connection cũ nên mọi request vẫn tới pod cũ. Sửa bằng client-side LB, proxy L7 hoặc `MAX_CONNECTION_AGE`."
  wrong:
    - "L4 chỉ nhìn IP và port, không đọc header HTTP/2 hay gRPC, nên không biết gì về request hay cache."
    - "gRPC chạy trên HTTP/2, tức trên TCP. Load balancer L4 chia TCP connection bình thường."
    - "HTTP/2 không có giới hạn nào như vậy. Client chỉ đơn giản dùng tiếp các connection đã mở tới 3 pod cũ."
---

## Trả lời ngắn

**L4** chia tải theo **kết nối**, không đọc nội dung, rất nhanh. **L7** hiểu HTTP, chia theo **từng request**: route theo path, header, retry.

```mermaid
flowchart TD
  C["gRPC client"] -->|"1 connection HTTP/2"| L4["L4: kube-proxy"]
  L4 --> O["pod cũ nhận hết"]
  L4 -.->|"không có request"| N["pod mới rảnh"]
  C -->|"qua L7 hoặc mesh"| L7["chia từng request"]
  L7 --> A["mọi pod đều nhận"]
```




**3 ý phải nói:**

1. L4 theo kết nối, L7 theo request.
2. gRPC dùng một kết nối sống lâu.
3. Sau L4, pod mới gần như không nhận việc.

## 1. L4 khác L7 thế nào?

Giống phân làn ở cổng toà nhà: L4 chỉ nhìn biển số xe để chia làn, L7 mở thư ra đọc để biết gửi phòng nào.

| | L4 (NLB, kube-proxy) | L7 (ALB, Nginx, Envoy) |
|---|---|---|
| Chia theo | Kết nối | Request |
| Nhìn thấy | IP, port | URL, header, cookie |
| Tính năng | Ít, rất nhanh | Routing, retry, canary |

## 2. Vì sao scale gRPC thêm pod mà pod mới không nhận việc?

gRPC chạy trên **HTTP/2**: client mở **một kết nối sống lâu** rồi dồn mọi request lên đó. L4 chỉ chia tải **lúc mở kết nối**, nên client cũ vẫn dính vào pod cũ.

## 3. Sửa thế nào?

- **Load balancing phía client**: headless Service + chính sách `round_robin` trong gRPC client.
- **Proxy L7 hoặc service mesh** (Envoy, Istio) chia từng request.
- **`MAX_CONNECTION_AGE`** phía server: buộc client kết nối lại định kỳ.

## Câu hỏi nối tiếp

- **Khi nào chọn L4?** Giao thức không phải HTTP (DB, Kafka), cần rất nhanh hoặc giữ IP client.
- **Phát hiện phân tải lệch?** Xem request/giây theo từng pod sau khi scale.
- **Bẫy:** "Thêm pod là tải tự chia đều." Chỉ đúng với kết nối mới.
