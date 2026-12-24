---
title: "Một pipeline GitLab CI deploy cùng app lên cả Kubernetes và EC2: environment, duyệt và rollback từng nơi làm thế nào?"
level: senior
order: 1100
subtopic: ci-servers
access: pro
tags: [gitlab-ci, kubernetes, aws-ec2, deployment, rollback]
posts: [gitlab-ci-cho-spring-boot]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-needs-dag-rules, gitlab-runner-executors-tags, kubernetes-rolling-update-rollback, aws-asg-instance-refresh-change-instance-type]
quiz:
  question: "Bản `v42` lỗi trên EC2 nhưng chạy tốt trên Kubernetes. Cách rollback gọn nhất trong GitLab?"
  options:
    - "Revert commit rồi chờ pipeline build lại từ đầu cho cả hai nơi"
    - "Vào Environments, chọn `production/ec2`, bấm Rollback để chạy lại job deploy của `v41` chỉ cho EC2"
    - "Xoá tag `v42` trong registry"
    - "Chạy lại job deploy Kubernetes của `v41`"
  answer: 1
  why: "Mỗi nơi là một environment riêng, có lịch sử deploy riêng. Rollback chạy lại job deploy cũ với artifact cũ, không build lại, không đụng tới Kubernetes đang tốt."
  wrong:
    - "Chạy được nhưng chậm: phải build lại và deploy lại cả Kubernetes đang tốt, trong khi artifact `v41` có sẵn."
    - "Xoá tag không đổi được thứ đang chạy: EC2 vẫn chạy `v42` cho tới khi có job deploy khác."
    - "Job đó lùi nhầm nơi đang chạy tốt; EC2 vẫn ở `v42` lỗi."
---

## Trả lời ngắn

**Build một lần**, deploy cùng artifact lên mọi nơi. **Mỗi nơi một job và một environment riêng**, có duyệt và rollback riêng.

```mermaid
flowchart LR
  B["build: image + jar"] --> S["staging<br/>tự động"]
  S --> K["production/k8s<br/>helm --atomic"]
  S --> E["production/ec2<br/>instance refresh"]
```

**3 ý phải nói:**

1. Build một lần, deploy cùng một bản.
2. Mỗi nơi một environment.
3. Mỗi nơi tự quay lại khi health check fail.

## 1. Tình huống: Kubernetes xanh, EC2 nửa cũ nửa mới

- **Triệu chứng:** pipeline báo thành công. Kubernetes chạy `v42`, còn 6 máy EC2 thì 2 máy `v42`, 4 máy `v41`.
- **Nguyên nhân:** job EC2 là vòng lặp SSH từng máy; máy thứ 3 lỗi nhưng script vẫn thoát mã 0.
- **Sửa:** deploy EC2 bằng launch template mới + **instance refresh** của Auto Scaling Group, bật auto rollback; tách hai environment để thấy rõ nơi nào hỏng.
- **Nói khi phỏng vấn:** "Deploy phải fail rõ ràng, và rollback được từng nơi."

```yaml
.deploy:
  stage: deploy
  rules: [{ if: $CI_COMMIT_TAG, when: manual }]
  id_tokens: { AWS_TOKEN: { aud: sts.amazonaws.com } }   # OIDC, không để access key
deploy_k8s:
  extends: .deploy
  environment: { name: production/k8s, deployment_tier: production }
  resource_group: prod-k8s
  script: helm upgrade --install api ./chart --set image.tag=$CI_COMMIT_TAG --atomic --timeout 5m
deploy_ec2:
  extends: .deploy
  environment: { name: production/ec2, deployment_tier: production }
  resource_group: prod-ec2
  script: ./deploy/ec2-instance-refresh.sh "$CI_COMMIT_TAG"
```

## 2. Duyệt và rollback

- **Protected environment** (bản Premium): chỉ nhóm release được deploy, có thể bắt buộc duyệt trước khi deploy.
- **resource_group:** hai deploy vào cùng nơi không chạy chồng nhau.
- **Rollback:** nút Rollback ở trang Environments chạy lại job deploy của bản trước, riêng từng nơi.

## Câu hỏi nối tiếp

- **Migration DB?** Chạy một lần, trước cả hai nơi, và tương thích ngược vì hai nơi có thể chạy hai bản cùng lúc.
- **Vì sao không build riêng mỗi nơi?** Hai lần build có thể ra hai thứ khác nhau.
- **Bẫy:** một job deploy chung cho cả hai nơi: một bên lỗi là phải rollback cả hai. Xem [needs, rules và protected environment](https://steelreed.com/interview/devops/gitlab-ci-needs-dag-rules/).
