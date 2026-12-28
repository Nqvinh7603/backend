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

`stages` chạy theo lượt, stage sau chờ mọi job của stage trước. `needs` cho job chạy ngay khi những job nó cần đã xong (DAG). `rules` quyết định job có vào pipeline không.

| Từ khoá | Làm gì |
|---|---|
| `stages` | thứ tự lớn: build → test → deploy |
| `needs: [build]` | chỉ chờ job `build` |
| `rules: - if:` | điều kiện theo nhánh, tag, MR |
| `rules: - changes:` | chạy khi file trong thư mục đổi |
| `when: manual` | chờ người bấm |

**3 ý phải nói:**

1. Stage chờ cả lượt, `needs` chờ đúng job.
2. Dùng `rules`, bỏ `only/except`.
3. Production: bấm tay và protected environment.

## 1. Dùng `needs` để không phải chờ cả stage

Stage test có hai job, `unit-test` chạy 3 phút và `lint` chạy 10 phút. Theo `stages`, job deploy phải đợi đủ 10 phút dù chẳng dùng gì của `lint`. Khai `needs` thì sau 3 phút là tới lượt nó:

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

Đổi lại, `lint` có đỏ thì `deploy-prod` vẫn chạy được. Job nào phải xanh trước khi lên production thì ghi nó vào `needs`.

## 2. Dùng `rules` để chỉ deploy từ `main`

Phần `rules` ở trên đọc từ trên xuống, khớp dòng nào thì dùng dòng đó. Trên `main` job hiện ra và chờ người bấm. Trên nhánh khác không dòng nào khớp nên job không vào pipeline. Muốn giới hạn ai được bấm thì đặt `production` làm protected environment, có thể bắt thêm người duyệt.

## 3. Dùng `rules: changes` trong monorepo

```yaml
api-test:
  rules:
    - changes:
        paths: [api/**/*]
        compare_to: refs/heads/main
```

Sửa frontend thì `api-test` không chạy. Nhớ khai `compare_to`. Thiếu nó, pipeline nhánh chỉ so với lần push trước nên dễ bỏ sót, còn nhánh mới, tag và pipeline theo lịch thì luôn tính là có đổi.

## Câu hỏi nối tiếp

- **Mỗi service một pipeline riêng?** Pipeline cha con: `trigger: include:`.
- **Mỗi lần push chạy hai pipeline?** Job khớp cả luật nhánh lẫn luật merge request; thêm `workflow: rules` để chỉ giữ một loại.
- **Bẫy:** Thêm `rules` vào job cũ mà quên xoá `only` thì GitLab báo lỗi cấu hình và cả pipeline không chạy.
