---
status: hidden
title: "Chạy Java service trên ECS Fargate, EKS hay Lambda: chọn thế nào? Cold start xử lý ra sao?"
level: mid
access: pro
order: 1330
subtopic: aws-ops
tags: [aws, ecs, eks, lambda, java]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, kubernetes-requests-limits-jvm-hpa]
quiz:
  question: "Cold start của Lambda Java chậm vài giây khiến API đầu phiên bị trễ. Cách nào giảm mà vẫn giữ Java và vẫn chạy trên Lambda?"
  options:
    - "Chuyển sang EKS"
    - "Giảm memory của function xuống thấp nhất"
    - "Tăng timeout của function"
    - "Bật SnapStart (hoặc provisioned concurrency) và giảm dependency"
  answer: 3
  why: "SnapStart khôi phục snapshot sau bước init nên khởi động nhanh hơn nhiều; provisioned concurrency giữ sẵn instance. Giảm memory còn làm CPU yếu đi, tăng timeout không giảm cold start."
  wrong:
    - "Pod chạy thường trực thì hết cold start, nhưng phải bỏ Lambda và nuôi cả cluster chỉ vì vài giây trễ."
    - "Lambda cấp CPU theo memory, nên giảm memory làm bước init của JVM còn chậm hơn."
    - "Timeout chỉ cho function chạy lâu hơn trước khi bị cắt; thời gian khởi động vẫn y nguyên."
---

## Trả lời ngắn

Cả ba chạy code mà bạn đỡ phải quản máy chủ. **ECS Fargate** chạy container đơn giản, **EKS** là Kubernetes, **Lambda** chạy theo từng request.

| | ECS Fargate | EKS | Lambda |
|---|---|---|---|
| Chạy | container | pod | function |
| Vận hành | thấp | cao | rất thấp |
| Hợp khi | ít service, team nhỏ | đã dùng Kubernetes | việc thưa, theo event |

**3 ý phải nói:**

1. Ít service, ít người vận hành: ECS Fargate.
2. Đã dùng Kubernetes: EKS.
3. Việc ngắn, thưa, theo event: Lambda.

## 1. ECS và EKS

- ECS đơn giản, gắn chặt AWS, không tính phí control plane.
- EKS là Kubernetes chuẩn, nhiều công cụ nhưng phức tạp hơn nhiều.
- Fargate không phải quản node; chạy trên EC2 thì rẻ hơn khi tải ổn định nhưng tự quản node.

## 2. Lambda và cold start của Java

- Lần gọi đầu phải khởi động JVM, chậm hơn Node hay Go.
- **SnapStart** chụp snapshot sau init rồi khôi phục: giảm cold start đáng kể. Thứ tạo lúc init (connection, token, số ngẫu nhiên) bị chụp theo, phải tạo lại sau khi khôi phục.
- Cách khác: GraalVM native image, giảm dependency, provisioned concurrency (tốn tiền).
- Giới hạn mỗi lần chạy 15 phút. Lambda gọi RDS nên đi qua RDS Proxy; không thì mỗi instance giữ connection riêng và dễ cạn `max_connections`.

## Câu hỏi nối tiếp

- **API tải ổn định cả ngày?** Container thường rẻ hơn Lambda.
- **Spring Boot trên Lambda?** Spring Cloud Function hoặc `aws-serverless-java-container`.
- **Bẫy:** chọn EKS cho 3 service vì "ai cũng dùng". Công vận hành lớn hơn lợi ích.
