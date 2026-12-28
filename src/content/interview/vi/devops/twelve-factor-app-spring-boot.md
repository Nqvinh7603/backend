---
status: hidden
title: "12-Factor App là gì? Áp dụng thế nào cho config và process không trạng thái trong Spring Boot?"
level: mid
access: pro
order: 940
subtopic: delivery
tier: extended
tags: [twelve-factor, cloud-native, config]
posts: [twelve-factor-app, kubernetes-cho-backend-dev]
related: [ci-cd-pipeline-stages-spring-boot, logging-levels-stdout-structured, kubernetes-pod-deployment-service]
quiz:
  question: "App Spring Boot giữ session người dùng trong bộ nhớ pod. Scale lên 3 pod thì người dùng bị đăng xuất ngẫu nhiên. Theo 12-Factor, sửa thế nào?"
  options:
    - "Build image riêng cho từng pod với cấu hình session khác nhau"
    - "Ghi session ra file trong container để pod nào cũng đọc được"
    - "Đưa session ra ngoài (Redis hoặc JWT) để process không trạng thái"
    - "Giữ một pod duy nhất, vì 12-Factor không cho scale ngang"
  answer: 2
  why: "Process không trạng thái để session ở Redis hoặc JWT, nên pod nào cũng xử lý được mọi request. File trong container chỉ nằm ở đúng pod đó và mất khi pod chết."
  wrong:
    - "12-Factor đòi một bản build chạy mọi nơi; image khác nhau cũng không giúp pod này đọc session trong RAM pod khác."
    - "Mỗi container có filesystem riêng nên pod khác không đọc được file đó, và file mất khi pod bị thay."
    - "12-Factor khuyến khích scale ngang bằng cách thêm process; chỉ có một pod thì pod đó là single point of failure."
---

## Trả lời ngắn

12-Factor là bộ nguyên tắc cho app chạy trên cloud: cấu hình lấy từ môi trường, process không trạng thái, khởi động nhanh, tắt êm, log ra stdout.

```mermaid
flowchart TD
  B["Build: một image từ code"] --> R["Release: image + config<br/>biến môi trường, ConfigMap"]
  R --> P["Run: nhiều process<br/>không trạng thái"]
  P --> S["Session, file ở ngoài<br/>Redis, S3"]
  P --> L["Log ra stdout"]
```

**3 ý phải nói:**

1. Cấu hình nằm ngoài image.
2. Không giữ trạng thái trong pod.
3. DB, Redis có thể chết bất cứ lúc nào.

## 1. Một image chạy cả staging lẫn production

```bash
docker run -e SPRING_DATASOURCE_URL=jdbc:postgresql://staging-db/shop shop:1.8.0
docker run -e SPRING_DATASOURCE_URL=jdbc:postgresql://prod-db/shop shop:1.8.0
```

Hai lệnh dùng cùng `shop:1.8.0`, chỉ khác địa chỉ DB. Spring Boot tự hiểu `SPRING_DATASOURCE_URL` là `spring.datasource.url`, và biến môi trường được ưu tiên hơn file `application.yml` trong jar. Nhờ vậy bản đã test ở staging đúng là bản lên production.

Mật khẩu trong `application-prod.yml` là vi phạm: ai kéo được image đều thấy, và đổi mật khẩu phải build lại.

## 2. Session trong RAM của pod làm người dùng bị đăng xuất

Chạy một pod thì không ai thấy lỗi. Tăng lên 3 pod, người dùng đăng nhập ở pod 1, request sau rơi vào pod 2 thì không có session, nên bị bắt đăng nhập lại.

Dữ liệu cần sống lâu hơn một request phải để ngoài pod: session ở Redis hoặc dùng JWT, file upload lên S3. Khi đó pod nào cũng xử lý được mọi request.

## 3. Timeout và retry khi gọi DB, Redis, Kafka

12-Factor coi DB, Redis, Kafka là dịch vụ gắn vào qua URL, đổi sang máy khác chỉ cần sửa cấu hình. Chúng có lúc chậm hoặc chết. Đặt timeout ngắn, giới hạn số lần thử lại, thêm circuit breaker để một dịch vụ chậm không giữ hết thread.

## Câu hỏi nối tiếp

- **`@Scheduled` trong service chạy 6 bản?** Job chạy 6 lần. Dùng ShedLock hoặc Kubernetes CronJob.
- **Đổi ConfigMap mà app vẫn dùng cấu hình cũ?** Biến môi trường chỉ đặt lúc container khởi động, phải rollout lại pod.
- **Bẫy:** 12-Factor ra đời ở Heroku nên hay bị coi là đã cũ. Kubernetes vẫn giả định app làm theo; file upload ghi vào đĩa của pod sẽ mất khi pod bị thay.
