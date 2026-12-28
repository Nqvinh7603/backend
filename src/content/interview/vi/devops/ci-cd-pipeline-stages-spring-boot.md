---
status: hidden
title: "CI, continuous delivery, continuous deployment khác nhau thế nào? Pipeline cho Spring Boot gồm những bước nào?"
level: junior
access: free
order: 910
subtopic: delivery
tags: [ci-cd, pipeline, testcontainers]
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
  wrong:
    - "Cùng commit không bảo đảm cùng image: base image và dependency có thể đã đổi giữa hai lần build."
    - "Tắt cache còn kéo lại mọi thứ mới nhất, nên image production càng dễ khác bản đã test."
    - "Không còn nơi nào thử trước, lỗi sẽ lộ ra ngay trên người dùng thật."
---

## Trả lời ngắn

CI build và test mỗi commit. Continuous delivery giữ `main` luôn deploy được, có người duyệt mới lên production. Continuous deployment bỏ luôn bước duyệt.

```mermaid
flowchart TD
  A["Compile + unit test"] --> B["Integration test<br/>Testcontainers"]
  B --> C["Phân tích tĩnh"]
  C --> D["Build image một lần<br/>quét lỗ hổng, push"]
  D --> E["Staging + smoke test"]
  E -->|"duyệt hoặc tự động"| F["Production cùng digest"]
```

**3 ý phải nói:**

1. CI bắt lỗi tích hợp sớm.
2. Build image một lần, promote cùng digest.
3. Có kết quả dưới 10 phút.

## 1. CI từ `git push` tới staging

Push xong, CI chạy lần lượt:

1. `./mvnw test`: biên dịch và chạy unit test, sai là dừng.
2. `./mvnw verify`: integration test với PostgreSQL, Kafka thật do Testcontainers dựng. H2 hiểu SQL khác PostgreSQL.
3. Phân tích tĩnh, quét thư viện có lỗ hổng.
4. Build image, gắn tag theo commit, quét rồi push lên registry.
5. Deploy lên staging, chạy smoke test gọi vài API chính.

## 2. Continuous delivery và continuous deployment

Tới đây image đã sẵn sàng. Nếu phải có người bấm duyệt thì đó là continuous delivery, còn test xanh là tự lên production thì gọi là continuous deployment. Đội mới nên giữ bước duyệt tới khi test đã đáng tin và rollback nhanh.

## 3. Build một image, dùng chung digest

Dockerfile ghi `FROM eclipse-temurin:25-jre`. Sáng build cho staging, chiều build lại cho production, giữa hai lần tag đó có thể đã trỏ sang bản vá mới. Thế là production chạy thứ chưa ai test.

Nên chỉ build một lần, rồi đưa đúng digest `sha256:...` ấy qua từng môi trường và chỉ đổi cấu hình. Rollback cũng gọn: deploy lại digest cũ.

## 4. Giữ pipeline dưới 10 phút

Cache `~/.m2` và layer Docker, chạy song song các job không chờ nhau. Test E2E và test hiệu năng để chạy ban đêm.

## Câu hỏi nối tiếp

- **Có pre-commit hook rồi thì bỏ check trên CI?** Không, `--no-verify` là bỏ qua được hook.
- **Máy mình chạy được mà CI fail?** Thường do khác bản JDK, quên commit file, hoặc test phụ thuộc giờ và locale.
- **Bẫy:** Cài Jenkins xong chưa phải là có CI. Nhánh nào cũng hai tuần mới merge thì lỗi vẫn dồn về cuối.
