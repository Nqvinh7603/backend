---
title: "CI, continuous delivery, continuous deployment khác nhau thế nào? Pipeline cho Spring Boot gồm những bước nào?"
level: junior
access: free
order: 610
subtopic: delivery
tags: [ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend, git, twelve-factor-app]
related: [secrets-management-ci-kubernetes, git-branching-strategy-trunk-vs-gitflow, twelve-factor-app-spring-boot]
quiz:
  question: "Pipeline build image cho staging, test xong lại build lại từ cùng commit để deploy production. Cách làm đúng là gì?"
  options:
    - "Giữ nguyên: build lại cùng commit thì image luôn giống hệt"
    - "Build lại cho production nhưng tắt cache để chắc chắn sạch"
    - "Bỏ staging, build và deploy thẳng production cho nhanh"
    - "Build image một lần rồi promote cùng digest qua các môi trường"
  answer: 3
  why: "Build một lần và promote cùng digest đảm bảo thứ chạy ở production đúng là thứ đã test. Build lại từ cùng commit có thể ra image khác (base image, dependency đổi), nên kết quả test ở staging không còn chứng minh gì."
---

## Trả lời ngắn

**CI** tự build và test mỗi commit; **continuous delivery** giữ `main` luôn deploy được, lên production bằng **một thao tác có người duyệt**; **continuous deployment** bỏ cả bước duyệt.

```mermaid
flowchart TD
  A["Compile + unit test"] --> B["Integration test<br/>Testcontainers"]
  B --> C["Phân tích tĩnh"]
  C --> D["Build image một lần<br/>quét lỗ hổng, push"]
  D --> E["Staging + smoke test"]
  E -->|"duyệt hoặc tự động"| F["Production cùng digest"]
```

**3 ý phải nói:**

1. **CI** bắt lỗi tích hợp sớm; **delivery** = luôn deploy được, **deployment** = tự lên production không cần duyệt.
2. **Build image một lần**, quét lỗ hổng, rồi **promote cùng digest** qua các môi trường; integration test dùng **Testcontainers** thay H2.
3. Feedback **dưới 10 phút** (cache, song song); CI là **cổng bắt buộc**, hook và AI review chỉ hỗ trợ.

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

## Câu hỏi nối tiếp

- **Có pre-commit hook rồi bỏ check trên CI?** Không: hook bỏ qua được bằng `--no-verify`; CI mới là cổng (kèm branch protection).
- **Có AI review rồi bỏ người review?** Không: AI là gate phụ, không bắt hết lỗi và bỏ qua một số file (như file dependency); bot chỉ nên tự merge bản patch đã qua đủ check.
- **Vì sao build image một lần rồi promote?** Để thứ chạy ở production đúng là thứ đã test; build lại cho từng môi trường có thể ra image khác và mất điểm tựa khi rollback.
- **Bẫy:** "CI là có Jenkins." CI là thói quen merge thường xuyên vào nhánh chính với build tự động luôn xanh.

::::deep[Jenkins declarative vs scripted, và DORA metrics]
- **Declarative pipeline** có cấu trúc cố định (`pipeline { stages { … } }`), được validate trước khi chạy; **scripted** là Groovy tự do. Nên dùng declarative, logic phức tạp đưa vào shared library.
- Đánh giá pipeline bằng **DORA metrics**: deployment frequency, lead time for changes, change failure rate, MTTR (thời gian khôi phục).
::::

::::deep[Build once, promote cùng digest]
1. CI build image **một lần**, tag bằng commit SHA (`order:3f9c2a1`), push, ghi lại **digest** `sha256:...`.
2. Deploy staging bằng đúng digest đó, chạy smoke test và integration test.
3. **Promote**: production tham chiếu cùng digest, chỉ đổi config (ConfigMap, Secret, biến môi trường); thường qua GitOps, một PR đổi digest trong repo manifest.
4. **Rollback** = deploy lại digest trước, tính bằng giây, không cần build.

Điều kiện: image không chứa config theo môi trường (không `application-prod.yml` nhúng mật khẩu, không `-Pprod` lúc build), registry bật immutable tags, ký image bằng cosign kèm SBOM. Đây là **build, release, run** của 12-factor. "Cùng commit thì build lại ra cùng image" chỉ đúng khi pin base image theo digest, khoá version dependency và cố định timestamp trong JAR (`project.build.outputTimestamp`).
::::
