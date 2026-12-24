---
title: "AI gợi ý một đoạn code sửa bug. Bạn kiểm chứng thế nào trước khi dùng?"
level: junior
access: free
order: 710
subtopic: ai-written-code
tags: [ai-coding, code-review, testing, verification]
posts: [duyet-code-ai-viet]
related: [ai-written-tests-mutation-testing, reviewing-ai-generated-pr, unit-test-service-mockito-failure-path]
quiz:
  question: "AI đề xuất dùng `RestClient.Builder.retryPolicy(...)` để thêm retry. IDE báo không có method này. Bạn làm gì?"
  options:
    - "Hỏi AI lại đến khi nó đưa một cách viết compile được"
    - "Nâng Spring Boot lên bản mới nhất, chắc method có ở đó"
    - "Tự viết một method `retryPolicy` cho khớp gợi ý"
    - "Tra tài liệu chính thức của đúng bản Spring đang dùng xem có gì"
  answer: 3
  why: "AI hay bịa method nghe hợp lý hoặc lấy API của bản khác. Tài liệu chính thức của đúng phiên bản là nguồn sự thật; nâng bản hay tự chế method chỉ để khớp gợi ý là làm ngược."
  wrong:
    - "AI có thể bịa tiếp một method khác. Compile được cũng chưa chắc đó là cách đúng của bản Spring đang dùng."
    - "Chưa có gì cho thấy method này tồn tại ở bản nào. Nâng version chỉ để khớp một gợi ý là rủi ro không cần thiết."
    - "Tự chế method cho khớp gợi ý là làm ngược. Xem Spring có sẵn cơ chế retry nào rồi dùng cái đó."
---

## Trả lời ngắn

Coi gợi ý của AI là **bản nháp của người lạ**: hiểu từng dòng, **kiểm API với docs chính thức** đúng phiên bản, và **có test tái hiện bug**.

```mermaid
flowchart TD
  B["Bug"] --> T["Viết test tái hiện: đỏ"]
  T --> A["Đọc gợi ý của AI"]
  A --> D["Tra docs đúng phiên bản"]
  D --> G["Áp dụng: test xanh"]
  G --> S["Chạy cả bộ test, đọc diff"]
```

**3 ý phải nói:**

1. Không giải thích được thì chưa dùng.
2. Test đỏ trước, xanh sau.
3. Docs của đúng phiên bản là chuẩn.

## 1. Kiểm những gì?

Giống chép bài của bạn cùng lớp: phải tự hiểu, vì người bị hỏi là bạn.

- **API có thật không**: method, annotation, property có trong bản bạn dùng không.
- **Sửa đúng gốc chưa**: hay chỉ che triệu chứng, như bọc `try/catch` nuốt lỗi.
- **Ca biên**: `null`, danh sách rỗng, hai request cùng lúc.
- **Bảo mật**: nối chuỗi SQL, log lộ token, tắt kiểm tra SSL.

## 2. Vì sao cần test trước?

- Test đỏ chứng minh bạn đã hiểu bug.
- Test xanh sau khi sửa chứng minh gợi ý thật sự sửa nó.
- Chạy cả bộ test để chắc không làm hỏng chỗ khác; diff càng nhỏ càng dễ kiểm.

## Câu hỏi nối tiếp

- **AI viết luôn cả test?** Kiểm test đó có đỏ khi bỏ phần sửa không; test không bao giờ đỏ là vô dụng.
- **Phỏng vấn hỏi "bạn có dùng AI không"?** Trả lời thật và kể cách bạn kiểm chứng, đó mới là điều họ muốn nghe.
- **Bẫy:** "Compile được và chạy được ở máy là đúng." Code chạy được vẫn có thể sai logic, sai ca biên hoặc mở lỗ bảo mật.
