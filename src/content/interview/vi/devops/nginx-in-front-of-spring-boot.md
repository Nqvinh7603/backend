---
title: "Vì sao thường đặt Nginx trước Spring Boot thay vì mở thẳng ứng dụng ra Internet?"
level: junior
access: free
order: 250
tags: [nginx, reverse-proxy, tls, spring-boot]
posts: [reverse-proxy-nginx-routing, docker-cho-spring-boot]
related: [reverse-proxy-vs-forward-proxy, nginx-location-proxy-pass-rules, nginx-upstream-keepalive-buffering-retry]
---

## Trả lời ngắn

Tomcat nhúng trong Spring Boot **mở thẳng ra Internet được**, nhưng một reverse proxy chuyên dụng như **Nginx** làm tốt hơn các việc "ở rìa": **kết thúc TLS** và gia hạn certificate, **phục vụ file tĩnh**, **đệm client chậm**, nén, rate limit, **chia tải và rolling deploy** giữa nhiều instance. Ứng dụng chỉ nghe ở cổng nội bộ (8080) và lo **nghiệp vụ**.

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

## Tóm tắt

- Tomcat mở ra ngoài được, nhưng việc ở rìa nên giao cho proxy.
- Nginx: TLS, file tĩnh, đệm client chậm, nén, rate limit, chia tải.
- App nghe cổng nội bộ, chạy user thường.
- Phải cấu hình forwarded header ở cả hai phía.

## Câu hỏi nối tiếp

- **Trên Kubernetes có cần Nginx cạnh mỗi app?** Thường không: Ingress controller hoặc LB của cloud đã đứng ở rìa; thêm một Nginx nữa chỉ thêm hop.
- **Nginx có tự phát hiện instance chết?** Bản mã nguồn mở chỉ **bị động** (`max_fails`, `fail_timeout`): phải có request lỗi mới loại. Kiểm chủ động là NGINX Plus, hoặc dùng HAProxy/Envoy.
- **Bẫy:** "Có Nginx rồi thì app khỏi cần timeout." Nginx có `proxy_read_timeout` (mặc định 60 giây) của nó; app vẫn phải có timeout riêng cho DB và lời gọi ra ngoài.

::::deep[Đổi cấu hình không rớt kết nối và hai lỗi 502 hay gặp]
`nginx -t && nginx -s reload` kiểm cú pháp rồi nạp lại: worker cũ phục vụ nốt request đang chạy, worker mới nhận request mới, không có downtime. Hai nguồn 502 thường gặp sau proxy: app trả lời sau khi `keepalive_timeout` của Tomcat đã đóng kết nối mà Nginx vẫn tái sử dụng (đặt keepalive của Nginx ngắn hơn của app), và deploy dừng app trước khi Nginx ngừng gửi request tới nó (bật graceful shutdown, rút instance khỏi `upstream` trước).
::::
