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

Đừng để secret trong code hay image. Cất ở Secrets Manager hoặc Parameter Store, app đọc bằng IAM role. Mật khẩu cần tự đổi thì chọn Secrets Manager.

```mermaid
flowchart LR
  A["App + IAM role"] --> S["Secrets Manager / Parameter Store"]
  S --> K["KMS mã hoá"]
```

**3 ý phải nói:**

1. Secrets Manager: có rotation, tính tiền theo secret.
2. Parameter Store: config và secret đơn giản, rẻ hơn.
3. Đọc bằng IAM role, mã hoá bằng KMS.

## 1. Đưa `DB_PASSWORD` ra khỏi task definition của ECS

Mở task definition trên ECS console, ai có quyền xem cũng đọc được mọi biến khai trong mục `environment`. Mật khẩu để ở đó coi như phát cho cả nhóm.

Chuyển nó sang mục `secrets`: task definition chỉ còn giữ ARN, lúc task khởi động ECS mới lấy giá trị thật và đặt vào biến môi trường. Code Spring Boot không phải sửa.

## 2. Chọn Secrets Manager hay Parameter Store

Mật khẩu DB và API key nên để ở Secrets Manager, vì nó tự đổi mật khẩu theo lịch, có sẵn cho RDS. Đổi lại, bạn trả tiền theo từng secret và theo lần gọi.

Config, flag và secret ít đổi thì Parameter Store là đủ. Tầng standard miễn phí nhưng không có rotation.

## 3. App nhận mật khẩu mới sau khi rotation

Kết nối đang mở vẫn chạy, kết nối mới thì bị từ chối nếu app còn cầm mật khẩu cũ. Task nhận secret qua biến môi trường rơi đúng vào cảnh này và phải deploy lại.

Muốn khỏi deploy, app phải tự đọc secret, cache có hạn, và đọc lại khi gặp lỗi xác thực. Nên chọn thêm kiểu xoay hai user luân phiên (alternating users): mật khẩu cũ còn dùng được tới lần xoay sau, app kịp chuyển.

## Câu hỏi nối tiếp

- **Spring Boot đọc thẳng được không?** Được, dùng Spring Cloud AWS với `spring.config.import=aws-secretsmanager:<tên secret>`.
- **Chia quyền đọc?** Dùng KMS key riêng và policy theo từng secret.
- **Bẫy:** Cất secret rất kỹ rồi lại in env ra log hoặc để hở `/actuator/env`. Đã vào log thì coi như lộ, phải đổi ngay.
