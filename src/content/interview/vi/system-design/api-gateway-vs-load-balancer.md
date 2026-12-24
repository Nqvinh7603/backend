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

**Load balancer** lo **chia tải**: request tới instance nào còn khoẻ. **API gateway** lo **quản lý API**: ai được gọi, gọi bao nhiêu lần, vào service nào. Hai thứ **bổ sung** cho nhau.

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

## 1. Khác nhau ở đâu?

Giống toà nhà văn phòng: người điều phối thang máy (LB) chỉ chia người cho thang còn chạy, không hỏi bạn là ai; lễ tân (gateway) kiểm thẻ, giới hạn số lần vào và chỉ đúng phòng.

| | Load balancer | API gateway |
|---|---|---|
| Câu hỏi | "Instance nào?" | "Có được gọi không, vào đâu?" |
| Việc chính | Health check, chia tải, TLS | Xác thực, rate limit theo client, route theo API |
| Ví dụ | AWS ALB, HAProxy, Nginx | Spring Cloud Gateway, Kong |

## 2. Xếp chúng thế nào?

```text
Internet → CDN → LB (TLS) → cụm API gateway → order-service, user-service…
```

- **LB ngoài cùng** chia traffic cho nhiều instance gateway.
- **Gateway** kiểm token, rate limit theo API key, route `/orders/**` → order-service.

## 3. Hệ nhỏ có cần cả hai?

**Không bắt buộc.** Một Nginx với route theo path và TLS đủ cho vài service. Cần gateway khi có **xác thực tập trung, quota theo client, đối tác bên ngoài**.

## Câu hỏi nối tiếp

- **Rate limit đặt ở đâu?** Theo IP ở LB/CDN; theo user, API key ở gateway.
- **Gateway thay được LB không?** Chính cụm gateway vẫn cần một thứ đứng trước để chia tải.
- **Bẫy:** "Gateway kiểm token rồi thì service khỏi phân quyền." Gateway biết ai gọi; chỉ service biết người đó được làm gì.
