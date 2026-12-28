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

ECS Fargate chạy container mà không phải quản máy chủ, EKS là Kubernetes do AWS dựng sẵn, Lambda chạy function theo từng request. Chọn theo số service, số người vận hành và kiểu tải.

| | ECS Fargate | EKS | Lambda |
|---|---|---|---|
| Chạy | container | pod | function |
| Vận hành | thấp | cao | rất thấp |
| Hợp khi | ít service, team nhỏ | đã dùng Kubernetes | việc thưa, theo event |

**3 ý phải nói:**

1. Ít service, ít người vận hành: ECS Fargate.
2. Đã dùng Kubernetes: EKS.
3. Việc ngắn, thưa, theo event: Lambda.

## 1. ECS Fargate hay EKS cho team nhỏ

Có sẵn image Spring Boot thì ECS Fargate ít việc nhất: khai CPU, RAM, số task, AWS lo máy bên dưới. ECS không tính phí control plane, đổi lại cấu hình của nó chỉ dùng được trên AWS.

EKS đáng công khi team đã quen Kubernetes hoặc cần bộ công cụ của nó, đổi lại phải nâng version và trông cluster.

Tải đều thì chạy ECS hay EKS trên EC2 rẻ hơn Fargate, nhưng bạn tự quản node.

## 2. Giảm cold start Java trên Lambda

Lần đầu phải khởi động JVM rồi nạp class, nên chậm hơn Node hay Go. Thử SnapStart trước: AWS chụp trạng thái sau bước init, lần sau khôi phục từ đó. Connection, token hay số ngẫu nhiên tạo lúc init cũng bị chụp theo, phải tạo lại sau khi khôi phục.

Bớt dependency cũng giúp. Chưa đủ nhanh thì dùng provisioned concurrency (trả tiền giữ sẵn instance) hoặc GraalVM native image.

## 3. Giới hạn 15 phút và connection DB của Lambda

Mỗi lần chạy tối đa 15 phút, job dài hơn thì dùng container. Mỗi instance Lambda giữ connection DB riêng, traffic tăng vọt là dễ cạn `max_connections`, nên gọi RDS qua RDS Proxy.

## Câu hỏi nối tiếp

- **API tải ổn định cả ngày?** Container thường rẻ hơn Lambda.
- **Spring Boot trên Lambda?** Spring Cloud Function hoặc `aws-serverless-java-container`.
- **Bẫy:** Dựng EKS cho 3 service vì thấy nơi khác dùng. Công vận hành lớn hơn phần lợi thu về.
