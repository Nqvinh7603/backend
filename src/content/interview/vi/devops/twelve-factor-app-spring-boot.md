---
title: "12-Factor App là gì? Áp dụng thế nào cho config và process không trạng thái trong Spring Boot?"
level: mid
access: pro
order: 620
subtopic: delivery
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
---

## Trả lời ngắn

**12-Factor** là bộ nguyên tắc cho ứng dụng chạy tốt trên cloud; quan trọng nhất là **config qua môi trường**, **tách build/release/run**, **process không trạng thái**, **khởi động nhanh, tắt êm**, **log là stream**. Docker và Kubernetes giả định app tuân theo các điều này.

```mermaid
flowchart TD
  B["Build: một image từ code"] --> R["Release: image + config<br/>biến môi trường, ConfigMap"]
  R --> P["Run: nhiều process<br/>không trạng thái"]
  P --> S["Session, file ở ngoài<br/>Redis, S3"]
  P --> L["Log ra stdout"]
```

**3 ý phải nói:**

1. **Config ngoài image** (biến môi trường, relaxed binding); profile chỉ cho **khác biệt hành vi**; đổi ConfigMap cần **rollout** (hash trong annotation).
2. **Không trạng thái**: session ở Redis hoặc JWT, file lên S3, nên pod nào cũng xử lý được mọi request.
3. **Backing service** gắn qua URL và có thể chết: **timeout ngắn, retry giới hạn, circuit breaker**.

## 1. Config đặt ở đâu?

- Config là thứ **khác nhau giữa các lần deploy** (URL DB, credential, feature flag): phải **ngoài image**.
- Spring Boot đọc biến môi trường qua **relaxed binding** (`SPRING_DATASOURCE_URL`).
- Profile chứa **giá trị theo môi trường** (`application-prod.yml` có mật khẩu) là vi phạm; profile cho **khác biệt hành vi** (bật mock ở `local`) thì được.

## 2. Đổi ConfigMap mà app vẫn chạy cấu hình cũ?

- **Bình thường**: biến môi trường chỉ đọc lúc process khởi động.
- File mount được cập nhật sau **khoảng một phút** (không áp dụng với `subPath`), nhưng Spring không tự đọc lại.
- Cách chuẩn: đưa **hash của config vào annotation** pod template để đổi config kích hoạt rollout.

## 3. Process không trạng thái nghĩa là gì?

- Không gì cần sống lâu hơn một request nằm trong memory hay đĩa local.
- Session ở **Redis hoặc JWT**, file upload lên **S3**, cache cục bộ chỉ là tối ưu.
- Nhờ vậy pod nào cũng xử lý được mọi request, scale và restart tuỳ ý.

## 4. Backing service cần gì?

DB, Redis, Kafka gắn vào qua URL và **có thể chậm hay chết bất cứ lúc nào**: timeout ngắn, retry giới hạn, circuit breaker, fallback nếu Redis chỉ là cache.

## Câu hỏi nối tiếp

- **`@Scheduled` trong service 6 replica?** Job chạy 6 lần; dùng ShedLock, Kubernetes CronJob hoặc worker riêng, và job phải idempotent.
- **"Disposability" nối với gì?** Graceful shutdown và probe trên Kubernetes.
- **Bẫy:** "12-factor là chuyện của Heroku, không liên quan Kubernetes." Kubernetes giả định đúng các nguyên tắc này.

::::deep[12-factor năm 2026: phần nào Kubernetes lo, phần nào lỗi thời]
Kubernetes gần như lo sẵn II, VII, VIII và một nửa V (image, Service, Deployment/HPA, rollout undo); config và secret (III), không trạng thái (VI), tắt êm (IX), log ra stdout (XI) vẫn là việc của ứng dụng. Phần lỗi thời khi được hỏi: config nay gồm cả secret mount file và secret manager có xoay vòng; "log là stream" mở rộng thành telemetry (log, metric, trace); còn thiếu health check, bảo mật giữa service, API contract. Heroku mở mã nguồn 12-factor tháng 11/2024, cộng đồng viết lại vài trang trong 2025, nhưng vẫn là 12 yếu tố.
::::
