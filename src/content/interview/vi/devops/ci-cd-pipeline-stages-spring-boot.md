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

1. CI bắt lỗi tích hợp sớm.
2. Build image một lần, promote cùng digest.
3. Feedback dưới 10 phút.

## 1. Pipeline gồm những bước nào?

Giống dây chuyền đóng hộp: kiểm từng chi tiết, lắp thử, đóng hộp một lần, rồi đưa đúng hộp đó qua các cửa kiểm tra.

1. **Build + unit test** (`./mvnw verify`) mỗi lần push.
2. **Integration test** với **Testcontainers** (PostgreSQL, Kafka thật) thay vì H2.
3. **Phân tích tĩnh** và quét thư viện có lỗ hổng.
4. **Build image một lần**, gắn tag theo commit, quét image.
5. **Staging** + smoke test; **production** qua rolling hoặc canary.

## 2. Vì sao build một lần rồi promote?

Production chạy **đúng image đã test** (cùng digest `sha256:...`), chỉ đổi cấu hình. Build lại từ cùng commit có thể ra image khác vì base image hay thư viện đã đổi. Rollback chỉ là deploy lại digest cũ.

## 3. Giữ pipeline nhanh thế nào?

- **Cache** `~/.m2` và layer Docker.
- Chạy **song song** các job độc lập.
- Đẩy test chậm (E2E, hiệu năng) sang chạy hằng đêm.

## Câu hỏi nối tiếp

- **Có pre-commit hook rồi bỏ check trên CI?** Không; hook bỏ qua được bằng `--no-verify`, CI mới là cổng.
- **"Máy tôi chạy được" mà CI fail?** Thường do khác bản JDK, file chưa commit, hoặc test phụ thuộc giờ và locale.
- **Bẫy:** "CI là có Jenkins." CI là thói quen merge thường xuyên vào nhánh chính với build luôn xanh.
