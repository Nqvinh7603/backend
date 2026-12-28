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

L4 chia tải theo kết nối, không đọc nội dung. L7 hiểu HTTP nên chia được từng request. gRPC giữ kết nối cũ nên pod mới sau L4 rảnh.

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

## 1. Scale từ 3 lên 6 pod mà ba pod mới vẫn rảnh

`kubectl scale` chạy xong, sáu pod đều `Ready`, nhưng chỉ ba pod cũ có request. Client gRPC đã mở kết nối HTTP/2 từ trước và gửi mọi request qua đó. kube-proxy chọn pod đúng một lần, lúc kết nối được mở, nên kết nối cũ vẫn dẫn tới pod cũ.

## 2. L4 thấy IP và port, L7 đọc được request

L4 như NLB hay kube-proxy chỉ biết IP và port. Nó rất nhanh và dùng được cho mọi giao thức TCP, kể cả PostgreSQL hay Kafka.

L7 như ALB, Nginx, Envoy đọc được URL, header, cookie. Nhờ vậy nó route theo path, retry, và chia được các request nằm chung một kết nối, đổi lại tốn thêm CPU và độ trễ. API HTTP và gRPC nên chọn L7, giao thức khác thì L4.

## 3. Ba cách chia lại tải gRPC

- Để client tự chia: headless Service cho DNS trả IP từng pod, gRPC client bật `round_robin`.
- Đặt proxy L7 hoặc service mesh (Envoy, Istio) ở giữa.
- Đặt `MAX_CONNECTION_AGE` trên server để client định kỳ phải nối lại.

Cách đầu nên đi kèm cách thứ ba. Client gRPC thường chỉ hỏi lại DNS khi có kết nối bị đóng, lúc đó mới biết có pod mới.

## Câu hỏi nối tiếp

- **Khi nào chọn L4?** Khi giao thức không phải HTTP, hoặc cần độ trễ rất thấp.
- **Phát hiện tải lệch bằng cách nào?** Xem request mỗi giây theo từng pod.
- **Bẫy:** Thấy CPU cao thì cứ thêm pod. Sau L4, chỉ kết nối mới tới được pod mới, còn pod cũ vẫn quá tải.
