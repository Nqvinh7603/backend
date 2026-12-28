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
    - "Jar là sản phẩm build: commit vào repo làm repo nặng thêm, dễ lệch với code, và pipeline phải có quyền push."
---

## Trả lời ngắn

Cache để chạy nhanh hơn (thư viện tải về như `.m2`), mất cũng không sai. Artifacts là kết quả của job (jar, báo cáo test), được chuyền sang job sau.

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

## 1. Cache thư viện Maven, jar là artifact

Lần đầu chạy, Maven tải toàn bộ thư viện về `.m2/repository`, biên dịch rồi đóng gói ra file jar trong `target/`. Thư viện thì lần sau dùng lại được, nên cho vào cache. Jar thì job deploy đang chờ, nên khai là artifact.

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

Runner chưa có cache thì tải lại từ đầu, chậm hơn nhưng vẫn build đúng. Job deploy mà thiếu jar thì hỏng ngay.

## 2. Lỗi hay gặp với cache và artifacts

Cache cả thư mục `target/` là lỗi khó chịu nhất, vì class của lần build cũ lẫn vào bản mới. Chỉ cache thư viện tải về thôi.

Mấy chỗ còn lại chỉ tốn thời gian:

- Artifact quá to thì mỗi job sau đều phải tải. Chỉ khai file cần dùng.
- Job không cần file nào thì đặt `dependencies: []`.
- Job chỉ đọc cache thì đặt `policy: pull`, khỏi nén và đẩy lại cache mỗi lần.

## Câu hỏi nối tiếp

- **Cache không có tác dụng?** Có nhiều máy runner mà không cấu hình cache chung (S3) thì mỗi máy một cache riêng.
- **Xem kết quả test ngay trên merge request?** Khai báo `artifacts: reports: junit:`.
- **Nhánh feature đã có cache mà `main` vẫn tải lại hết?** Mặc định nhánh protected dùng cache riêng, không chung với nhánh thường.
- **Bẫy:** Chuyền jar sang job deploy bằng cache có thể chạy tốt cả tháng, tới hôm job rơi vào runner khác thì deploy không tìm thấy file.
