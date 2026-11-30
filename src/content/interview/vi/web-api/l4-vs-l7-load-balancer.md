---
title: "Load balancer L4 và L7 khác nhau thế nào, và vì sao scale gRPC thêm pod mà pod mới không nhận request?"
level: mid
access: pro
order: 420
subtopic: failure-handling
tags: [load-balancer, networking, grpc, kubernetes]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, giao-tiep-dong-bo-rest-grpc-http2]
related: [http2-http3-vs-http1, rest-vs-grpc-vs-graphql, http-vs-https-tls-handshake]
---

## Trả lời ngắn

**L4** cân bằng theo **connection** TCP/UDP (IP + port), không đọc nội dung: rất nhanh, hợp mọi giao thức. **L7** hiểu HTTP: route theo path/header, terminate TLS, retry, rate limit, cân bằng theo **từng request**. **gRPC** dùng **một connection HTTP/2 sống lâu** và dồn mọi request lên đó; Kubernetes Service (kube-proxy) là L4, nên client đã dính vào 3 pod cũ và 7 pod mới gần như không có traffic.

## 1. L4 khác L7 thế nào?

| Tiêu chí | L4 (NLB, kube-proxy, HAProxy TCP) | L7 (ALB, Nginx, Envoy) |
|---|---|---|
| Đơn vị cân bằng | Connection | Request |
| Nhìn thấy | IP, port | URL, header, cookie, body |
| TLS | Thường pass-through | Terminate, re-encrypt |
| Tính năng | Ít, độ trễ rất thấp | Routing, retry, auth, canary, observability |
| Chi phí | Thấp | Cao hơn (parse HTTP) |

## 2. Khi nào chọn cái nào?

- **L4**: giao thức không phải HTTP (DB, MQTT, Kafka), throughput rất cao, cần giữ IP client, TLS end-to-end.
- **L7**: API HTTP cần route theo path, canary theo header, WAF; đặc biệt **gRPC/HTTP/2** cần cân bằng theo request.

## 3. Sửa vấn đề gRPC thế nào?

1. **Client-side LB**: headless Service (DNS trả mọi IP pod) + policy `round_robin` trong gRPC client; cần làm mới danh sách khi pod đổi.
2. **Proxy L7 / service mesh** (Envoy, Istio, Linkerd): proxy mở connection tới mọi pod và chia từng request.
3. **`MAX_CONNECTION_AGE`** phía server (ví dụ 5 phút): buộc client kết nối lại định kỳ, dần chia đều; đơn giản nhưng hội tụ chậm.

Cùng vấn đề xảy ra với pool HTTP/1.1 keep-alive lớn hay pool connection DB sau L4, chỉ ít rõ hơn.

## Tóm tắt

- L4: theo connection, nhanh, không hiểu HTTP.
- L7: theo request, route, TLS, retry.
- gRPC sau L4: connection sống lâu dính vào pod cũ.
- Sửa: client-side LB, service mesh, hoặc `MAX_CONNECTION_AGE`.

## Câu hỏi nối tiếp

- **Thuật toán cân bằng nào?** Round robin, least connections, least request/P2C (Envoy), consistent hash cho cache affinity.
- **L7 có giá gì?** Thêm một hop và một điểm hỏng; health check, outlier detection, timeout của LB phải khớp với app.
- **Phát hiện phân bố lệch?** Metric RPS theo pod; lệch rõ sau khi scale là dấu hiệu cân bằng theo connection.
- **Bẫy:** "Thêm pod là tải tự chia đều." Chỉ đúng với connection mới; connection sống lâu vẫn dính pod cũ.

::::deep[Hình thức triển khai, xếp tầng L4 trước L7, và chuyện TLS ở L4]
- **Phần cứng** (F5 BIG-IP): rất nhanh, đắt, kém linh hoạt; còn gặp ở ngân hàng, datacenter riêng.
- **Phần mềm** (Nginx, HAProxy, Envoy, Traefik): chạy trên máy thường, cấu hình bằng code.
- **Cloud** (AWS ALB/NLB, GCP Load Balancing, Cloudflare): tự scale, trả theo dùng; trên cloud thường là lựa chọn đầu tiên.

Hệ thống lớn hay **xếp tầng**: một lớp L4 ở ngoài cùng (anycast, NLB) chia connection cho cụm L7 (Envoy/Nginx) phía sau, cụm L7 mới đọc host, path, header để route vào service.

L4 **không bắt buộc pass-through TLS**: AWS NLB có listener TLS để terminate ngay ở L4; khác biệt là sau đó nó vẫn không route theo nội dung HTTP.
::::
