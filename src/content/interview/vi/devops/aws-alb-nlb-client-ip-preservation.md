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

ALB mở kết nối mới tới app, nên IP thật nằm trong `X-Forwarded-For`. NLB giữ được IP client, hoặc gửi nó qua Proxy Protocol v2.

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

## 1. Lấy IP client từ `X-Forwarded-For` sau ALB

`10.0.1.5` trong log là IP của ALB. ALB nhận kết nối của client, đọc HTTP, rồi mở một kết nối khác tới app, nên `getRemoteAddr()` chỉ thấy ALB. Spring Boot cần một dòng để lấy IP client từ header:

```properties
# Tomcat RemoteIpValve, tin dải IP nội bộ
server.forward-headers-strategy=native
```

## 2. Chống giả mạo header `X-Forwarded-For`

Client tự gửi header giả `9.9.9.9`, ALB nối IP thật vào cuối thành `9.9.9.9, 1.2.3.4`. Code nào lấy phần tử đầu sẽ nhận IP giả. Đọc từ phải sang, bỏ các proxy của mình, IP đầu tiên còn lại là client. `RemoteIpValve` làm đúng như vậy.

## 3. NLB giữ IP client và Proxy Protocol v2

Target là instance thì giữ IP bật sẵn. Target là IP với TCP/TLS thì mặc định tắt, bật được khi target cùng VPC hoặc ở VPC peering cùng region.

Traffic qua PrivateLink hay Transit Gateway không giữ được IP, lúc đó dùng Proxy Protocol v2. Nó chèn một header nhị phân vào đầu kết nối, nên phía nhận cũng phải bật (Nginx: `listen 443 proxy_protocol;`), không thì mọi request lỗi.

Đừng chọn NLB chỉ để thấy IP. HTTP cần route theo path, WAF hay OIDC thì dùng ALB; NLB dành cho TCP/UDP, IP tĩnh, TLS đi thẳng tới app.

## Câu hỏi nối tiếp

- **So đủ ALB, NLB, API Gateway?** Xem [ALB, NLB hay API Gateway](https://steelreed.com/interview/devops/aws-alb-vs-nlb-vs-api-gateway/).
- **Bật giữ IP xong health check vẫn đạt mà client timeout?** Security group của target chỉ mở cho dải VPC, chưa mở cho IP client.
- **Bẫy:** Khi giữ IP client, một máy gọi chính nó qua NLB sẽ treo, vì gói trả lời không quay về NLB.
