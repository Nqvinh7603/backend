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
    - "12-Factor khuyến khích scale ngang bằng cách thêm process; một pod duy nhất còn là điểm chết duy nhất."
---

## Trả lời ngắn

**12-Factor** là bộ nguyên tắc cho app chạy tốt trên cloud: **cấu hình qua môi trường**, **process không trạng thái**, **khởi động nhanh, tắt êm**, **log ra stdout**. Kubernetes giả định app làm đúng.

```mermaid
flowchart TD
  B["Build: một image từ code"] --> R["Release: image + config<br/>biến môi trường, ConfigMap"]
  R --> P["Run: nhiều process<br/>không trạng thái"]
  P --> S["Session, file ở ngoài<br/>Redis, S3"]
  P --> L["Log ra stdout"]
```



**3 ý phải nói:**

1. Cấu hình ngoài image.
2. Không giữ trạng thái trong pod.
3. DB, Redis có thể chết.

## 1. Cấu hình đặt ở đâu?

Giống máy pha cà phê dùng chung một công thức ở mọi chi nhánh, chỉ khác loại sữa và giá: công thức (image) cố định, khác biệt nằm ở giấy dán bên ngoài (biến môi trường).

- Thứ **khác nhau giữa các lần deploy** (URL DB, mật khẩu) phải **ngoài image**.
- Spring Boot đọc biến môi trường như `SPRING_DATASOURCE_URL`.
- `application-prod.yml` chứa mật khẩu là vi phạm.

## 2. Process không trạng thái nghĩa là gì?

- Không gì cần sống lâu hơn một request nằm trong bộ nhớ hay đĩa của pod.
- Session ở **Redis hoặc JWT**, file upload lên **S3**.
- Nhờ vậy pod nào cũng xử lý được mọi request; giữ session trong pod thì scale lên 3 pod là người dùng bị đăng xuất ngẫu nhiên.

## 3. Dịch vụ phụ trợ cần gì?

DB, Redis, Kafka gắn vào qua URL và **có thể chậm hay chết bất cứ lúc nào**: timeout ngắn, thử lại có giới hạn, circuit breaker.

## Câu hỏi nối tiếp

- **`@Scheduled` trong service 6 bản?** Job chạy 6 lần; dùng ShedLock hoặc Kubernetes CronJob.
- **Đổi ConfigMap mà app vẫn dùng cấu hình cũ?** Biến môi trường chỉ đọc lúc khởi động; phải rollout lại pod.
- **Bẫy:** "12-Factor là chuyện của Heroku, không liên quan Kubernetes." Kubernetes giả định đúng các nguyên tắc này.
