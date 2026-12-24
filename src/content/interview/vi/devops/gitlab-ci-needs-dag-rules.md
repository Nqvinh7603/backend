---
title: "GitLab CI: `stages` khác `needs` thế nào? Dùng `rules` để chọn khi nào job chạy ra sao?"
level: mid
access: pro
order: 1030
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, pipeline, monorepo]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-cache-vs-artifacts, gitlab-runner-executors-tags]
quiz:
  question: "Pipeline có 3 stage: build, test, deploy. Job `lint` ở stage test chạy 10 phút. `deploy-docs` chỉ cần `build`. Làm sao `deploy-docs` không phải chờ `lint`?"
  options:
    - "Đổi tên stage của `deploy-docs`"
    - "Tăng số runner lên"
    - "Gộp tất cả job vào một stage"
    - "Thêm `needs: [build]` cho `deploy-docs`"
  answer: 3
  why: "Mặc định job chờ cả stage trước xong. `needs` biến pipeline thành DAG: job chạy ngay khi những job nó cần xong, không chờ cả stage."
  wrong:
    - "Tên stage không đổi thứ tự chạy. `deploy-docs` vẫn ở sau stage test và vẫn chờ `lint`."
    - "Thêm runner giúp nhiều job chạy cùng lúc, nhưng stage sau vẫn chờ mọi job của stage trước xong."
    - "Cùng một stage thì `deploy-docs` chạy song song với `build`, lúc chưa có kết quả build để dùng."
---

## Trả lời ngắn

**`stages`**: chạy theo lượt, stage sau chờ **mọi** job stage trước. **`needs`**: job chạy ngay khi job nó cần xong (DAG). **`rules`** quyết định job có chạy không.

| Từ khoá | Làm gì |
|---|---|
| `stages` | thứ tự lớn: build → test → deploy |
| `needs: [build]` | chỉ chờ job `build` |
| `rules: - if:` | điều kiện theo nhánh, tag, MR |
| `rules: - changes:` | chạy khi file trong thư mục đổi |
| `when: manual` | chờ người bấm |

**3 ý phải nói:**

1. Stage là hàng rào, `needs` là mũi tên.
2. Dùng `rules`, bỏ `only/except`.
3. Production: bấm tay và protected environment.

## 1. Deploy production cần gì?

Stage như cả lớp chờ bạn chậm nhất nộp bài; `needs` cho bạn nào xong phần mình cần thì đi trước.

```yaml
deploy-prod:
  stage: deploy
  needs: [build, unit-test]
  script: ./deploy.sh prod
  environment: production
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
      when: manual
```

## 2. Monorepo thì sao?

```yaml
api-test:
  rules:
    - changes:
        paths: [api/**/*]
        compare_to: refs/heads/main
```

Chỉ test phần bị đổi nên pipeline nhanh hơn. Thiếu `compare_to`, pipeline nhánh chỉ so với lần push trước nên dễ bỏ sót; với nhánh mới, tag và pipeline theo lịch thì `changes` luôn tính là có đổi.

## Câu hỏi nối tiếp

- **Ai được bấm deploy production?** Protected environment: chỉ nhóm được phép, có thể bắt thêm người duyệt.
- **Mỗi service một pipeline riêng?** Pipeline cha con: `trigger: include:`.
- **Mỗi lần push chạy hai pipeline?** Job khớp cả luật nhánh lẫn luật merge request; thêm `workflow: rules` để chỉ giữ một loại.
- **Bẫy:** trộn `only` với `rules` trong cùng một job: GitLab báo lỗi cấu hình.
