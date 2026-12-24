---
status: hidden
title: "Vì sao thường đặt Nginx trước Spring Boot thay vì mở thẳng ứng dụng ra Internet?"
level: junior
access: pro
order: 420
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
  wrong:
    - "Đó là bỏ Nginx chứ không phải sửa lỗi. Và app chạy root mà bị chiếm thì mất cả máy."
    - "Mở 8080 là cho người ngoài vào thẳng app bằng HTTP, bỏ qua TLS của Nginx. Redirect vẫn sai như cũ."
    - "Timeout không liên quan: app không biết request gốc là HTTPS, chờ bao lâu nó cũng redirect về `http://`."
---

## Trả lời ngắn

Tomcat nhúng **mở thẳng ra Internet được**, nhưng **Nginx** làm tốt hơn việc ở cửa vào: **TLS**, **file tĩnh**, **đệm client chậm**, **chia tải** nhiều instance. App chỉ nghe cổng nội bộ 8080.

```mermaid
flowchart TD
  C["Client HTTPS"] -->|"443"| N["Nginx: TLS, nén, rate limit"]
  N -->|"/static/"| F["File tĩnh từ đĩa"]
  N -->|"upstream + X-Forwarded-*"| A1["Spring Boot :8080"]
  N --> A2["Spring Boot :8081"]
```



**3 ý phải nói:**

1. Nginx gánh TLS, file tĩnh.
2. JVM chạy user thường.
3. Forwarded header ở cả hai phía.

## 1. Nginx gánh những việc gì?

Giống lễ tân khách sạn: đón khách, kiểm giấy tờ, chỉ đường, để đầu bếp (app) chỉ lo nấu.

| Việc | Vì sao Nginx làm tốt hơn |
|---|---|
| TLS, HTTP/2 | cấu hình một chỗ, tự gia hạn chứng chỉ |
| File tĩnh | không tốn bộ nhớ JVM |
| Client chậm, upload | đọc đủ request rồi mới chuyển vào, thread Tomcat không bị giữ |
| Nhiều instance | chia tải, rút từng instance khi deploy |

Cổng dưới 1024 cần quyền root, nên để Nginx giữ 80/443 và JVM chạy user thường.

## 2. Cấu hình tối thiểu?

```nginx
upstream app { server 127.0.0.1:8080; server 127.0.0.1:8081; }
server {
  listen 443 ssl; http2 on;
  location / {
    proxy_pass http://app;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host $host;                                  # thiếu thì app thấy Host là "app"
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;  # IP client thật
  }
}
```

Nginx gọi app bằng HTTP, nên app chỉ biết người dùng vào bằng HTTPS qua `X-Forwarded-Proto`. Spring Boot phải bật đọc header này (`server.forward-headers-strategy=native`), nếu không sẽ redirect về `http://`.

## Câu hỏi nối tiếp

- **Trên Kubernetes có cần Nginx cạnh mỗi app?** Thường không; Ingress hoặc load balancer của cloud đã đứng ở cửa vào.
- **Đổi cấu hình không downtime?** `nginx -t && nginx -s reload`.
- **Mỗi lần deploy app, người dùng thấy 502?** Nginx gọi vào lúc app đang restart. Chạy hai instance, restart từng cái; request quá 60 giây thì ra 504 do `proxy_read_timeout`.
- **Bẫy:** "Có Nginx rồi thì app khỏi cần timeout." App vẫn cần timeout riêng cho DB và lời gọi ra ngoài.
