---
status: hidden
title: "GitLab CI cho Spring Boot: .gitlab-ci.yml, Runner, biến protected/masked và duyệt tay trước khi lên production hoạt động thế nào?"
level: mid
access: pro
order: 1020
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, spring-boot, deployment]
posts: [gitlab-ci-cho-spring-boot, ci-cd-pipeline-cho-backend]
related: [ci-cd-pipeline-stages-spring-boot, github-actions-spring-boot-pipeline, gitlab-ci-vs-github-actions-vs-jenkins]
quiz:
  question: "Biến `PROD_DEPLOY_TOKEN` đặt Protected + Masked. Job deploy chạy trên nhánh `feature/x` thì thấy biến rỗng. Vì sao?"
  options:
    - "Biến protected chỉ có trên nhánh hoặc tag protected, như `main`"
    - "Biến masked không bao giờ được đưa vào job, chỉ để xem trên giao diện"
    - "Runner chưa đăng ký tag `production` nên không nhận biến"
    - "Phải khai báo lại biến trong `variables:` của file YAML"
  answer: 0
  why: "Protected nghĩa là chỉ pipeline của nhánh hoặc tag protected mới nhận biến; nhánh feature không có. Masked chỉ che giá trị trong log, job vẫn dùng được."
  wrong:
    - "Masked chỉ che giá trị trong log của job; job vẫn nhận và dùng biến bình thường."
    - "Tag của runner quyết định runner nào nhận job, không quyết định job thấy biến nào."
    - "Biến đặt trong Settings tự vào job, không cần khai lại; ghi token vào YAML còn làm lộ nó trong repo."
---

## Trả lời ngắn

**`.gitlab-ci.yml`** khai báo **stage** (bước) và **job** (việc); **GitLab Runner** (chương trình chạy job) chạy từng job. Secret là biến **protected + masked**; production có **`environment`** và **`when: manual`** chờ người bấm.

```mermaid
flowchart TD
  C["Push commit"] --> T["test: mvnw verify"]
  T --> B["build: image tag SHA"]
  B --> S["deploy_staging: tự động"]
  S --> P["deploy_prod: when manual"]
```

**3 ý phải nói:**

1. Stage lần lượt, job cùng stage song song.
2. Biến protected chỉ vào nhánh protected.
3. Production cần người bấm.

## 1. Job deploy production trông thế nào?

Giống dây chuyền nhà máy: mỗi trạm làm một việc, trạm cuối phải có quản đốc ký mới xuất hàng.

```yaml
deploy_prod:
  stage: deploy
  script: ./deploy.sh "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
  environment: { name: production, url: https://api.example.com }
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

File đầy đủ (test, cache Maven, build image) ở bài [GitLab CI cho Spring Boot](https://steelreed.com/posts/gitlab-ci-cho-spring-boot/).

## 2. Runner và executor là gì?

| Executor | Job chạy ở đâu | Hợp khi |
|---|---|---|
| `docker` | container mới mỗi job | phổ biến nhất, sạch sẽ |
| `shell` | thẳng trên máy cài runner | deploy lên chính máy đó |
| `kubernetes` | pod trong cluster | nhiều job, tự co giãn |

Gắn `tags:` cho job để chọn đúng runner.

## 3. Giữ secret thế nào?

- **Protected**: chỉ pipeline của nhánh hoặc tag protected thấy biến.
- **Masked**: giá trị bị che thành `[MASKED]` trong log. Giá trị nhiều dòng như SSH private key không mask được: dùng biến kiểu File (protected) hoặc mã hoá base64.
- **Protected environment**: chỉ người được chỉ định deploy được vào `production`.

## Câu hỏi nối tiếp

- **`rules` khác `only/except`?** `rules` là cách hiện tại, đọc từ trên xuống, khớp luật đầu tiên; `only/except` đã cũ.
- **Rollback?** Mở trang Environments, bấm deploy lại lần chạy cũ.
- **Bẫy:** runner `shell` chạy trên máy production cho mọi nhánh: ai mở MR cũng chạy lệnh trên production.
