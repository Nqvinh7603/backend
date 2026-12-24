---
title: "GitLab Runner là gì? Shared runner khác project runner, docker executor khác shell executor thế nào?"
level: mid
access: pro
order: 1040
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, docker, security]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-needs-dag-rules, gitlab-ci-spring-boot-pipeline, jenkins-agents-kubernetes-pods]
quiz:
  question: "Job deploy phải chạy trên runner trong mạng nội bộ, có quyền SSH vào production. Các job khác chạy runner chung. Làm sao?"
  options:
    - "Runner riêng gắn tag `prod-deploy`, bật protected; job deploy khai báo `tags: [prod-deploy]`"
    - "Cho mọi job chạy shared runner, để SSH key trong biến thường"
    - "Cài shell executor trên máy dev, bật máy khi cần deploy"
    - "Đặt SSH key vào Dockerfile của image build"
  answer: 0
  why: "Tag chọn runner cho job. Runner protected chỉ nhận job từ nhánh hoặc tag protected, nên code ở nhánh feature không chạm được quyền vào production."
  wrong:
    - "Shared runner không nằm trong mạng nội bộ. Và biến thường thì job ở nhánh nào cũng đọc được SSH key."
    - "Máy dev không phải lúc nào cũng bật, và SSH key production nằm trên máy cá nhân thì không kiểm soát được."
    - "Key nằm lại trong layer của image. Ai kéo được image là lấy được key."
---

## Trả lời ngắn

**Runner** là chương trình nhận job từ GitLab và chạy nó. **Shared runner** (nay gọi là instance runner) dùng chung, **group/project runner** riêng cho nhóm. **Executor** quyết định job chạy ở đâu; **tag** chọn runner cho job.

| Executor | Ưu | Nhược |
|---|---|---|
| shell | đơn giản, dùng tool sẵn trên máy | job làm bẩn máy, rủi ro |
| docker | mỗi job một container sạch | build image cần thêm công cụ |
| kubernetes | mỗi job một pod, co giãn | cần cluster |

**3 ý phải nói:**

1. Tag chọn runner.
2. Docker executor là mặc định cho build.
3. Runner deploy phải protected.

## 1. Job chọn runner thế nào?

Runner như tài xế, tag như hạng bằng lái: xe tải chỉ giao cho tài xế có bằng C.

```yaml
deploy:
  tags: [prod-deploy]
  script: ./deploy.sh
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
```

Runner đăng ký với tag `prod-deploy` và bật protected, chỉ nhận job từ nhánh protected.

## 2. Build Docker image trong docker executor?

- **Docker-in-Docker** (`services: [docker:dind]`): cần chế độ privileged, rủi ro.
- **Buildah, BuildKit rootless**: build không cần daemon, không cần privileged.
- Mount `/var/run/docker.sock`: job điều khiển Docker của máy chủ, gần như có quyền root.

## Câu hỏi nối tiếp

- **Job kẹt `pending`?** Không runner nào có đủ tag job cần, hoặc runner đang offline.
- **Shared runner trên GitLab.com tốn tiền?** Tính theo phút; build nhiều thì tự host runner rẻ hơn.
- **Bẫy:** shell runner trên server production nhận job của mọi nhánh: ai mở merge request cũng chạy được lệnh trên production.
