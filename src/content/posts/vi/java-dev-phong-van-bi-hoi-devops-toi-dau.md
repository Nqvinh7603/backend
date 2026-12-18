---
title: "Java dev đi phỏng vấn bị hỏi DevOps tới đâu: Docker, CI/CD, log, monitoring, Kubernetes"
description: "JD backend Java giờ hay ghi thêm Docker, CI/CD, ELK, Grafana, Kubernetes. Mỗi mục: junior thường bị hỏi gì, mid bị hỏi gì, và câu trả lời ngắn đủ qua vòng kỹ thuật. Không cần thành DevOps, chỉ cần nói được app của mình chạy, ra bản và hỏng thế nào."
date: 2026-12-18
area: devops-tooling
level: junior
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:container"
tags: [interview, devops, docker, ci-cd, kubernetes, logging, monitoring]
---

:::summary
- Người phỏng vấn backend không chờ bạn làm DevOps. Họ muốn biết bạn **hiểu app của mình được đóng gói, ra bản, ghi log và báo lỗi thế nào**.
- **Docker:** junior nói được image và container khác nhau ra sao, viết một Dockerfile; mid nói được vì sao image nhỏ, chạy user thường, tắt êm.
- **CI/CD:** junior kể được các bước của pipeline; mid nói được rollback và chặn bản lỗi trước khi ra prod.
- **Log và monitoring:** junior biết log tập trung để làm gì; mid nói được metric nào cần cảnh báo, cảnh báo theo gì.
- **Kubernetes:** junior biết Pod, Deployment, Service; mid đọc được vì sao pod không lên.

**Đọc tiếp nếu:** JD bạn sắp nộp có dòng "biết Docker, CI/CD là lợi thế" và bạn chưa chắc sẽ bị hỏi sâu tới đâu.
:::

## 1. Người ta hỏi để biết gì

Với vị trí backend Java, phần DevOps thường là vài câu cuối vòng kỹ thuật. Người hỏi muốn biết ba điều:

- App bạn viết **chạy ở đâu và chạy thế nào** (Docker, server, Kubernetes).
- Code của bạn **ra production qua những bước nào** (CI/CD).
- Khi app lỗi trên prod, **bạn nhìn vào đâu** (log, metric, cảnh báo).

Trả lời được bằng chính dự án của mình thì tốt hơn đọc định nghĩa. "Dự án em build image bằng Dockerfile nhiều tầng, GitHub Actions chạy test rồi đẩy image lên registry" nghe khác hẳn "Docker là công cụ container hoá".

## 2. Docker

**Junior hay bị hỏi:**

- Image và container khác nhau thế nào? Container khác máy ảo ở đâu?
- Viết Dockerfile cho app Spring Boot: các lệnh `FROM`, `COPY`, `RUN`, `CMD` làm gì?
- `CMD` và `ENTRYPOINT` khác nhau ra sao?

> "Image là bản đóng gói chỉ đọc, container là một lần chạy của image đó. Container dùng chung kernel với máy chủ nên khởi động nhanh và nhẹ hơn máy ảo, đổi lại cách ly kém hơn."

**Mid hay bị hỏi:**

- Làm sao cho image nhỏ và build nhanh? (multi-stage build, tận dụng cache từng tầng, layered jar)
- Vì sao không chạy container bằng root? Healthcheck để làm gì?
- Docker Compose dùng trên production cần chú ý gì?

Ôn:

