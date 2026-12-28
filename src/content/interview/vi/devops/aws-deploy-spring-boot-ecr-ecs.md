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

CI build image, đẩy lên ECR (kho image của AWS), rồi bảo ECS thay task cũ bằng task chạy image mới.

```mermaid
flowchart LR
  G["Push code"] --> C["CI: test + build"] --> R["ECR"]
  R --> E["ECS service update"] --> L["ALB"]
```

**3 ý phải nói:**

1. Mỗi commit một image, tag là commit SHA.
2. ECS thay dần task cũ.
3. Bật circuit breaker để tự rollback.

## 1. CI đẩy image lên ECR và deploy ECS

CI chạy test, build image bằng Dockerfile multi-stage rồi push lên ECR với tag `a1b2c3d`. Sau đó nó đăng ký một task definition mới trỏ vào đúng image này và update service. CI vào AWS bằng role qua OIDC, nên không phải lưu access key nào.

Nhìn tag trong task definition là biết code nào đang chạy. Muốn quay lại thì trỏ service về task definition trước.

## 2. So sánh rolling và blue/green trên ECS

ECS mặc định chạy rolling. Service 4 task với `minimumHealthyPercent` 100 và `maximumPercent` 200 thì lúc deploy có thể lên tới 8 task, và ECS giữ ít nhất 4 task khỏe. Đa số service vậy là đủ.

Blue/green dựng nguyên bản mới bên cạnh rồi chuyển traffic ở ALB. Có lỗi thì chuyển ngược lại rất nhanh, nhưng tạm tốn gấp đôi tài nguyên. Chọn khi vài phút lỗi đã là đắt, như service thanh toán.

## 3. Task mới lỗi: grace period và circuit breaker

Task mới bị tắt thường do JVM chưa lên kịp mà ALB đã đánh unhealthy. Đặt `healthCheckGracePeriodSeconds` của service dài hơn thời gian khởi động.

Nếu bản mới hỏng thật, ECS cứ thử lại hoài. Deployment circuit breaker có bật rollback sẽ dừng và đưa service về bản ổn định gần nhất.

Lúc deploy, hai bản dùng chung DB nên migration phải hợp với cả hai. App cũng cần graceful shutdown để không cắt request dở.

## Câu hỏi nối tiếp

- **Chống ghi đè tag?** Bật immutable tags trên ECR.
- **Quét lỗ hổng image?** Dùng ECR image scanning.
- **Bẫy:** Deploy bằng tag `latest` thì lúc có sự cố không biết bản nào đang chạy, và rollback cũng không có đích rõ ràng.
