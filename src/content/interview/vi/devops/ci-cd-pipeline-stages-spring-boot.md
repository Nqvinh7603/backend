---
title: "CI, continuous delivery, continuous deployment khác nhau thế nào? Pipeline cho Spring Boot gồm những bước nào?"
level: junior
access: free
order: 50
tags: [ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend, git]
related: [build-once-promote-artifact, secrets-management-ci-kubernetes, git-branching-strategy-trunk-vs-gitflow]
---

## Trả lời ngắn

CI tự động build và test mỗi commit để phát hiện lỗi tích hợp sớm. Continuous delivery giữ cho mọi bản trên `main` luôn deploy được, lên production bằng một thao tác có người duyệt; continuous deployment bỏ luôn bước duyệt, qua hết kiểm tra là tự lên production. Pipeline điển hình: compile → unit test → integration test → phân tích tĩnh → build image → quét lỗ hổng → push → deploy staging → smoke test → production.

## Giải thích sâu

### Các stage và lý do

1. **Build + unit test** (`./mvnw verify`): nhanh, chạy mỗi push, fail sớm.
2. **Integration test** với Testcontainers (PostgreSQL, Kafka thật trong container) thay vì H2, để bắt lỗi SQL và cấu hình.
3. **Static analysis**: SpotBugs/Sonar, kiểm tra format, quét dependency (OWASP, Dependabot).
4. **Build image** một lần, gắn tag theo commit SHA; quét image (Trivy, Grype).
5. **Deploy staging** rồi smoke test; **production** qua rolling/canary, có tự rollback.

### Giữ pipeline nhanh

Mục tiêu feedback PR dưới 10 phút. Cách làm: cache `~/.m2` và Docker layer, chạy song song job độc lập, chia test (sharding), chỉ build module bị ảnh hưởng trong monorepo, dùng runner đủ mạnh, đẩy test chậm (E2E, performance) sang nightly hoặc sau merge.

### "Máy tôi chạy được"

Build pass local mà fail trên CI thường do: phiên bản JDK/Maven khác (dùng Maven Wrapper, toolchain), file chưa commit hoặc bị `.gitignore`, test phụ thuộc thứ tự/timezone/locale, cache cũ, thiếu service ngoài. Tái hiện bằng cách chạy đúng image của runner ở local.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Có pre-commit hook rồi bỏ kiểm tra trên CI được không?" — không; hook chạy trên máy dev, bỏ qua được bằng `--no-verify`. Hook để feedback nhanh, CI mới là cổng bắt buộc (kèm branch protection).
- Jenkins: declarative pipeline có cấu trúc cố định, được validate trước khi chạy; scripted là Groovy tự do. Nên dùng declarative, logic phức tạp đưa vào shared library.
- Ý ghi điểm: đo DORA metrics (deployment frequency, lead time, change failure rate, MTTR) để đánh giá pipeline.
- **Hiểu lầm thường gặp:** CI là "có Jenkins"; CI là thói quen merge thường xuyên vào nhánh chính với build tự động luôn xanh.