- [Container khác máy ảo thế nào](https://steelreed.com/interview/devops/container-vs-virtual-machine/)
- [CMD và ENTRYPOINT, vì sao dạng shell làm Spring Boot không tắt êm](https://steelreed.com/interview/devops/docker-cmd-vs-entrypoint-pid1/)
- [Dockerfile cho Spring Boot: những điểm cần làm đúng](https://steelreed.com/interview/devops/dockerfile-spring-boot-best-practices/)
- [Chạy non-root và healthcheck](https://steelreed.com/interview/devops/docker-non-root-healthcheck/)
- [Checklist Docker Compose trên production](https://steelreed.com/interview/devops/docker-compose-production-checklist/)

## 3. CI/CD

**Junior hay bị hỏi:**

- CI, continuous delivery và continuous deployment khác nhau thế nào?
- Pipeline của dự án bạn gồm những bước nào?

> "CI là mỗi lần đẩy code thì build và chạy test tự động. Continuous delivery là lúc nào cũng có bản sẵn sàng ra prod, nhưng bấm tay. Continuous deployment là qua hết các bước thì tự ra prod luôn. Pipeline bên em: build, unit test, integration test, build image, đẩy registry, deploy staging, rồi deploy prod."

**Mid hay bị hỏi:**

- Deploy lỗi thì rollback thế nào? Blue/green, rolling khác nhau ra sao?
- Secret để ở đâu trong pipeline? Vì sao nên ghim action theo commit SHA?
- Migration database chạy ở bước nào để không gãy bản đang chạy?

Ôn:

- [Các bước của pipeline cho Spring Boot](https://steelreed.com/interview/devops/ci-cd-pipeline-stages-spring-boot/)
- [Pipeline GitHub Actions cho Spring Boot](https://steelreed.com/interview/devops/github-actions-spring-boot-pipeline/)
- [Ghim GitHub Actions theo commit SHA](https://steelreed.com/interview/devops/github-actions-pin-commit-sha/)
- [Blue/green và rollback với Docker Compose trên VPS](https://steelreed.com/interview/devops/vps-docker-compose-blue-green-rollback/)

## 4. Log tập trung (ELK, Loki)

**Junior hay bị hỏi:**

- Vì sao không SSH vào từng server để xem log?
- Log nên ghi những gì, mức `INFO`, `WARN`, `ERROR` dùng khi nào?

> "Có nhiều instance thì log nằm rải rác, server chết là mất log. Gom về một chỗ để tìm theo request id, theo thời gian, theo service."

**Mid hay bị hỏi:**

- Kiến trúc ELK: ai thu log, ai lưu, ai hiển thị? Log nhiều quá thì nghẽn ở đâu?
- Đĩa đầy vì log thì xử lý thế nào?

Ôn:

- [Kiến trúc log tập trung với ELK](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/)
- [Đĩa đầy vì log: journald, logrotate, Docker](https://steelreed.com/interview/devops/log-disk-full-journald-logrotate-docker/)
- [Chọn bộ giám sát: Prometheus, Grafana, Loki hay EFK](https://steelreed.com/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/)

## 5. Monitoring (Prometheus, Grafana)

**Junior hay bị hỏi:**

- Metric khác log thế nào? Spring Boot đưa metric ra bằng gì? (Actuator, Micrometer)

> "Log kể từng chuyện đã xảy ra, metric là con số theo thời gian: số request, độ trễ, tỉ lệ lỗi, bộ nhớ JVM. Spring Boot mở metric qua Actuator, Prometheus tới lấy định kỳ, Grafana vẽ lên."

**Mid hay bị hỏi:**

- Cảnh báo theo cái gì để không bị réo cả đêm? (theo SLO, tỉ lệ lỗi, độ trễ p95/p99, không theo CPU)
- Prometheus kéo (pull) metric thì có gì lợi, label nhiều quá thì sao?

Ôn:

- [Prometheus, Grafana và cảnh báo theo SLO](https://steelreed.com/interview/devops/prometheus-grafana-slo-alerting/)
- [Prometheus pull model và chuyện cardinality](https://steelreed.com/interview/devops/prometheus-pull-model-cardinality/)

## 6. Kubernetes

Nhiều JD ghi Kubernetes nhưng với backend Java, phần lớn chỉ hỏi ở mức dùng, không hỏi dựng cluster.

**Junior hay bị hỏi:**

- Pod, Deployment, Service là gì, liên quan nhau thế nào?
- Pod bị `Pending`, `CrashLoopBackOff`, `ImagePullBackOff` thì xem ở đâu?

**Mid hay bị hỏi:**

- Readiness và liveness probe khác nhau ra sao, đặt sai thì app bị gì?
- Requests, limits cho JVM đặt thế nào để không bị OOMKilled?

Ôn:

- [Pod, Deployment, Service](https://steelreed.com/interview/devops/kubernetes-pod-deployment-service/)
- [Pod không lên: Pending, CrashLoop, ImagePull](https://steelreed.com/interview/devops/kubernetes-pod-pending-crashloop-imagepull-debug/)
- [Readiness và liveness probe](https://steelreed.com/interview/devops/kubernetes-readiness-liveness-probes/)
- [Requests, limits cho JVM và HPA](https://steelreed.com/interview/devops/kubernetes-requests-limits-jvm-hpa/)

## 7. Ôn theo thứ tự nào

Thời gian ít thì đi theo thứ tự này, mỗi mục làm xong mức junior rồi mới lên mid:

1. Docker, vì gần như JD nào cũng có và câu hỏi khá cố định.
2. CI/CD, kể được pipeline của chính dự án bạn.
3. Log và monitoring, gắn với câu "prod lỗi thì bạn làm gì".
4. Kubernetes, nếu JD ghi rõ.

Toàn bộ câu hỏi DevOps, sắp từ dễ tới khó: [Ôn phỏng vấn DevOps](https://steelreed.com/interview/devops/).
