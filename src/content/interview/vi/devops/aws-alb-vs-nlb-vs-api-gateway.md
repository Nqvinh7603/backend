---
status: hidden
title: "ALB, NLB hay API Gateway: đặt cái nào trước service trên AWS? Timeout, IP tĩnh và chi phí khác nhau ra sao?"
level: mid
access: pro
order: 1420
subtopic: aws-deep
tags: [aws, alb, nlb, api-gateway, networking]
posts: []
related: [aws-ec2-auto-scaling-alb-spring-boot, api-gateway-vs-load-balancer, cloudfront-alb-s3-oac-caching-invalidation]
quiz:
  question: "Đối tác yêu cầu whitelist một địa chỉ IP cố định của API bạn. Đặt gì phía trước?"
  options:
    - "NLB gắn Elastic IP ở mỗi AZ"
    - "ALB, vì ALB có IP cố định theo AZ"
    - "API Gateway, vì endpoint có IP tĩnh"
    - "CloudFront với một IP riêng"
  answer: 0
  why: "NLB có một IP tĩnh mỗi AZ và gắn được Elastic IP. IP của ALB và API Gateway đổi theo thời gian, chỉ nên trỏ bằng DNS. Cần cả routing HTTP thì đặt NLB trước ALB."
  wrong:
    - "IP của ALB do AWS quản và đổi theo thời gian; chỉ nên gọi ALB qua DNS name."
    - "Endpoint của API Gateway là một DNS name, các IP đứng sau thay đổi theo thời gian."
    - "CloudFront mặc định trả lời từ một dải IP edge lớn và thay đổi, không có một IP riêng cho bạn."
---

## Trả lời ngắn

**ALB** chia tải HTTP ở tầng 7 (đọc path, host). **NLB** chuyển TCP/UDP ở tầng 4, rất nhanh, có **IP tĩnh**. **API Gateway** quản lý API: xác thực, giới hạn, tính tiền **theo request**.

| | ALB | NLB | API Gateway |
|---|---|---|---|
| Tầng | 7, HTTP | 4, TCP/UDP | API, HTTP |
| IP tĩnh | không | có, Elastic IP | không |
| Timeout | idle 60 s, chỉnh được | idle 350 s, TCP chỉnh được | 29–30 s |
| Tiền | theo giờ + tải | theo giờ + tải | theo request |

**3 ý phải nói:**

1. HTTP thường ngày: ALB.
2. IP tĩnh, TCP/UDP, TLS passthrough: NLB.
3. Lambda, API key, ít traffic: API Gateway.

## 1. Chọn theo câu hỏi nào?

Như cổng toà nhà: lễ tân đọc giấy tờ (ALB), cửa quay chỉ đếm người (NLB), quầy vé tính tiền từng lượt (API Gateway).

- Cần route `/api/*` và `/admin/*`, gắn WAF, đăng nhập OIDC ở cổng: ALB.
- Cần IP whitelist, giữ IP client gốc, TCP lạ (MQTT, DB proxy): NLB.
- API cho Lambda, usage plan theo khách, không muốn trông server: API Gateway.

## 2. Bẫy hay gặp

- **Timeout**: API Gateway cắt integration ở 29 s (REST regional xin tăng được). Việc dài hơn: job bất đồng bộ.
- **Tiền**: traffic đều và lớn thì tính theo request đắt hơn hẳn ALB.
- **IP**: IP của ALB đổi; khách hardcode IP sẽ gãy.

## 3. Ghép nhiều tầng được không?

Được: CloudFront → ALB, hoặc NLB → ALB khi vừa cần IP tĩnh vừa cần route HTTP. API Gateway gọi vào ALB private qua **VPC link**.

## Câu hỏi nối tiếp

- **WebSocket?** ALB và API Gateway đều được; kết nối giữ lâu thường hợp ALB hơn.
- **Health check khác gì?** ALB kiểm HTTP path; NLB mặc định kiểm TCP, chọn được HTTP/HTTPS.
- **Bẫy:** đưa API upload file lớn qua API Gateway, đụng giới hạn payload 10 MB.
