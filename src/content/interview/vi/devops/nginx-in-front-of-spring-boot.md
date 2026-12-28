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

Tomcat nhúng ra thẳng Internet vẫn chạy. Đặt Nginx phía trước để nó lo TLS, file tĩnh, client chậm và chia tải.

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

## 1. Nginx xử lý client chậm, file tĩnh và TLS

Điện thoại mạng yếu upload ảnh có thể mất cả phút. Nếu Tomcat đứng ngoài cùng, một thread phải ngồi đọc suốt phút đó, và vài trăm người như vậy là hết thread. Nginx mặc định nhận đủ request rồi mới chuyển vào, nên Tomcat chỉ bận lúc xử lý thật.

File tĩnh cũng do Nginx trả thẳng từ đĩa, không qua JVM. Chứng chỉ TLS đặt và gia hạn ở một chỗ.

Trên Linux, cổng dưới 1024 thường cần root. Nginx giữ 80 và 443, app nghe 8080 bằng user thường, có bị chiếm cũng không mất cả máy.

## 2. Cấu hình Nginx chia tải hai instance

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

Khối `upstream` chia request cho cổng 8080 và 8081. Khi deploy thì restart từng cổng một, cổng kia vẫn trả lời.

## 3. Sửa redirect về `http://` bằng `X-Forwarded-Proto`

Nginx đã gỡ TLS và gọi app bằng HTTP, nên app tưởng người dùng cũng vào bằng HTTP. `X-Forwarded-Proto` mang scheme thật sang. Spring Boot phải được bật đọc nó bằng `server.forward-headers-strategy=native`, thiếu một trong hai phía là redirect vẫn sai.

Đừng mở thêm 8080 ra ngoài: người gọi thẳng vào đó đi bằng HTTP, bỏ qua TLS của Nginx.

## Câu hỏi nối tiếp

- **Trên Kubernetes có cần Nginx cạnh mỗi app không?** Thường không, đã có Ingress hoặc load balancer của cloud.
- **Đổi cấu hình mà không downtime?** `nginx -t && nginx -s reload`.
- **502 khác 504 thế nào?** 502 là Nginx không gọi được app, ví dụ app đang restart. 504 là app không trả lời trong `proxy_read_timeout`, mặc định 60 giây.
- **Bẫy:** Có Nginx rồi mà bỏ timeout trong app thì khi DB treo, Nginx trả 504 nhưng thread Tomcat vẫn kẹt phía sau.
