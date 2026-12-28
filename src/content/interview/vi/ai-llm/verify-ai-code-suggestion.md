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
  why: "AI hay bịa method nghe hợp lý hoặc lấy API của bản khác. Tài liệu chính thức của đúng phiên bản là nguồn sự thật; nâng bản hay tự viết method chỉ để khớp gợi ý là làm ngược."
  wrong:
    - "AI có thể bịa tiếp một method khác. Compile được cũng chưa chắc đó là cách đúng của bản Spring đang dùng."
    - "Chưa có gì cho thấy method này tồn tại ở bản nào. Nâng version chỉ để khớp một gợi ý là rủi ro không cần thiết."
    - "Tự chế method cho khớp gợi ý là làm ngược. Xem Spring có sẵn cơ chế retry nào rồi dùng cái đó."
---

## Trả lời ngắn

Coi gợi ý của AI là bản nháp của người lạ: hiểu từng dòng, tra API trong docs đúng phiên bản, và có test tái hiện bug chuyển từ đỏ sang xanh.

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

## 1. Tra API trong docs đúng phiên bản

AI bảo thêm `.retryPolicy(...)` vào `RestClient.Builder`, dán vào thì IDE báo không có method này. AI hay bịa ra những cái tên nghe hợp lý như vậy, hoặc lấy API của bản khác.

Mở `pom.xml` xem đang dùng Spring bản nào rồi tra docs của đúng bản đó. Spring Framework 7 chẳng hạn đã có sẵn `@Retryable` và `RetryTemplate`. Hỏi lại AI tới khi compile được thì dễ nhận một cách vòng vèo mà bạn không hiểu.

## 2. Viết test tái hiện bug trước khi dán code

Ví dụ giỏ hàng rỗng làm API trả 500. Viết test gửi giỏ rỗng và đòi 400, chạy lên phải đỏ, thế là bạn đã nắm được bug. Dán gợi ý vào mà test xanh thì bug đó đã hết. Sau cùng chạy cả bộ test xem có hỏng chỗ khác không.

## 3. Bốn thứ cần tìm trong diff

- Lỗi bị giấu: `try/catch` nuốt exception cũng làm test xanh.
- Ca biên: `null`, danh sách rỗng, hai request cùng lúc.
- Lỗ bảo mật: SQL nối chuỗi, log lộ token, tắt kiểm tra SSL.
- Phần sửa không liên quan tới bug, bỏ ra cho diff nhỏ lại.

## Câu hỏi nối tiếp

- **AI viết luôn cả test thì sao?** Bỏ phần sửa ra rồi chạy lại. Test vẫn xanh thì nó không kiểm được bug này.
- **Phỏng vấn hỏi "bạn có dùng AI không"?** Trả lời thật, rồi kể cách bạn kiểm chứng theo các bước trên.
- **Bẫy:** Compile được, chạy trên máy mình cũng được, thế là push. Máy bạn chỉ có một người dùng, nên lỗi khi hai request cùng lúc lên production mới lộ.
