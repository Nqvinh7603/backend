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

`.gitlab-ci.yml` khai báo các stage và job, GitLab Runner nhận từng job về chạy. Secret là biến protected và masked. Job production có `environment` và `when: manual` để chờ người bấm.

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

## 1. Các stage từ test tới deploy production

Push lên `main`, GitLab đọc `.gitlab-ci.yml` rồi chạy test, build image tag theo SHA, tự deploy lên staging. Tới production thì pipeline dừng ở job này:

```yaml
deploy_prod:
  stage: deploy
  script: ./deploy.sh "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
  environment: { name: production, url: https://api.example.com }
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

Người trực xem staging ổn thì bấm chạy. Image đưa lên là image đã qua staging, vì cùng một `$CI_COMMIT_SHORT_SHA`. File đầy đủ ở bài [GitLab CI cho Spring Boot](https://steelreed.com/posts/gitlab-ci-cho-spring-boot/).

## 2. Chọn executor cho GitLab Runner

Executor quyết định job chạy ở đâu. Cứ bắt đầu bằng `docker`: mỗi job một container mới, job trước không để lại rác cho job sau. Khi có nhiều job và cần tự co giãn thì chuyển sang `kubernetes`, mỗi job là một pod. Còn `shell` chạy lệnh thẳng trên máy cài runner, chỉ hợp khi cần deploy lên chính máy đó.

Có nhiều runner thì gắn `tags:` cho job để chọn đúng cái.

## 3. Biến protected và masked trong GitLab CI

Biến đặt Protected thì chỉ pipeline của nhánh hoặc tag protected nhận được, nên token production rỗng trên nhánh feature là đúng. Masked lại là chuyện khác: job vẫn dùng được biến, chỉ có log in ra `[MASKED]`. SSH private key nhiều dòng thì không mask được, hãy dùng biến kiểu File hoặc mã hoá base64.

Đặt thêm `production` làm protected environment để chỉ người được chỉ định deploy được.

## Câu hỏi nối tiếp

- **`rules` khác `only/except`?** `rules` là cách hiện tại, khớp luật đầu tiên từ trên xuống; `only/except` đã cũ.
- **Rollback?** Mở trang Environments, bấm deploy lại lần chạy cũ.
- **Bẫy:** Đặt runner `shell` trên máy production rồi cho nhánh nào cũng dùng thì ai push được nhánh là chạy được lệnh trên production.
