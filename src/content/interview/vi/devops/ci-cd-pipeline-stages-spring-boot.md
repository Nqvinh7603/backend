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

**CI** tự build và test mỗi commit để bắt lỗi tích hợp sớm. **Continuous delivery** giữ mọi bản trên `main` luôn deploy được, lên production bằng **một thao tác có người duyệt**; **continuous deployment** bỏ cả bước duyệt. Pipeline điển hình: compile → unit test → integration test → phân tích tĩnh → build image → quét lỗ hổng → push → staging → smoke test → production.

## 1. Các stage và lý do

1. **Build + unit test** (`./mvnw verify`): nhanh, chạy mỗi push, fail sớm.
2. **Integration test** với **Testcontainers** (PostgreSQL, Kafka thật) thay vì H2, để bắt lỗi SQL và cấu hình.
3. **Phân tích tĩnh**: SpotBugs/Sonar, format, quét dependency (OWASP Dependency-Check). Dependabot/Renovate mở PR nâng version (đặt **cooldown** vài ngày), PR đó qua đúng các check như PR của người.
4. **AI review** (ví dụ Copilot code review bật bằng ruleset): comment lượt đầu; mặc định **không tính vào số approve bắt buộc**.
5. **Build image một lần**, tag theo commit SHA; quét image (Trivy, Grype).
6. **Staging** + smoke test; **production** qua rolling/canary, tự rollback.

## 2. Giữ pipeline nhanh thế nào?

Mục tiêu feedback PR **dưới 10 phút**:

- **Cache** `~/.m2` và Docker layer.
- **Song song** job độc lập, **chia test** (sharding).
- Monorepo: chỉ build **module bị ảnh hưởng**.
- Đẩy test chậm (E2E, performance) sang **nightly** hoặc sau merge.

## 3. "Máy tôi chạy được" mà CI fail?

| Nguyên nhân | Cách sửa |
|---|---|
| JDK/Maven khác phiên bản | Maven Wrapper, toolchain |
| File chưa commit, bị `.gitignore` | Kiểm `git status` |
| Test phụ thuộc thứ tự, timezone, locale | Cố định `Clock`, locale; test độc lập |
| Cache cũ, thiếu service ngoài | Xoá cache, dùng Testcontainers |

Tái hiện bằng cách chạy **đúng image của runner** ở local.

## Tóm tắt

- CI: build, test mỗi commit; CD: luôn deploy được.
- Testcontainers thay H2; image build một lần, quét lỗ hổng.
- Feedback dưới 10 phút: cache, song song, test chậm để sau.
- CI là cổng bắt buộc; hook và AI review chỉ là hỗ trợ.

## Câu hỏi nối tiếp

- **Có pre-commit hook rồi bỏ check trên CI?** Không: hook bỏ qua được bằng `--no-verify`; CI mới là cổng (kèm branch protection).
- **Có AI review rồi bỏ người review?** Không: AI là gate phụ, không bắt hết lỗi và bỏ qua một số file (như file dependency); bot chỉ nên tự merge bản patch đã qua đủ check.
- **Bẫy:** "CI là có Jenkins." CI là thói quen merge thường xuyên vào nhánh chính với build tự động luôn xanh.

::::deep[Jenkins declarative vs scripted, và DORA metrics]
- **Declarative pipeline** có cấu trúc cố định (`pipeline { stages { … } }`), được validate trước khi chạy; **scripted** là Groovy tự do. Nên dùng declarative, logic phức tạp đưa vào shared library.
- Đánh giá pipeline bằng **DORA metrics**: deployment frequency, lead time for changes, change failure rate, MTTR (thời gian khôi phục).
::::
