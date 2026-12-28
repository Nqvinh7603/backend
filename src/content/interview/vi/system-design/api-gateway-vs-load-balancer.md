---
title: "API gateway khác load balancer thế nào, và hai thứ đứng cùng nhau ra sao?"
level: mid
access: pro
order: 230
subtopic: building-blocks
tags: [api-gateway, load-balancer, architecture]
posts: [spring-cloud-config-discovery-gateway, reverse-proxy-nginx-routing]
related: [api-gateway-spring-cloud-gateway, load-balancer-how-it-works, reverse-proxy-vs-forward-proxy]
quiz:
  question: "Cần giới hạn mỗi API key 100 request/phút và chặn request thiếu token. Thành phần nào lo việc này?"
  options:
    - "API gateway: xác thực và rate limit theo client là việc của nó"
    - "Load balancer L4, vì nó đứng ngoài cùng và thấy mọi request"
    - "Load balancer, nhờ health check loại client gọi quá nhiều"
    - "Không cần gì: thêm instance thì không cần rate limit nữa"
  answer: 0
  why: "Load balancer chỉ trả lời request tới instance nào; nó không hiểu token hay client. Xác thực và rate limit theo client là phần quản lý API của gateway, health check chỉ kiểm instance."
  wrong:
    - "L4 chỉ thấy IP và port, không đọc được header HTTP nên không biết API key hay token."
    - "Health check kiểm instance phía sau còn sống không, chứ không đếm request của từng client."
    - "Thêm instance chỉ tăng sức chịu tải. Client gọi quá hạn mức hay thiếu token vẫn lọt vào."
---

## Trả lời ngắn

Load balancer chia request cho các instance còn khoẻ. API gateway quản lý lời gọi API: ai được gọi, gọi bao nhiêu lần, vào service nào. Thường load balancer đứng trước cụm gateway.

```mermaid
flowchart TD
  C["Client"] --> LB["Load balancer"]
  LB -->|"chia tải"| GW["Cụm API gateway"]
  GW -->|"auth, rate limit, route"| D["LB / service discovery"]
  D --> S["Instance service đích"]
```

**3 ý phải nói:**

1. LB trả lời "instance nào?".
2. Gateway lo xác thực, rate limit theo client.
3. Thường LB đứng trước gateway.

## 1. Load balancer chọn instance, API gateway kiểm quyền gọi

Đối tác gọi `GET /orders/42` kèm một API key. Load balancer nhận request trước, xem health check để biết instance nào còn chạy rồi chuyển tới đó. Nó không quan tâm API key kia của ai.

Gateway nhận tiếp và đọc header. Key sai thì trả 401, key đã gọi quá 100 lần trong phút này thì trả 429. Hợp lệ thì gateway nhìn đường dẫn `/orders/**` và chuyển sang `order-service`. AWS ALB, HAProxy là load balancer; Spring Cloud Gateway, Kong là API gateway.

## 2. Load balancer đứng trước cụm API gateway

```text
Internet → CDN → LB (TLS) → cụm API gateway → order-service, user-service…
```

Nếu gateway chỉ có một instance thì nó chết là cả hệ thống ngừng nhận request. Vì thế gateway chạy nhiều instance, với load balancer phía trước. Phía sau, việc chọn instance của `order-service` do load balancer nội bộ hoặc service discovery lo.

## 3. Hệ thống vài service có thể chỉ cần Nginx

Một Nginx vừa giữ TLS, vừa route theo path, vừa chia tải là đủ cho vài service nội bộ. Nên thêm gateway khi phải xác thực tập trung, đặt quota cho từng client hoặc mở API cho đối tác. Đổi lại, mỗi request đi thêm một chặng mạng.

## Câu hỏi nối tiếp

- **Rate limit đặt ở đâu?** Theo IP thì ở CDN hoặc load balancer; theo user, API key thì ở gateway.
- **Gateway thay được load balancer không?** Không hẳn, vì chính cụm gateway vẫn cần thứ đứng trước để chia tải.
- **Bẫy:** Gateway đã kiểm token mà service bỏ luôn phân quyền thì user A đọc được đơn của user B. Chỉ `order-service` biết đơn 42 thuộc về ai.
