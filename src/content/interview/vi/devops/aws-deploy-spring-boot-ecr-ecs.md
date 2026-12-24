---
status: hidden
title: "Pipeline deploy Spring Boot lên AWS (ECR rồi ECS) làm thế nào? Rolling khác blue/green ra sao?"
level: mid
access: pro
order: 1350
subtopic: aws-ops
tags: [aws, ecr, ecs, ci-cd, deploy]
posts: [ci-cd-pipeline-cho-backend, chien-luoc-deploy-rolling-blue-green-canary]
related: [ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment, docker-image-container-registry, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "Deploy ECS rolling đang chạy, task mới liên tục crash và không lên được. Cấu hình nào giúp tự quay về bản cũ?"
  options:
    - "Dùng tag `latest` cho image"
    - "Tăng số task cũ lên gấp đôi"
    - "Deployment circuit breaker bật rollback"
    - "Tắt health check của target group"
  answer: 2
  why: "Circuit breaker phát hiện task mới không lên được và rollback về bản ổn định. Tag `latest` làm khó biết đang chạy bản nào, tắt health check còn làm lỗi bị che đi."
  wrong:
    - "Tag `latest` chỉ quyết định image nào được kéo về, lại che mất bản nào đang chạy nên càng khó quay lại."
    - "Thêm task cũ chỉ giữ được tải; deployment hỏng vẫn tiếp tục thử khởi động task mới."
    - "Bỏ health check không làm task hết crash, còn ECS thì mất tín hiệu để biết bản mới hỏng."
---

## Trả lời ngắn

Pipeline build image, đẩy lên **ECR** (kho image của AWS), rồi bảo **ECS** thay task cũ bằng task chạy image mới.

```mermaid
flowchart LR
  G["Push code"] --> C["CI: test + build"] --> R["ECR"]
  R --> E["ECS service update"] --> L["ALB"]
```

**3 ý phải nói:**

1. Mỗi commit build một image gắn tag commit SHA.
2. ECS thay dần task cũ bằng task mới.
3. Health check lỗi thì tự rollback.

## 1. Các bước

- Test, build image (Dockerfile multi-stage), push lên ECR với tag SHA, không dùng `latest`.
- Đăng ký task definition mới trỏ image đó, rồi update service.
- CI đăng nhập AWS bằng OIDC role, không lưu access key.

## 2. Rolling hay blue/green

- **Rolling** (mặc định): `minimumHealthyPercent` và `maximumPercent` quyết định thay bao nhiêu task một lúc. Rẻ, đơn giản.
- **Blue/green**: dựng bản mới song song, chuyển traffic ở ALB, rollback bằng chuyển lại. Tạm thời tốn gấp đôi tài nguyên.

## 3. Điều kiện để deploy êm

Health check đúng, graceful shutdown, migration DB tương thích với cả bản cũ lẫn mới.

Hay gặp: task mới bị ALB đánh unhealthy rồi bị thay liên tục vì JVM chưa lên kịp. Đặt `healthCheckGracePeriodSeconds` của service dài hơn thời gian khởi động.

## Câu hỏi nối tiếp

- **Chống ghi đè tag?** Bật immutable tags trên ECR.
- **Quét lỗ hổng image?** ECR image scanning.
- **Bẫy:** deploy tag `latest`. Không biết đang chạy bản nào và rollback không rõ về đâu.
