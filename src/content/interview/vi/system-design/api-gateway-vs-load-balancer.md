---
title: "API gateway khác load balancer thế nào, và hai thứ đứng cùng nhau ra sao?"
level: mid
access: free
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
---

## Trả lời ngắn

**Load balancer** lo **chia tải**: request tới instance nào còn khoẻ. **API gateway** lo **quản lý API**: ai được gọi, gọi bao nhiêu lần, vào service nào. Hai thứ **bổ sung** cho nhau, không thay nhau.

```mermaid
flowchart TD
  C["Client"] --> LB["Load balancer"]
  LB -->|"chia tải"| GW["Cụm API gateway"]
  GW -->|"auth, rate limit, route"| D["LB / service discovery"]
  D --> S["Instance service đích"]
```

**3 ý phải nói:**

1. **LB** (L4 hoặc L7): health check, thuật toán chia tải, TLS; không hiểu nghiệp vụ, chỉ trả lời "instance nào?".
2. **Gateway** (L7): xác thực, **rate limit theo client**, route theo API, transform, gộp response.
3. Thường **LB trước, gateway sau**; gateway vẫn cần **LB/discovery** để chọn instance. Hệ nhỏ: một reverse proxy có thể đủ.

## 1. Khác nhau ở đâu?

| Tiêu chí | Load balancer | API gateway |
|---|---|---|
| Câu hỏi trả lời | "Instance nào?" | "Có được gọi không, gọi vào đâu?" |
| Tầng | L4 hoặc L7 | L7, hiểu API |
| Việc chính | Health check, thuật toán chia tải, TLS | Xác thực, rate limit theo client, route theo API, transform, gộp |
| Hiểu nghiệp vụ | Không | Một phần (route, quota, version) |
| Ví dụ | AWS ALB/NLB, HAProxy, Nginx | Spring Cloud Gateway, Kong, AWS API Gateway, Apigee |

## 2. Xếp chúng thế nào trong thực tế?

```text
Internet → CDN/WAF → LB (L4/L7, TLS) → cụm API gateway
        → (discovery + LB nội bộ) → order-service, user-service…
```

- **LB ngoài cùng** gánh traffic thô, kết thúc TLS, chia cho nhiều instance gateway.
- **Gateway** kiểm token, rate limit theo user/API key, gắn `X-User-Id`, route `/orders/**` → order-service.
- Bên trong, việc chọn pod của order-service là **Kubernetes Service** hoặc client-side LB.

## 3. Hệ nhỏ có cần cả hai?

- **Không bắt buộc**. Một Nginx hay ALB với route theo path, TLS và rate limit theo IP đủ cho vài service.
- Cần gateway khi có **xác thực tập trung, quota theo client, nhiều phiên bản API, đối tác bên ngoài**.
- Ranh giới đang mờ dần: ALB có xác thực OIDC, Envoy/Kong vừa là LB vừa là gateway. Hãy chọn theo **việc cần làm**, không theo tên sản phẩm.

## Câu hỏi nối tiếp

- **Gateway có thể thay LB không?** Gateway tự chia tải cho service phía sau được, nhưng chính cụm gateway vẫn cần một thứ đứng trước để chia cho nó.
- **Rate limit đặt ở đâu?** Theo IP thô ở LB/CDN; theo user, API key, gói dịch vụ ở gateway.
- **Bẫy:** "Gateway kiểm token rồi thì service khỏi phân quyền." Gateway biết **ai** gọi; chỉ service biết người đó **được làm gì** với dữ liệu cụ thể.

::::deep[Dễ nhớ bằng hình ảnh toà nhà]
Load balancer như **người điều phối thang máy**: chỉ lo chia người cho thang còn chạy, không hỏi bạn là ai. API gateway như **lễ tân kiêm bảo vệ**: kiểm thẻ ra vào, giới hạn số lần vào, chỉ đúng phòng, có khi gom giấy tờ từ nhiều phòng giúp bạn. Toà nhà đông người thì cần cả hai, và lễ tân cũng phải có nhiều người, có người điều phối cho từng quầy.
::::
