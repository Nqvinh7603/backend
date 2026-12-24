---
title: "Đặt app sau ALB thì log toàn IP nội bộ, sau NLB thì lại thấy IP client. Vì sao, và lấy IP thật thế nào?"
level: mid
access: pro
order: 1430
subtopic: aws-deep
tags: [aws, alb, nlb, x-forwarded-for, proxy-protocol, networking]
posts: [resize-ec2-khong-downtime]
related: [aws-alb-vs-nlb-vs-api-gateway, reverse-proxy-vs-forward-proxy, l4-vs-l7-load-balancer]
quiz:
  question: "App Spring Boot sau ALB, `request.getRemoteAddr()` luôn trả `10.0.x.x`. Sửa đúng là gì?"
  options:
    - "Chuyển sang NLB vì ALB không biết IP client"
    - "Bật `server.forward-headers-strategy=native` để đọc `X-Forwarded-For` do ALB thêm vào"
    - "Bật Proxy Protocol v2 trên target group của ALB"
    - "Mở security group của app cho 0.0.0.0/0"
  answer: 1
  why: "ALB kết thúc kết nối và mở kết nối mới tới app, nên IP nguồn là IP của ALB. IP client nằm trong `X-Forwarded-For`; Spring Boot đọc nó khi bật forward headers. Proxy Protocol là tính năng của NLB."
  wrong:
    - "ALB biết IP client và ghi nó vào `X-Forwarded-For`. Chỉ cần app đọc header đó, không phải đổi load balancer."
    - "Proxy Protocol v2 là thuộc tính target group của NLB. ALB không có, nó dùng `X-Forwarded-For`."
    - "Security group chỉ quyết định ai kết nối được. Kết nối tới app vẫn đến từ ALB nên IP vẫn là `10.0.x.x`."
---

## Trả lời ngắn

**ALB** mở kết nối mới tới app, nên IP thật nằm trong **`X-Forwarded-For`**. **NLB** chuyển gói tin, **giữ IP client** (target instance) hoặc gửi qua **Proxy Protocol v2**.

```mermaid
flowchart LR
  C["Client 1.2.3.4"] --> A["ALB"]
  A -->|"nguồn 10.0.1.5<br/>X-Forwarded-For: 1.2.3.4"| S1["App"]
  C --> N["NLB"]
  N -->|"nguồn 1.2.3.4"| S2["App"]
```

**3 ý phải nói:**

1. ALB: đọc `X-Forwarded-For`, chỉ tin proxy mình.
2. NLB: giữ IP hoặc Proxy Protocol.
3. Giữ IP thì security group mở theo IP client.

## 1. Lấy IP sau ALB

Giống thư đi qua bưu điện trung gian: phong bì mới ghi địa chỉ bưu điện, người gửi thật ghi ở trong thư.

```properties
# Tomcat RemoteIpValve, tin dải IP nội bộ
server.forward-headers-strategy=native
```

Sau đó `getRemoteAddr()` trả IP client. Đọc header **từ phải sang**, bỏ các IP proxy của mình; phần tử đầu tiên client tự giả được.

## 2. NLB: giữ IP hay Proxy Protocol?

| Cách | Khi nào |
|---|---|
| Client IP preservation | target instance: mặc định bật. Target IP với TCP/TLS: mặc định tắt, bật được khi target cùng VPC (hoặc VPC peering cùng region) |
| Proxy Protocol v2 | không giữ được IP: traffic qua PrivateLink hay Transit Gateway, hoặc đã tắt preservation |

Proxy Protocol thêm một header nhị phân ở đầu kết nối: phía nhận (Nginx `listen 443 proxy_protocol;`) phải bật, không thì mọi request lỗi.

## 3. Chọn ALB hay NLB?

- **ALB**: HTTP, route theo path/host, WAF, xác thực OIDC.
- **NLB**: TCP/UDP, IP tĩnh, gRPC hoặc TLS đi thẳng tới app, PrivateLink.
- Cần cả hai: NLB phía trước (IP tĩnh) trỏ vào ALB.

## Câu hỏi nối tiếp

- **So đủ ALB, NLB, API Gateway?** Xem [ALB, NLB hay API Gateway](https://steelreed.com/interview/devops/aws-alb-vs-nlb-vs-api-gateway/).
- **Bật giữ IP xong health check vẫn đạt mà client timeout?** Security group của target chỉ mở cho dải VPC, chưa mở cho IP client.
- **Bẫy:** giữ IP client, máy tự gọi chính nó qua NLB thì kết nối treo (gói trả lời không về NLB).
