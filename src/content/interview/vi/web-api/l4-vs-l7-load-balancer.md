---
title: "Load balancer L4 và L7 khác nhau thế nào, và vì sao scale gRPC thêm pod mà pod mới không nhận request?"
level: mid
access: pro
order: 160
tags: [load-balancer, networking, grpc, kubernetes]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, giao-tiep-dong-bo-rest-grpc-http2]
related: [http2-http3-vs-http1, rest-vs-grpc-vs-graphql, http-vs-https-tls-handshake]
---

## Trả lời ngắn

L4 cân bằng theo connection TCP/UDP (IP + port), không đọc nội dung, nên rất nhanh và hợp với mọi giao thức. L7 hiểu HTTP: route theo path/header, terminate TLS, retry, rate limit và cân bằng theo **từng request**. gRPC dùng một connection HTTP/2 sống lâu và multiplex mọi request lên đó; Kubernetes Service (kube-proxy) là L4, nên client đã gắn với 3 pod cũ và 7 pod mới gần như không có traffic.

## Giải thích sâu

| | L4 (NLB, kube-proxy, HAProxy TCP) | L7 (ALB, Nginx, Envoy) |
|---|---|---|
| Đơn vị cân bằng | Connection | Request |
| Nhìn thấy | IP, port | URL, header, cookie, body |
| TLS | Pass-through (thường) | Terminate, re-encrypt |
| Tính năng | Ít, độ trễ rất thấp | Routing, retry, auth, canary, observability |
| Chi phí | Thấp | Cao hơn (parse HTTP) |

### Chọn khi nào
- L4: giao thức không phải HTTP (DB, MQTT, Kafka), throughput rất cao, cần giữ nguyên IP client, hoặc TLS end-to-end.
- L7: API HTTP cần routing theo path, canary theo header, WAF, và đặc biệt gRPC/HTTP/2 cần cân bằng theo request.

### Sửa vấn đề gRPC
1. **Client-side LB**: headless Service (DNS trả về mọi IP pod) + `round_robin` policy trong gRPC client; cần cơ chế làm mới danh sách khi pod đổi.
2. **Proxy L7 / service mesh** (Envoy, Istio, Linkerd): proxy mở connection tới mọi pod và phân phối từng request.
3. **`MAX_CONNECTION_AGE`** phía server (vd 5 phút): buộc client kết nối lại định kỳ, dần phân bố đều — đơn giản nhưng hội tụ chậm.

Cùng vấn đề xảy ra với HTTP/1.1 keep-alive pool lớn hay connection DB pool sau L4, chỉ là ít rõ rệt hơn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: thuật toán cân bằng? Round robin, least connections, least request / P2C (Envoy), consistent hash cho cache affinity.
- Senior: L7 thêm một hop và một điểm hỏng; health check, outlier detection và timeout của LB phải khớp với app.
- Đo phân bố: metric RPS theo pod; lệch rõ sau scale là dấu hiệu cân bằng theo connection.
- **Hiểu lầm thường gặp:** thêm pod là tải tự chia đều. Chỉ đúng với connection mới; connection sống lâu vẫn dính vào pod cũ.
