---
status: hidden
title: "Secret lưu ở đâu trên AWS: Secrets Manager, Parameter Store hay biến môi trường?"
level: mid
access: pro
order: 1340
subtopic: aws-ops
tags: [aws, secrets, security]
related: [secrets-management-ci-kubernetes, twelve-factor-app-spring-boot]
quiz:
  question: "Mật khẩu RDS cần tự đổi định kỳ, app lấy mật khẩu mới mà không deploy lại. Dịch vụ nào hợp nhất?"
  options:
    - "Biến môi trường trong task definition"
    - "AWS Secrets Manager với rotation"
    - "File `application.yml` trong image"
    - "Tag của instance EC2"
  answer: 1
  why: "Secrets Manager có rotation tự động cho RDS, app đọc secret qua IAM role. Biến môi trường và file trong image cố định theo lần deploy và dễ lộ."
  wrong:
    - "Biến môi trường được nạp lúc task khởi động, muốn nhận mật khẩu mới phải deploy lại; nó cũng không tự rotate."
    - "Mật khẩu nằm trong image thì đổi là phải build lại, và ai kéo được image đều đọc được."
    - "Tag là metadata dạng chữ thường, ai có quyền xem instance đều thấy, và không có cơ chế rotate."
---

## Trả lời ngắn

Secret không được nằm trong code hay image. **Secrets Manager** và **Parameter Store** là két sắt của AWS: app có IAM role thì mới đọc được.

```mermaid
flowchart LR
  A["App + IAM role"] --> S["Secrets Manager / Parameter Store"]
  S --> K["KMS mã hoá"]
```

**3 ý phải nói:**

1. Secrets Manager: có rotation, tính tiền theo secret.
2. Parameter Store: config và secret đơn giản, rẻ hơn.
3. Đọc bằng IAM role, mã hoá bằng KMS.

## 1. Chọn cái nào

| | Secrets Manager | Parameter Store |
|---|---|---|
| Rotation tự động | có, kể cả RDS | không |
| Chi phí | theo secret và theo lần gọi | tầng standard miễn phí |
| Hợp với | mật khẩu DB, API key | config, flag, secret ít đổi |

## 2. Đưa vào Spring Boot

- ECS task definition có mục `secrets`: tiêm giá trị thành biến môi trường lúc task khởi động. Secret xoay sau đó thì task đang chạy vẫn giữ giá trị cũ, phải deploy lại.
- Hoặc đọc trực tiếp bằng Spring Cloud AWS: `spring.config.import=aws-secretsmanager:`.

## 3. Rotation

Khi mật khẩu đổi, connection pool cần lấy lại giá trị: cache có hạn và retry khi lỗi xác thực. Rotation kiểu hai user luân phiên (alternating users) giữ mật khẩu cũ dùng được tới lần xoay sau, nên app không bị đứt.

## Câu hỏi nối tiếp

- **Biến môi trường thường thì sao?** Ghi plain trong task definition thì ai xem được console đều thấy.
- **Chia quyền đọc?** Dùng KMS key riêng và policy theo từng secret.
- **Bẫy:** in env ra log hoặc để lộ `/actuator/env`. Secret vào log là coi như lộ.
