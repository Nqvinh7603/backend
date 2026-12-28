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

Runner là chương trình nhận job từ GitLab và chạy nó. Shared runner (nay gọi là instance runner) dùng chung, group/project runner dành riêng. Executor quyết định job chạy ở đâu, tag chọn runner.

| Executor | Ưu | Nhược |
|---|---|---|
| shell | đơn giản, dùng tool sẵn trên máy | job làm bẩn máy, rủi ro |
| docker | mỗi job một container sạch | build image cần thêm công cụ |
| kubernetes | mỗi job một pod, co giãn | cần cluster |

**3 ý phải nói:**

1. Tag chọn runner.
2. Docker executor là mặc định cho build.
3. Runner deploy phải protected.

## 1. Chọn runner cho job deploy bằng tag

Runner liên tục hỏi GitLab xem có job nào cho mình không. GitLab chỉ giao job khi runner có đủ mọi tag mà job khai. Job dưới đây đòi `prod-deploy`, nên shared runner không nhận được, còn runner trong mạng nội bộ đã đăng ký tag đó thì nhận.

```yaml
deploy:
  tags: [prod-deploy]
  script: ./deploy.sh
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
```

Tag chưa đủ an toàn, vì ai sửa được `.gitlab-ci.yml` trên nhánh của mình cũng ghi được `tags: [prod-deploy]`. Bật protected cho runner thì nó chỉ nhận job từ nhánh hoặc tag Git protected. SSH key cũng nên là biến protected, không thì job ở nhánh nào cũng đọc được.

## 2. Build Docker image trong Docker executor

Docker executor cho mỗi job một container sạch, nhưng trong đó không có Docker daemon để chạy `docker build`. Có ba cách:

- Buildah hoặc BuildKit rootless: không cần daemon, không cần privileged. Nên thử trước.
- Docker-in-Docker (`services: [docker:dind]`): quen tay, nhưng runner phải bật privileged.
- Mount `/var/run/docker.sock`: job điều khiển Docker của máy chủ, gần như có quyền root.

## Câu hỏi nối tiếp

- **Job kẹt `pending` thì xem gì?** Có runner nào đủ tag không, và nó có online không.
- **Shared runner trên GitLab.com tốn tiền không?** Tính theo phút, có hạn mức; build nhiều thì tự host thường rẻ hơn.
- **Bẫy:** Cài shell runner ngay trên server production rồi để nó nhận job của mọi nhánh. Ai push được một nhánh là chạy được lệnh trên production.
