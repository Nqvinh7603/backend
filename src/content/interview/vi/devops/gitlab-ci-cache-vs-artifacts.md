---
title: "GitLab CI: `cache` khác `artifacts` thế nào, khi nào dùng cái nào?"
level: junior
access: pro
order: 1010
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-needs-dag-rules, gitlab-runner-executors-tags]
quiz:
  question: "Job `build` tạo `target/app.jar`, job `deploy` ở stage sau cần file này. Khai báo gì?"
  options:
    - "`cache: paths: [target/]` vì cache nhanh hơn"
    - "`artifacts: paths: [target/app.jar]` ở job build"
    - "Không cần gì, các job chạy chung một thư mục"
    - "Commit file jar vào repo để job sau checkout"
  answer: 1
  why: "Artifact là kết quả của job, chắc chắn được chuyền sang job sau. Cache chỉ để chạy nhanh hơn và có thể trống (runner khác, cache bị xoá), nên không dùng để truyền file."
  wrong:
    - "Cache không bảo đảm có mặt: gặp runner khác hoặc cache bị xoá là job `deploy` không thấy jar."
    - "Mỗi job chạy trong môi trường mới, có thể trên runner khác, nên file của job trước không tự có."
    - "Jar là sản phẩm build: commit vào repo làm repo phình, dễ lệch với code, và pipeline phải có quyền push."
---

## Trả lời ngắn

**Cache** để **chạy nhanh hơn** (thư viện tải về như `.m2`), mất cũng không sai. **Artifacts** là **kết quả** của job (jar, báo cáo test), phải chuyền sang job sau.

| | cache | artifacts |
|---|---|---|
| Chứa gì | `.m2`, `node_modules` | jar, báo cáo test |
| Mất thì sao | chậm hơn, vẫn đúng | job sau lỗi |
| Chia sẻ | giữa các pipeline, theo `key` | trong pipeline |
| Hết hạn | runner dọn | `expire_in` |

**3 ý phải nói:**

1. Cache là tối ưu, không phải đảm bảo.
2. Artifact chuyền file giữa các job.
3. Key cache theo file khoá như `pom.xml`.

## 1. Viết thế nào?

Giống bếp: cache là tủ gia vị, hết thì mua lại; artifact là món đã nấu, phải bưng sang bàn kế.

```yaml
build:
  stage: build
  variables:
    MAVEN_OPTS: "-Dmaven.repo.local=.m2/repository"
  cache:
    key:
      files: [pom.xml]        # đổi pom thì dùng cache mới
    paths: [.m2/repository]
  script: ./mvnw -B package
  artifacts:
    paths: [target/*.jar]
    expire_in: 1 week
```

## 2. Lỗi hay gặp?

- Cache cả thư mục `target/`: build cũ lẫn vào build mới.
- Artifact quá to: pipeline chậm, tốn dung lượng.
- Job không cần file nào thì đặt `dependencies: []` để khỏi tải.
- Job chỉ đọc cache thì đặt `policy: pull` để khỏi nén và đẩy lại cache mỗi lần.

## Câu hỏi nối tiếp

- **Cache không có tác dụng?** Mỗi runner một máy, không cấu hình cache chung (S3) thì mỗi máy một cache riêng.
- **Xem kết quả test ngay trên merge request?** Khai báo `artifacts: reports: junit:`.
- **Nhánh feature đã có cache mà `main` vẫn tải lại hết?** Mặc định nhánh protected dùng cache riêng, không chung với nhánh thường.
- **Bẫy:** "Dùng cache chuyền jar sang job deploy cho nhanh." Lần nào cache trống là deploy hỏng.
