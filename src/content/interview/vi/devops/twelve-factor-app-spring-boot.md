---
title: "12-Factor App là gì? Áp dụng thế nào cho config và process không trạng thái trong Spring Boot?"
level: mid
access: pro
order: 60
tags: [twelve-factor, cloud-native, config]
posts: [twelve-factor-app, kubernetes-cho-backend-dev]
related: [build-once-promote-artifact, logging-levels-stdout-structured, kubernetes-pod-deployment-service]
---

## Trả lời ngắn

12-Factor là bộ nguyên tắc viết ứng dụng chạy tốt trên cloud: một codebase, khai báo dependency, config qua môi trường, backing service coi như tài nguyên gắn vào, tách build/release/run, process không trạng thái, port binding, scale bằng thêm process, khởi động nhanh và tắt êm, dev/prod giống nhau, log là stream, tác vụ admin chạy một lần. Docker và Kubernetes giả định ứng dụng tuân theo phần lớn các điều này.

## Giải thích sâu

### Config

Config là những gì khác nhau giữa các lần deploy (URL DB, credential, feature flag), phải nằm ngoài image. Spring Boot đọc biến môi trường qua relaxed binding (`SPRING_DATASOURCE_URL`). Profile chứa giá trị theo môi trường (`application-prod.yml` có mật khẩu) là vi phạm; profile cho khác biệt hành vi (bật mock ở `local`) thì chấp nhận được.

Trên Kubernetes, config đến từ ConfigMap/Secret. Đổi ConfigMap mà app vẫn chạy cấu hình cũ là bình thường: biến môi trường chỉ đọc lúc process khởi động, còn file mount được cập nhật sau khoảng một phút (không áp dụng với `subPath`) nhưng Spring không tự đọc lại. Cách chuẩn: đưa hash của config vào annotation pod template để thay đổi config kích hoạt rollout.

### Process không trạng thái

Không gì cần sống lâu hơn một request nằm trong memory hay đĩa local: session ở Redis hoặc JWT, file upload lên S3, cache cục bộ chỉ là tối ưu. Nhờ vậy pod nào cũng xử lý được mọi request, scale và restart tuỳ ý.

### Backing service

DB, Redis, Kafka gắn vào qua URL và có thể chậm hay chết bất kỳ lúc nào: cần timeout ngắn, retry giới hạn, circuit breaker, fallback nếu Redis chỉ là cache.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Thêm `@Scheduled` vào service 6 replica thì sao?" — job chạy 6 lần; dùng ShedLock, Kubernetes CronJob hoặc worker riêng, và job phải idempotent.
- Ý ghi điểm khi được hỏi phần lỗi thời: config nay gồm cả secret mount file và secret manager có xoay vòng; "log là stream" mở rộng thành telemetry (log, metric, trace); thiếu health check, bảo mật giữa service, API contract.
- Yếu tố nào còn đáng nói năm 2026: Kubernetes gần như lo sẵn II, VII, VIII và một nửa V (image, Service, Deployment/HPA, rollout undo); config và secret (III), không trạng thái (VI), tắt êm (IX), log ra stdout (XI) vẫn là việc của ứng dụng. Heroku mở mã nguồn 12-factor tháng 11/2024, cộng đồng viết lại vài trang yếu tố trong 2025, nhưng vẫn là 12 yếu tố.
- Factor "disposability" nối thẳng tới graceful shutdown và probe trên Kubernetes.
- **Hiểu lầm thường gặp:** 12-factor là chuyện của Heroku, không liên quan Kubernetes; thực tế Kubernetes giả định đúng các nguyên tắc này.
