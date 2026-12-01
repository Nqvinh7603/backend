---
title: "Vì sao thường đặt Nginx trước Spring Boot thay vì mở thẳng ứng dụng ra Internet?"
level: junior
access: free
order: 320
subtopic: proxy
tags: [nginx, reverse-proxy, tls, spring-boot]
posts: [reverse-proxy-nginx-routing, docker-cho-spring-boot]
related: [reverse-proxy-vs-forward-proxy]
quiz:
  question: "Đặt Nginx trước Spring Boot, nhưng app redirect người dùng về `http://` dù họ vào bằng HTTPS. Thiếu gì?"
  options:
    - "Forwarded header: Nginx gửi `X-Forwarded-Proto`, Spring Boot đọc nó"
    - "Cho Spring Boot chạy bằng root để nghe thẳng cổng 443 với TLS"
    - "Mở thêm cổng 8080 ra Internet song song với cổng của Nginx"
    - "Tăng timeout của Nginx để chờ app tự redirect cho đúng scheme"
  answer: 0
  why: "Nginx kết thúc TLS rồi gọi app qua HTTP, nên app chỉ biết scheme thật qua `X-Forwarded-Proto`; phải cấu hình cả hai phía. Chạy app bằng root vừa không sửa được redirect vừa bỏ mất lợi ích bảo mật của Nginx."
---

## Trả lời ngắn

Tomcat nhúng **mở thẳng ra Internet được**, nhưng **Nginx** làm tốt hơn các việc ở rìa: **kết thúc TLS**, **file tĩnh**, **đệm client chậm**, nén, rate limit, **chia tải** giữa nhiều instance. App chỉ nghe cổng nội bộ 8080 và lo **nghiệp vụ**.

```mermaid
flowchart TD
  C["Client HTTPS"] -->|"443"| N["Nginx: TLS, nén, rate limit"]
  N -->|"/static/"| F["File tĩnh từ đĩa"]
  N -->|"upstream + X-Forwarded-*"| A1["Spring Boot :8080"]
  N --> A2["Spring Boot :8081"]
```

**3 ý phải nói:**

1. Nginx gánh **TLS, file tĩnh, đệm client chậm, nén, rate limit, chia tải**; thread Tomcat không bị client chậm giữ.
2. **Bảo mật**: Nginx giữ cổng 80/443, JVM chạy **user thường** ở 8080; giấu header `Server`, trang lỗi Tomcat.
3. Phải cấu hình **forwarded header ở cả hai phía** (Nginx gửi, Spring Boot đọc), và app vẫn cần **timeout riêng**.

## 1. Nginx gánh những việc gì?

| Việc | Vì sao Nginx làm tốt hơn |
|---|---|
| TLS, HTTP/2, HTTP/3 | Cấu hình một chỗ, certbot gia hạn; không phải nhét certificate vào keystore Java |
| File tĩnh | Event loop + `sendfile` của kernel, không tốn heap JVM |
| Client chậm, upload | Đọc đủ request rồi mới chuyển vào app, thread Tomcat không bị giữ |
| Nén gzip/brotli, cache | Bớt CPU và băng thông cho app |
| Rate limit, chặn body lớn | `limit_req`, `client_max_body_size` trước khi request chạm app |
| Nhiều instance | `upstream` chia tải, rút từng instance khi deploy |

## 2. Còn lý do bảo mật?

- Cổng dưới 1024 cần quyền root hoặc `CAP_NET_BIND_SERVICE`; để **Nginx giữ 80/443**, JVM chạy user thường ở 8080.
- **Giấu chi tiết bên trong**: header `Server`, trang lỗi Tomcat, stack trace.
- Một lớp để đặt **WAF, allowlist IP** cho `/actuator`.

## 3. Cấu hình tối thiểu trông thế nào?

```nginx
upstream app { server 127.0.0.1:8080; server 127.0.0.1:8081; keepalive 32; }
server {
  listen 443 ssl; http2 on;
  location /static/ { root /srv/www; expires 30d; }
  location / {
    proxy_pass http://app;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Spring Boot cần đọc header forwarded để biết client dùng HTTPS và IP thật.

## Câu hỏi nối tiếp

- **Trên Kubernetes có cần Nginx cạnh mỗi app?** Thường không: Ingress controller hoặc LB của cloud đã đứng ở rìa; thêm một Nginx nữa chỉ thêm hop.
- **Nginx có tự phát hiện instance chết?** Bản mã nguồn mở chỉ **bị động** (`max_fails`, `fail_timeout`): phải có request lỗi mới loại. Kiểm chủ động là NGINX Plus, hoặc dùng HAProxy/Envoy.
- **Bẫy:** "Có Nginx rồi thì app khỏi cần timeout." Nginx có `proxy_read_timeout` (mặc định 60 giây) của nó; app vẫn phải có timeout riêng cho DB và lời gọi ra ngoài.

::::deep[Đổi cấu hình không rớt kết nối và hai lỗi 502 hay gặp]
`nginx -t && nginx -s reload` kiểm cú pháp rồi nạp lại: worker cũ phục vụ nốt request đang chạy, worker mới nhận request mới, không có downtime. Hai nguồn 502 thường gặp sau proxy: app trả lời sau khi `keepalive_timeout` của Tomcat đã đóng kết nối mà Nginx vẫn tái sử dụng (đặt keepalive của Nginx ngắn hơn của app), và deploy dừng app trước khi Nginx ngừng gửi request tới nó (bật graceful shutdown, rút instance khỏi `upstream` trước).
::::
