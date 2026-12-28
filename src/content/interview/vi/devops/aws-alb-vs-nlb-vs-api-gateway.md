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

ALB chia tải HTTP theo path, host. NLB chuyển TCP/UDP, có IP tĩnh. API Gateway lo xác thực, giới hạn và tính tiền theo request.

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

## 1. Báo cáo chạy 40 giây

Đặt sau API Gateway, client nhận lỗi 504 ở giây 29 dù service vẫn đang tính (REST API regional xin tăng được). Đặt sau ALB thì qua, vì idle timeout mặc định là 60 giây. Việc còn dài hơn thì trả mã job ngay rồi xử lý bất đồng bộ.

## 2. Đối tác đòi IP cố định để whitelist

Dùng NLB, gắn Elastic IP cho từng AZ rồi đưa đối tác danh sách đó. IP của ALB và API Gateway thay đổi theo thời gian, ai ghi cứng là có ngày mất kết nối.

Vẫn cần route `/api/*` và `/admin/*` thì đặt NLB phía trước, trỏ vào ALB. WAF và đăng nhập OIDC cũng gắn ở ALB.

## 3. Tiền theo giờ và tiền theo request

Service Spring Boot chạy cả ngày, traffic lớn và đều thì ALB rẻ hơn hẳn. API Gateway có lợi khi ít request, khi phía sau là Lambda, hoặc khi cần usage plan theo từng khách. Nó cũng gọi được vào ALB private qua VPC link.

## Câu hỏi nối tiếp

- **WebSocket?** ALB và API Gateway đều được; kết nối giữ lâu thường hợp ALB hơn, vì API Gateway cắt mỗi kết nối sau 2 giờ.
- **Health check khác gì?** ALB kiểm HTTP path; NLB mặc định kiểm TCP, chọn được HTTP/HTTPS.
- **Bẫy:** Cho upload file lớn đi qua API Gateway thì đụng giới hạn payload 10 MB. Để client đẩy thẳng lên S3 bằng presigned URL.
