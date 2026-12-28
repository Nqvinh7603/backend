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

Build một lần rồi deploy cùng artifact lên mọi nơi. Kubernetes và EC2 mỗi nơi một job và một environment riêng, nên duyệt và rollback cũng riêng.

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

## 1. Deploy EC2 bằng instance refresh thay vòng lặp SSH

Sau khi phát hành `v42`, Kubernetes đã lên bản mới. Trong 6 máy EC2 thì chỉ 2 máy lên theo. Job EC2 là một vòng lặp SSH từng máy, tới máy thứ 3 thì lỗi và dừng, nhưng script vẫn thoát mã 0 nên GitLab coi là thành công.

Thay vòng lặp đó bằng launch template mới và instance refresh của Auto Scaling Group, bật auto rollback. Lệnh bắt đầu refresh trả về ngay, nên script phải chờ kết quả và thoát mã khác 0 khi refresh hỏng.

## 2. Tách job và environment cho Kubernetes và EC2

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

`helm --atomic` tự lùi khi pod không lên được trong 5 phút (Helm 4 gọi cờ này là `--rollback-on-failure`). `resource_group` giữ cho hai lần deploy vào cùng một nơi không chạy chồng nhau.

Người bấm deploy thì giới hạn bằng protected environment (bản Premium): chỉ nhóm release được deploy, có thể bắt thêm người duyệt.

## 3. Rollback riêng EC2 trên trang Environments

Vào trang Environments, chọn `production/ec2` rồi bấm Rollback. GitLab chạy lại job deploy của `v41` với artifact cũ, không build lại. Kubernetes vẫn ở `v42`.

## Câu hỏi nối tiếp

- **Migration DB?** Chạy một lần, trước cả hai nơi, và tương thích ngược vì hai nơi có thể chạy hai bản cùng lúc.
- **Vì sao không build riêng mỗi nơi?** Hai lần build có thể ra hai thứ khác nhau.
- **Bẫy:** Gộp hai nơi vào một job deploy thì EC2 lỗi là phải lùi cả Kubernetes đang tốt. Xem [needs, rules và protected environment](https://steelreed.com/interview/devops/gitlab-ci-needs-dag-rules/).
